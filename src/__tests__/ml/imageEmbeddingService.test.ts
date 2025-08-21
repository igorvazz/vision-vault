import { ClipEmbeddingService } from '../../ml/imageEmbeddingService';
import { Asset } from '../../types/asset';

// Mock @xenova/transformers
const mockPipeline = jest.fn();
const mockExtractor = jest.fn();

jest.mock('@xenova/transformers', () => ({
  pipeline: mockPipeline,
}));

// Mock the eval function used in the service
const originalEval = global.eval;
beforeAll(() => {
  global.eval = jest.fn((code: string) => {
    if (code.includes('@xenova/transformers')) {
      return Promise.resolve({ pipeline: mockPipeline });
    }
    return originalEval(code);
  });
});

afterAll(() => {
  global.eval = originalEval;
});

describe('ClipEmbeddingService', () => {
  let service: ClipEmbeddingService;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset static promise
    (ClipEmbeddingService as any).extractorPromise = null;
    
    service = new ClipEmbeddingService();
    mockPipeline.mockResolvedValue(mockExtractor);
  });

  describe('generateEmbedding', () => {
    const mockAsset: Asset = {
      id: 'test-asset-123',
      tenantId: 'tenant-456',
      filename: 'http://example.com/test-image.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      uploadedAt: new Date('2023-01-01'),
      processingStatus: 'pending',
      containerId: 'container-789',
    };

    it('should generate embedding with correct parameters', async () => {
      const mockTensorData = new Float32Array([0.1, 0.2, 0.3, 0.4]);
      const mockTensor = { data: mockTensorData };
      mockExtractor.mockResolvedValue(mockTensor);

      const result = await service.generateEmbedding(mockAsset);

      expect(mockPipeline).toHaveBeenCalledWith(
        'image-feature-extraction',
        'Xenova/clip-vit-base-patch32'
      );

      expect(mockExtractor).toHaveBeenCalledWith(
        'http://example.com/test-image.jpg',
        {
          pooling: 'mean',
          normalize: true,
        }
      );

      expect(result).toEqual({
        assetId: 'test-asset-123',
        embedding: expect.arrayContaining([
          expect.closeTo(0.1, 5),
          expect.closeTo(0.2, 5), 
          expect.closeTo(0.3, 5),
          expect.closeTo(0.4, 5)
        ]),
        modelVersion: 'Xenova/clip-vit-base-patch32',
        dimensions: 4,
      });
    });

    it('should handle extractor errors', async () => {
      const error = new Error('Model loading failed');
      mockExtractor.mockRejectedValue(error);

      await expect(service.generateEmbedding(mockAsset)).rejects.toThrow(
        'Model loading failed'
      );
    });

    it('should handle pipeline creation errors', async () => {
      // Reset promise first
      (ClipEmbeddingService as any).extractorPromise = null;
      
      const error = new Error('Pipeline creation failed');
      mockPipeline.mockRejectedValue(error);

      await expect(service.generateEmbedding(mockAsset)).rejects.toThrow(
        'Pipeline creation failed'
      );
    });

    it('should reuse pipeline instance for multiple calls', async () => {
      const mockTensor = { data: new Float32Array([0.1, 0.2]) };
      mockExtractor.mockResolvedValue(mockTensor);

      await service.generateEmbedding(mockAsset);
      await service.generateEmbedding(mockAsset);

      // Pipeline should only be created once due to static caching
      expect(mockPipeline).toHaveBeenCalledTimes(1);
      expect(mockExtractor).toHaveBeenCalledTimes(2);
    });

    it('should handle empty tensor data', async () => {
      const mockTensor = { data: new Float32Array([]) };
      mockExtractor.mockResolvedValue(mockTensor);

      const result = await service.generateEmbedding(mockAsset);

      expect(result.embedding).toEqual([]);
      expect(result.dimensions).toBe(0);
    });

    it('should handle different asset types', async () => {
      const pngAsset = { ...mockAsset, mimeType: 'image/png', filename: 'http://example.com/test.png' };
      const mockTensor = { data: new Float32Array([0.5, 0.6]) };
      mockExtractor.mockResolvedValue(mockTensor);

      const result = await service.generateEmbedding(pngAsset);

      expect(mockExtractor).toHaveBeenCalledWith(
        'http://example.com/test.png',
        expect.any(Object)
      );
      expect(result.assetId).toBe('test-asset-123');
    });
  });
}); 