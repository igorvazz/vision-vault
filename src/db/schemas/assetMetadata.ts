/**
 * Asset metadata schema
 *
 * This file should define the schema for storing asset metadata.
 * Consider:
 * - What fields are required for efficient querying
 * - How to structure the schema for multi-tenant support
 * - Indexing strategy for performant queries
 * - Versioning approach for schema evolution
 */
export interface AssetMetadata {
  // Required fields
  id: string;
  tenantId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
  //...
}
