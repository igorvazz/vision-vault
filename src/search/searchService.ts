/**
 * Search service interface
 *
 * This file defines the interface for the search service that will power the asset search functionality.
 * It should support hybrid search combining keyword, semantic, and filters.
 *
 * Consider:
 * - How to blend different search strategies effectively
 * - How to handle ACLs and tenant isolation
 * - How to optimize for performance at scale
 * - How to measure and improve search quality over time
 */

import { SearchQuery, SearchResults, SearchFilter } from "../types/search";
import { ClipTextEmbeddingService } from "../ml/textEmbeddingService";
import { searchEmbedding, ensureCollection } from "../db/qdrantClient";
import { Asset } from "../types/asset";
import { EventEmitter } from "events";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "in",
  "on",
  "for",
  "with",
  "to",
]);

function preprocessQuery(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ") // strip punctuation
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));
}

function keywordRelevance(asset: Asset, tokens: string[]): number {
  if (tokens.length === 0) return 0;

  const haystack: string[] = [];

  if (asset.tags) {
    haystack.push(...asset.tags.map((t) => t.name.toLowerCase()));
  }

  const uniqueHaystack = new Set(haystack);
  const matches = tokens.filter((t) => uniqueHaystack.has(t));
  return matches.length / tokens.length; // 0..1
}

// Basic feedback service – in-memory event emitter; TODO: replace with durable store in prod
export const SearchFeedbackBus = new EventEmitter();

export interface SearchFeedbackEvent {
  userId: string;
  assetId: string;
  action: "click" | "dismiss";
  timestamp: number;
}

// Consumers can listen on SearchFeedbackBus to build analytics pipelines.

function buildFilter(filters: SearchFilter[]): Record<string, unknown> | undefined {
  const must: any[] = [];
  for (const f of filters as any[]) {
    const field = f.field ?? f.type;

    if (field === "containerId") {
      if (f.operator === "in" && Array.isArray(f.value)) {
        must.push({ key: "containerId", match: { any: f.value } });
      }
      if (f.operator === "eq" && typeof f.value === "string") {
        must.push({ key: "containerId", match: { value: f.value } });
      }
    }

    // Tenant isolation – enforce strict match on tenantId so that vectors from
    // other tenants are never returned even if container ACLs overlap.
    if (field === "tenantId") {
      if (f.operator === "eq" && typeof f.value === "string") {
        must.push({ key: "tenantId", match: { value: f.value } });
      }
    }
  }
  if (must.length === 0) return undefined;
  return { must };
}

export class SearchService {
  private textEmbeddingService = new ClipTextEmbeddingService();

  /**
   * Execute a search query against the asset repository
   *
   * @param query The search query containing parameters for the search
   * @param filters Filters to apply to search results (including tenant access controls)
   * @returns Promise resolving to search results
   */
  async search(
    query: SearchQuery | string,
    filters: SearchFilter[]
  ): Promise<SearchResults> {
    const q: SearchQuery = typeof query === "string" ? { text: query } : query;

    const rawText = q.text?.trim() ?? "";
    const tokens = preprocessQuery(rawText);

    if (!rawText) {
      return { items: [], total: 0 };
    }

    // === 1. Semantic search ===
    const embeddingRes = await this.textEmbeddingService.generateEmbedding(rawText);

    // Ensure collection exists (dimension retrieved from embedding)
    await ensureCollection(embeddingRes.dimensions);

    const qdrantFilter = buildFilter(filters);

    const semanticResults = await searchEmbedding(
      embeddingRes.embedding,
      qdrantFilter,
      q.limit ?? 20
    );

    // Convert semantic results to Asset objects & capture scores
    const semanticItems: Array<{ asset: Asset; distance: number }> = semanticResults.map((r) => {
      const payload = (r.payload ?? {}) as Record<string, any>;
      if (payload.uploadedAt) {
        payload.uploadedAt = new Date(payload.uploadedAt);
      }
      return {
        asset: {
          id: r.id as string,
          ...payload,
        } as Asset,
        distance: r.score,
      };
    });

    // === 2. Keyword relevance scoring ===
    const scored = semanticItems.map(({ asset, distance }) => {
      const semanticSim = 1 / (1 + distance); // normalise distance -> similarity (0..1)
      const kwScore = keywordRelevance(asset, tokens);
      // Weighting: 70% semantic, 30% keyword relevance
      const final = 0.7 * semanticSim + 0.3 * kwScore;
      return { asset, final, semanticSim, kwScore };
    });

    // === 3. Optional post-filtering for tags ===
    for (const f of filters) {
      if (f.field === "tag") {
        const toLower = (v: string) => v.toLowerCase();
        const hasTag = (asset: Asset, tag: string) =>
          asset.tags?.some((t) => t.name.toLowerCase() === tag);

        if (f.operator === "eq" && typeof f.value === "string") {
          const tag = toLower(f.value);
          scored.splice(
            0,
            scored.length,
            ...scored.filter((s) => hasTag(s.asset, tag))
          );
        }

        if (f.operator === "in" && Array.isArray(f.value)) {
          const tagSet = new Set(
            (f.value as Array<string | number>).map((v) => toLower(String(v)))
          );
          scored.splice(
            0,
            scored.length,
            ...scored.filter((s) =>
              s.asset.tags?.some((t) => tagSet.has(t.name.toLowerCase()))
            )
          );
        }

        if (f.operator === "nin" && Array.isArray(f.value)) {
          const tagSet = new Set(
            (f.value as Array<string | number>).map((v) => toLower(String(v)))
          );
          scored.splice(
            0,
            scored.length,
            ...scored.filter((s) =>
              !s.asset.tags?.some((t) => tagSet.has(t.name.toLowerCase()))
            )
          );
        }
      }
    }

    // === 4. Ranking & pagination ===
    scored.sort((a, b) => b.final - a.final);

    const offset = q.offset ?? 0;
    const limit = q.limit ?? 20;
    const paginated = scored.slice(offset, offset + limit).map((s) => s.asset);

    return {
      items: paginated,
      total: scored.length,
    };
  }

  /** Capture implicit feedback (e.g. user clicked a result). Analytics layer can feed future re-ranking. */
  recordFeedback(feedback: SearchFeedbackEvent) {
    SearchFeedbackBus.emit("feedback", feedback);
  }
}