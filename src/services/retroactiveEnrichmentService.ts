import { pgPool } from "../db/postgresClient";
import { sqsClient } from "../aws/clients";
import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { config } from "../config";

/**
 * Retroactive Enrichment Service
 *
 *
 * Retroactively enrich a tenants assets with embeddings and tags
 * assuming that functionality was made available after the tenant
 * was established with assets in the system
 */

export class RetroactiveEnrichmentService {
  private readonly queueUrl: string;

  constructor() {
    this.queueUrl = config.sqs.queueUrl;
  }

  /**
   * Retroactively enrich a tenant's assets with embeddings and tags
   *
   * @param tenantId The ID of the tenant
   * @returns A promise that resolves when the enrichment is complete or successfully dispatched
   */
  async enrichAssets(tenantId: string): Promise<void> {
    console.log(`🔄 Starting retroactive enrichment for tenant ${tenantId}`);
    
    // Find all assets for this tenant that are not yet completed
    const result = await pgPool.query(
      `SELECT id, tenant_id FROM assets 
       WHERE tenant_id = $1 
       AND processing_status IN ('pending', 'failed')
       ORDER BY uploaded_at ASC`,
      [tenantId]
    );
    
    if (result.rows.length === 0) {
      console.log(`✅ No assets need enrichment for tenant ${tenantId}`);
      return;
    }
    
    console.log(`📋 Found ${result.rows.length} assets to enrich for tenant ${tenantId}`);
    
    // Queue each asset for enrichment
    const promises = result.rows.map(async (row) => {
      const message = {
        assetId: row.id,
        tenantId: row.tenant_id,
      };
      
      await sqsClient.send(
        new SendMessageCommand({
          QueueUrl: this.queueUrl,
          MessageBody: JSON.stringify(message),
        })
      );
      
      console.log(`📤 Queued asset ${row.id} for enrichment`);
    });
    
    await Promise.all(promises);
    
    console.log(`✅ Retroactive enrichment queued ${result.rows.length} assets for tenant ${tenantId}`);
  }
}

