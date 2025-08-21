/**
 * Vector embeddings schema
 *
 * This file should define the schema for storing vector embeddings generated from assets.
 * Consider:
 * - Efficient storage and retrieval of high-dimensional vectors
 * - Support for different embedding types (image, text, etc.)
 * - Indexing strategy for similarity search
 * - ACL integration for secure multi-tenant/nested-container based searches
 * - Versioning strategy for handling model updates
 */
export interface VectorEmbedding {
  // Required fields
  id: string;
  assetId: string;
  tenantId: string;
  //...
}

// Consider whether the same database used for metadata is appropriate for vector embeddings
// and the trade-offs with that decision.
