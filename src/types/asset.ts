/**
 * Asset type definition
 */

export interface Asset {
  id: string;
  tenantId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
  processingStatus: "pending" | "processing" | "completed" | "failed";

  // Access control
  // The containerId this assset belongs to
  // REMINDER: users in the tenant are granted access to these containers
  containerId: string;

  // Extracted metadata
  tags?: Array<{ name: string; confidence: number }>;
}
