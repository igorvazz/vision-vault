/**
 * Search-related type definitions
 */

import { Asset } from "./asset";

export interface Cursor {
  nextKeywordAssetId?: string;
  nextSemanticAssetId?: string;
}

/**
 * Search query parameters
 */
export interface SearchQuery {
  // Text query
  text?: string;

  // For visual search
  referenceAssetId?: string;

  // Pagination
  offset?: number;
  limit?: number;

  // Sorting
  sort?: SortOption;

  cursor?: Cursor;

  // Search mode
  mode?: "keyword" | "semantic" | "visual" | "hybrid";
}

/**
 * Filter to apply to search results
 */
export interface SearchFilter {
  field: "tenantId" | "containerId" | "assetType" | "uploadedAt" | "tag";
  operator:
    | "eq"
    | "neq"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "in"
    | "nin"
    | "exists";
  value: string | string[] | boolean | number | number[];
}

/**
 * Sorting options
 */
export type SortOption = {
  field: string;
  direction: "asc" | "desc";
};

/**
 * Facet result for aggregations
 */
export interface FacetResult {
  [value: string]: number;
}

/**
 * Search results
 */
export interface SearchResults {
  total: number;
  items: Asset[];
  cursor?: Cursor;
}
