import fetch from "node-fetch";
import { config } from "../config";

const QDRANT_URL = config.qdrant.url;
const COLLECTION_NAME = config.qdrant.collection;

/** Ensure the vector collection exists */
export async function ensureCollection(dim: number): Promise<void> {
  const res = await fetch(`${QDRANT_URL}/collections/${COLLECTION_NAME}`);
  if (res.status === 200) return; // already exists

  await fetch(`${QDRANT_URL}/collections/${COLLECTION_NAME}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      vectors: {
        size: dim,
        distance: "Cosine",
      },
    }),
  });
}

/** Upsert or insert a single embedding */
export async function upsertEmbedding(
  id: string,
  vector: number[],
  payload: Record<string, unknown>
): Promise<void> {
  await fetch(`${QDRANT_URL}/collections/${COLLECTION_NAME}/points?wait=true`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      points: [
        {
          id,
          vector,
          payload,
        },
      ],
    }),
  });
}

/** Search for nearest neighbours */
export interface QdrantScoredPoint {
  id: string;
  score: number;
  payload?: Record<string, unknown>;
}

export async function searchEmbedding(
  vector: number[],
  filter: Record<string, unknown> | undefined,
  limit = 20
): Promise<QdrantScoredPoint[]> {
  const body: any = {
    vector,
    limit,
    // Request payload to be returned for hybrid scoring & filters. We do not need raw vectors back.
    with_payload: true,
    with_vector: false,
  };
  if (filter) body.filter = filter;

  const res = await fetch(
    `${QDRANT_URL}/collections/${COLLECTION_NAME}/points/search`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    throw new Error(`Qdrant search failed: ${res.statusText}`);
  }
  const data = await res.json();
  return data.result as QdrantScoredPoint[];
} 