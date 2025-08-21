import { sqsClient } from "../aws/clients";
import { ReceiveMessageCommand, DeleteMessageCommand } from "@aws-sdk/client-sqs";
import { AssetService } from "../services/assetService";
import { pgPool } from "../db/postgresClient";

interface AssetUploadMessage {
  assetId: string;
  tenantId: string;
}

export class EnrichmentWorker {
  private assetService = new AssetService();
  private queueUrl = process.env.SQS_QUEUE_URL || "http://localstack:4566/000000000000/asset-upload";
  private isRunning = false;

  async start() {
    this.isRunning = true;
    console.log("🚀 Starting enrichment worker...");
    
    while (this.isRunning) {
      try {
        await this.pollAndProcess();
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1s between polls
      } catch (error) {
        console.error("❌ Worker error:", error);
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5s on error
      }
    }
  }

  stop() {
    this.isRunning = false;
    console.log("⏹️  Stopping enrichment worker...");
  }

  private async pollAndProcess() {
    const command = new ReceiveMessageCommand({
      QueueUrl: this.queueUrl,
      MaxNumberOfMessages: 1,
      WaitTimeSeconds: 20, // Long polling
    });

    const response = await sqsClient.send(command);
    
    if (!response.Messages || response.Messages.length === 0) {
      return; // No messages
    }

    for (const message of response.Messages) {
      try {
        console.log("📨 Processing message:", message.MessageId);
        
        const body: AssetUploadMessage = JSON.parse(message.Body!);
        await this.processAsset(body.assetId, body.tenantId);
        
        // Delete message from queue after successful processing
        await sqsClient.send(new DeleteMessageCommand({
          QueueUrl: this.queueUrl,
          ReceiptHandle: message.ReceiptHandle!,
        }));
        
        console.log("✅ Message processed and deleted:", message.MessageId);
      } catch (error) {
        console.error("❌ Failed to process message:", message.MessageId, error);
        // Message will remain in queue and be retried
      }
    }
  }

  private async processAsset(assetId: string, tenantId: string) {
    // Get asset metadata from Postgres
    const result = await pgPool.query(
      "SELECT * FROM assets WHERE id = $1 AND tenant_id = $2",
      [assetId, tenantId]
    );
    
    if (result.rows.length === 0) {
      throw new Error(`Asset ${assetId} not found`);
    }
    
    const assetRow = result.rows[0];

    const s3Url = `${process.env.AWS_ENDPOINT}/${assetRow.s3_bucket}/${assetRow.s3_key}`;
  
    console.log(`🔍 Generated S3 URL for ML processing: ${s3Url}`);
    
    
    // Create Asset object for enrichment
    const asset = {
      id: assetRow.id,
      tenantId: assetRow.tenant_id,
      filename: s3Url, // Use LocalStack HTTP URL
      mimeType: assetRow.mime_type,
      sizeBytes: assetRow.size_bytes,
      uploadedAt: assetRow.uploaded_at,
      processingStatus: "processing" as const,
      containerId: assetRow.container_id,
    };
    
    // Update status to processing
    await pgPool.query(
      "UPDATE assets SET processing_status = 'processing' WHERE id = $1",
      [assetId]
    );
    
    // Call the existing enrichment logic
    await this.assetService.enrichAsset(asset);
    
    // Update status to completed
    await pgPool.query(
      "UPDATE assets SET processing_status = 'completed' WHERE id = $1",
      [assetId]
    );
    
    console.log(`🎯 Asset ${assetId} enrichment completed`);
  }
}
