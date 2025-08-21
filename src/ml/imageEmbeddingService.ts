/**
 * Image embedding service
 *
 * This service is responsible for generating vector embeddings from images.
 *
 * Implementation: Uses CLIP model via @xenova/transformers for lightweight,
 * CPU-only embedding generation without requiring GPU or Python dependencies.
 */

import { Asset } from "../types/asset";
import { config } from "../config";

export interface EmbeddingResult {
  assetId: string;
  embedding: number[];
  modelVersion: string;
  dimensions: number;
}

export interface EmbeddingService {
  generateEmbedding(asset: Asset): Promise<EmbeddingResult>;
}

/**
 * ClipEmbeddingService
 *
 * Lightweight runtime for generating image embeddings using a CLIP model.
 * This implementation relies on the @xenova/transformers library which
 * automatically downloads an ONNX-quantised version of the model at runtime
 * (≈50 MB) and executes it with plain CPU – no GPU or Python required.
 *
 * NOTE: For production you would warm-up the model and share the weights
 * between requests (e.g. with a singleton) to avoid cold-start latency.
 */
export class ClipEmbeddingService implements EmbeddingService {
  /**
   * Lazy-initialised CLIP feature-extraction pipeline instance. We keep it
   * static so every instantiation of the service re-uses the same model
   * weights, drastically reducing memory footprint under a multi-worker
   * Node.js deployment.
   */
  private static extractorPromise: Promise<any> | null = null;

  private async getExtractor() {
    if (!ClipEmbeddingService.extractorPromise) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      const { pipeline } = await eval('import("@xenova/transformers")');

      ClipEmbeddingService.extractorPromise = pipeline(
        "image-feature-extraction",
        config.ml.clipModel
      );
    }

    return ClipEmbeddingService.extractorPromise;
  }

  async generateEmbedding(asset: Asset): Promise<EmbeddingResult> {
    const extractor = await this.getExtractor();

    const embeddingTensor: any = await extractor(asset.filename, {
      pooling: "mean",
      normalize: true,
    });

    const embeddingArray = Array.from(embeddingTensor.data as Float32Array);

    return {
      assetId: asset.id,
      embedding: embeddingArray,
      modelVersion: config.ml.clipModel,
      dimensions: embeddingArray.length,
    };
  }
}
