import { AssetService } from '../../services/assetService';
import { ClipEmbeddingService } from '../../ml/imageEmbeddingService';
import { YoloClassificationService } from '../../ml/imageClassificationService';
import { s3Client, sqsClient } from '../../aws/clients';
import { pgPool } from '../../db/postgresClient';
import * as qdrantClient from '../../db/qdrantClient';

// Mock dependencies
jest.mock('../../aws/clients');
jest.mock('../../db/postgresClient');
jest.mock('../../db/qdrantClient');
jest.mock('node-fetch');

const mockS3Client = s3Client as jest.Mocked<typeof s3Client>;
const mockSqsClient = sqsClient as jest.Mocked<typeof sqsClient>;
const mockPgPool = pgPool as jest.Mocked<typeof pgPool>;

describe('AssetService', () => {
  let assetService: AssetService;
  let mockEmbeddingService: jest.Mocked<ClipEmbeddingService>;
  let mockClassificationService: jest.Mocked<YoloClassificationService>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockEmbeddingService = {
      generateEmbedding: jest.fn(),
    } as any;

    mockClassificationService = {
      classifyImage: jest.fn(),
    } as any;

    assetService = new AssetService(mockEmbeddingService, mockClassificationService);
  });

  describe('create', () => {
    const validParams = {
      file: { url: 'https://example.com/image.jpg', fileName: 'test.jpg' },
      containerId: 'container1',
      userId: 'user123',
      tenantId: 'tenant456',
    };

    beforeEach(() => {
      // Mock successful responses
      mockS3Client.send = jest.fn().mockResolvedValue({});
      mockSqsClient.send = jest.fn().mockResolvedValue({});
      mockPgPool.query = jest.fn().mockResolvedValue({});

      // Mock fetch for file download
      const mockFetch = require('node-fetch');
      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(1024)),
      });
    });

    it('should create asset successfully', async () => {
      const result = await assetService.create(validParams);

      expect(result).toHaveProperty('assetId');
      expect(typeof result.assetId).toBe('string');
      expect(result.assetId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });

    it('should upload file to S3', async () => {
      await assetService.create(validParams);

      expect(mockS3Client.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            Bucket: 'visionvault-assets',
            Key: expect.stringMatching(/^tenant456\/[^/]+\/test\.jpg$/),
          }),
        })
      );
    });

    it('should persist metadata to Postgres', async () => {
      await assetService.create(validParams);

      expect(mockPgPool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO assets'),
        expect.arrayContaining([
          expect.any(String), // assetId
          'tenant456',
          'container1',
          'visionvault-assets',
          expect.any(String), // s3_key
          'test.jpg',
          'image/jpeg',
          expect.any(Number), // size_bytes
          expect.any(Date), // uploaded_at
          'pending',
        ])
      );
    });

    it('should queue message for enrichment', async () => {
      await assetService.create(validParams);

      expect(mockSqsClient.send).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            QueueUrl: expect.any(String),
            MessageBody: expect.stringContaining('tenant456'),
          }),
        })
      );
    });

    it('should handle download failure', async () => {
      const mockFetch = require('node-fetch');
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(assetService.create(validParams)).rejects.toThrow(
        'Asset creation failed: Failed to download file'
      );
    });

    it('should handle S3 upload failure', async () => {
      mockS3Client.send = jest.fn().mockRejectedValue(new Error('S3 Error'));

      await expect(assetService.create(validParams)).rejects.toThrow(
        'Asset creation failed: S3 Error'
      );
    });
  });

  describe('enrichAsset', () => {
    const mockAsset = {
      id: 'asset123',
      tenantId: 'tenant456',
      filename: 'http://example.com/test.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      uploadedAt: new Date(),
      processingStatus: 'pending' as const,
      containerId: 'container1',
    };

    beforeEach(() => {
      mockEmbeddingService.generateEmbedding.mockResolvedValue({
        assetId: 'asset123',
        embedding: new Array(512).fill(0.1),
        modelVersion: 'test-model',
        dimensions: 512,
      });

      mockClassificationService.classifyImage.mockResolvedValue({
        assetId: 'asset123',
        tags: [{ name: 'test', confidence: 0.9 }],
        categories: [{ name: 'test-category', confidence: 0.8 }],
        objects: [],
        modelVersion: 'test-classifier',
      });

      (qdrantClient.ensureCollection as jest.Mock).mockResolvedValue(undefined);
      (qdrantClient.upsertEmbedding as jest.Mock).mockResolvedValue(undefined);
    });

    it('should enrich asset successfully', async () => {
      await assetService.enrichAsset(mockAsset);

      expect(mockEmbeddingService.generateEmbedding).toHaveBeenCalledWith(mockAsset);
      expect(mockClassificationService.classifyImage).toHaveBeenCalledWith(mockAsset);
      expect(qdrantClient.upsertEmbedding).toHaveBeenCalledWith(
        'asset123',
        expect.any(Array),
        expect.objectContaining({
          id: 'asset123',
          tags: [{ name: 'test', confidence: 0.9 }],
          processingStatus: 'completed',
        })
      );
    });

    it('should handle embedding service failure', async () => {
      mockEmbeddingService.generateEmbedding.mockRejectedValue(new Error('Embedding failed'));

      await expect(assetService.enrichAsset(mockAsset)).rejects.toThrow('Embedding failed');
    });

    it('should handle classification service failure', async () => {
      mockClassificationService.classifyImage.mockRejectedValue(new Error('Classification failed'));

      await expect(assetService.enrichAsset(mockAsset)).rejects.toThrow('Classification failed');
    });
  });
}); 