import { YoloClassificationService } from '../../ml/imageClassificationService';
import { Asset } from '../../types/asset';

// Mock @xenova/transformers
const mockPipeline = jest.fn();
const mockDetector = jest.fn();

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

describe('YoloClassificationService', () => {
  let service: YoloClassificationService;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset static promise
    (YoloClassificationService as any).detectorPromise = null;
    
    service = new YoloClassificationService();
    mockPipeline.mockResolvedValue(mockDetector);
  });

  describe('classifyImage', () => {
    const mockAsset: Asset = {
      id: 'test-asset-456',
      tenantId: 'tenant-789',
      filename: 'http://example.com/dog-image.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2048,
      uploadedAt: new Date('2023-02-01'),
      processingStatus: 'pending',
      containerId: 'container-123',
    };

    it('should classify image with correct parameters', async () => {
      const mockDetections = [
        {
          label: 'dog',
          score: 0.95,
          box: { xmin: 10, ymin: 20, xmax: 100, ymax: 150 }
        },
        {
          label: 'person',
          score: 0.85,
          box: { xmin: 50, ymin: 30, xmax: 200, ymax: 300 }
        }
      ];
      mockDetector.mockResolvedValue(mockDetections);

      const result = await service.classifyImage(mockAsset);

      expect(mockPipeline).toHaveBeenCalledWith(
        'object-detection',
        'Xenova/detr-resnet-101' // Updated to match actual config
      );

      expect(mockDetector).toHaveBeenCalledWith(
        'http://example.com/dog-image.jpg',
        { threshold: 0.25 }
      );

      expect(result).toEqual({
        assetId: 'test-asset-456',
        tags: [
          { name: 'dog', confidence: 0.95 },
          { name: 'person', confidence: 0.85 }
        ],
        categories: [
          { name: 'dog', confidence: 0.95 },
          { name: 'person', confidence: 0.85 }
        ],
        objects: [
          {
            name: 'dog',
            confidence: 0.95,
            boundingBox: { x: 10, y: 20, width: 90, height: 130 }
          },
          {
            name: 'person',
            confidence: 0.85,
            boundingBox: { x: 50, y: 30, width: 150, height: 270 }
          }
        ],
        modelVersion: 'Xenova/detr-resnet-101' // Updated to match actual config
      });
    });

    it('should handle empty detections', async () => {
      mockDetector.mockResolvedValue([]);

      const result = await service.classifyImage(mockAsset);

      expect(result.tags).toEqual([]);
      expect(result.categories).toEqual([]);
      expect(result.objects).toEqual([]);
      expect(result.assetId).toBe('test-asset-456');
    });

    it('should handle detector errors', async () => {
      const error = new Error('Detection failed');
      mockDetector.mockRejectedValue(error);

      await expect(service.classifyImage(mockAsset)).rejects.toThrow(
        'Detection failed'
      );
    });

    it('should deduplicate tags by highest confidence', async () => {
      const mockDetections = [
        { label: 'dog', score: 0.9, box: { xmin: 0, ymin: 0, xmax: 50, ymax: 50 } },
        { label: 'dog', score: 0.7, box: { xmin: 10, ymin: 10, xmax: 60, ymax: 60 } },
        { label: 'cat', score: 0.8, box: { xmin: 20, ymin: 20, xmax: 70, ymax: 70 } }
      ];
      mockDetector.mockResolvedValue(mockDetections);

      const result = await service.classifyImage(mockAsset);

      expect(result.tags).toEqual([
        { name: 'dog', confidence: 0.9 }, // Highest confidence for 'dog'
        { name: 'cat', confidence: 0.8 }
      ]);

      expect(result.objects).toHaveLength(3); // All objects preserved
    });

    it('should calculate bounding box dimensions correctly', async () => {
      const mockDetections = [
        {
          label: 'test-object',
          score: 0.75,
          box: { xmin: 100, ymin: 200, xmax: 400, ymax: 600 }
        }
      ];
      mockDetector.mockResolvedValue(mockDetections);

      const result = await service.classifyImage(mockAsset);

      expect(result.objects[0].boundingBox).toEqual({
        x: 100,
        y: 200,
        width: 300, // 400 - 100
        height: 400 // 600 - 200
      });
    });

    it('should reuse detector instance for multiple calls', async () => {
      mockDetector.mockResolvedValue([]);

      await service.classifyImage(mockAsset);
      await service.classifyImage(mockAsset);

      // Pipeline should only be created once due to static caching
      expect(mockPipeline).toHaveBeenCalledTimes(1);
      expect(mockDetector).toHaveBeenCalledTimes(2);
    });

    it('should handle pipeline creation errors', async () => {
      // Reset promise first
      (YoloClassificationService as any).detectorPromise = null;
      
      const error = new Error('Pipeline creation failed');
      mockPipeline.mockRejectedValue(error);

      await expect(service.classifyImage(mockAsset)).rejects.toThrow(
        'Pipeline creation failed'
      );
    });
  });
}); 