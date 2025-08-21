import { randomUUID } from "crypto";
import { ClipEmbeddingService } from "../ml/imageEmbeddingService";
import { YoloClassificationService } from "../ml/imageClassificationService";
import { Asset } from "../types/asset";
import { ensureCollection, upsertEmbedding } from "../db/qdrantClient";
import { s3Client, sqsClient } from "../aws/clients";
import {
  PutObjectCommand,
  PutObjectCommandInput,
  CreateBucketCommand,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { CreateQueueCommand, GetQueueUrlCommand, SendMessageCommand } from "@aws-sdk/client-sqs";
import { pgPool } from "../db/postgresClient";
import fetch from "node-fetch";
import { config } from "../config";

export interface CreateAssetParams {
  file: { url: string; fileName: string };
  containerId: string;
  userId: string;
  tenantId: string;
}

export interface CreateAssetResult {
  assetId: string;
}

/**
 * AssetService
 * 
 * Handles asset creation, storage, and enrichment coordination.
 * Follows SOLID principles with clear separation of concerns.
 */
export class AssetService {
  private readonly embeddingService: ClipEmbeddingService;
  private readonly classificationService: YoloClassificationService;
  private readonly bucket: string;
  private readonly queueUrl: string;

  constructor(
    embeddingService?: ClipEmbeddingService,
    classificationService?: YoloClassificationService
  ) {
    this.embeddingService = embeddingService ?? new ClipEmbeddingService();
    this.classificationService = classificationService ?? new YoloClassificationService();
    this.bucket = config.s3.bucket;
    this.queueUrl = config.sqs.queueUrl;
  }

  /**
   * Creates an asset record and triggers asynchronous enrichment
   */
  async create(params: CreateAssetParams): Promise<CreateAssetResult> {
    const { file, containerId, userId, tenantId } = params;
    const assetId = randomUUID();

    try {
      // 1. Upload to S3
      await this.uploadToS3(assetId, tenantId, file);
      
      // 2. Persist metadata to Postgres
      await this.persistMetadata(assetId, tenantId, containerId, file);
      
      // 3. Queue for enrichment
      await this.queueForEnrichment(assetId, tenantId);

      console.log(`✅ Asset ${assetId} created successfully for tenant ${tenantId}`);
      return { assetId };
    } catch (error) {
      console.error(`❌ Failed to create asset for tenant ${tenantId}:`, error);
      // TODO: Implement cleanup logic (remove S3 file, DB record)
      throw new Error(`Asset creation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Enriches an asset with embeddings and tags
   */
  async enrichAsset(asset: Asset): Promise<void> {
    const startTime = Date.now();
    
    try {
      console.log(`🔄 Starting enrichment for asset ${asset.id}`);

      // Generate embedding and tags in parallel for better performance
      const [embeddingResult, classification] = await Promise.all([
        this.embeddingService.generateEmbedding(asset),
        this.classificationService.classifyImage(asset)
      ]);

      console.log(`✅ Generated embedding (${embeddingResult.dimensions}D) and ${classification.tags.length} tags for asset ${asset.id}`);

      // Compose enriched asset
      const enriched: Asset = {
        ...asset,
        tags: classification.tags,
        processingStatus: "completed",
      };

      // Store in Qdrant
      await this.storeInQdrant(asset.id, embeddingResult, enriched);

      const duration = Date.now() - startTime;
      console.log(`✅ Asset ${asset.id} enrichment completed in ${duration}ms`);
    } catch (error) {
      console.error(`❌ Enrichment failed for asset ${asset.id}:`, error);
      throw error;
    }
  }

  private async uploadToS3(assetId: string, tenantId: string, file: { url: string; fileName: string }): Promise<void> {
    const key = `${tenantId}/${assetId}/${file.fileName}`;
    const fileBuffer = await this.downloadFile(file.url);

    await this.ensureBucket();
    
    const putParams: PutObjectCommandInput = {
      Bucket: this.bucket,
      Key: key,
      Body: fileBuffer,
      ContentType: this.getMimeType(file.fileName),
    };
    
    await s3Client.send(new PutObjectCommand(putParams));
    console.log(`📁 Uploaded to S3: ${this.bucket}/${key}`);
  }

  private async persistMetadata(
    assetId: string, 
    tenantId: string, 
    containerId: string, 
    file: { url: string; fileName: string }
  ): Promise<void> {
    const key = `${tenantId}/${assetId}/${file.fileName}`;
    const uploadedAt = new Date();
    
    await pgPool.query(
      `INSERT INTO assets (id, tenant_id, container_id, s3_bucket, s3_key, filename, mime_type, size_bytes, uploaded_at, processing_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        assetId,
        tenantId,
        containerId,
        this.bucket,
        key,
        file.fileName,
        this.getMimeType(file.fileName),
        0, // TODO: Calculate actual size
        uploadedAt,
        "pending",
      ]
    );
    console.log(`💾 Stored metadata in Postgres for asset ${assetId}`);
  }

  private async queueForEnrichment(assetId: string, tenantId: string): Promise<void> {
    await this.ensureQueue();
    
    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify({ assetId, tenantId }),
      })
    );
    console.log(`📨 Queued asset ${assetId} for enrichment`);
  }

  private async storeInQdrant(assetId: string, embeddingResult: any, enriched: Asset): Promise<void> {
    await ensureCollection(embeddingResult.dimensions);
    
    await upsertEmbedding(assetId, embeddingResult.embedding, {
      ...enriched,
      uploadedAt: enriched.uploadedAt.toISOString(),
    });
    
    console.log(`🔍 Stored ${embeddingResult.dimensions}D vector in Qdrant for asset ${assetId}`);
  }

  private async ensureBucket(): Promise<void> {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (error: any) {
      if (error.name === 'NotFound' || error.name === 'NoSuchBucket') {
        console.log(`Creating S3 bucket: ${this.bucket}`);
        await s3Client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } else {
        throw error;
      }
    }
  }

  private async ensureQueue(): Promise<void> {
    const queueName = this.queueUrl.includes('/') ? this.queueUrl.split('/').pop()! : this.queueUrl;
    
    try {
      await sqsClient.send(new GetQueueUrlCommand({ QueueName: queueName }));
    } catch (error: any) {
      if (error.name === 'QueueDoesNotExist' || error.Code === 'AWS.SimpleQueueService.NonExistentQueue') {
        console.log(`Creating SQS queue: ${queueName}`);
        await sqsClient.send(new CreateQueueCommand({ QueueName: queueName }));
      } else {
        throw error;
      }
    }
  }

  private async downloadFile(url: string): Promise<Buffer> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download file from ${url}: ${response.status} ${response.statusText}`);
    }
    
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  private getMimeType(fileName: string): string {
    const ext = fileName.toLowerCase().split('.').pop();
    const mimeTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
    };
    return mimeTypes[ext || ''] || 'application/octet-stream';
  }
}
