/**
 * Image classification service
 *
 * This service is responsible for extracting tags, labels, and other metadata from images.
 *
 * Implementation: Uses DETR object detection model via @xenova/transformers
 * for lightweight, CPU-only classification without requiring GPU or Python dependencies.
 */

import { Asset } from "../types/asset";
import { config } from "../config";

export interface ClassificationResult {
  assetId: string;
  tags: Array<{ name: string; confidence: number }>;
  categories: Array<{ name: string; confidence: number }>;
  objects: Array<{
    name: string;
    confidence: number;
    boundingBox?: { x: number; y: number; width: number; height: number };
  }>;
  modelVersion: string;
}

export interface ClassificationService {
  classifyImage(asset: Asset): Promise<ClassificationResult>;
}

/**
 * YoloClassificationService
 *
 * Uses a tiny YOLOv8 model via @xenova/transformers' `object-detection` pipeline
 * to extract object-level tags from an image. The service returns a
 * ClassificationResult which can be stored alongside the asset metadata and
 * later used for faceted / tag-based filtering during search.
 */
export class YoloClassificationService implements ClassificationService {
  private static detectorPromise: Promise<any> | null = null;

  private async getDetector() {
    if (!YoloClassificationService.detectorPromise) {
      const { pipeline } = await eval('import("@xenova/transformers")');
      
      YoloClassificationService.detectorPromise = pipeline(
        "object-detection",
        config.ml.classificationModel  // Use config
      );
    }
    return YoloClassificationService.detectorPromise;
  }

  async classifyImage(asset: Asset): Promise<ClassificationResult> {
    const detector = await this.getDetector();

    const detections: any[] = await detector(asset.filename, {
      threshold: 0.25,
    });

    const objects = detections.map((det) => {
      const xMin = det.box.xmin;
      const yMin = det.box.ymin;
      const xMax = det.box.xmax;
      const yMax = det.box.ymax;

      return {
        name: det.label as string,
        confidence: det.score as number,
        boundingBox: {
          x: xMin,
          y: yMin,
          width: xMax - xMin,
          height: yMax - yMin,
        },
      };
    });

    // Derive simple tag + categories lists from detected objects
    const tagMap = new Map<string, number>();
    for (const obj of objects) {
      const current = tagMap.get(obj.name) || 0;
      tagMap.set(obj.name, Math.max(current, obj.confidence));
    }

    const tags = Array.from(tagMap.entries()).map(([name, confidence]) => ({
      name,
      confidence,
    }));

    const categories = tags; // For now categories mirror tags – can be extended.

    return {
      assetId: asset.id,
      tags,
      categories,
      objects,
      modelVersion: config.ml.classificationModel,  // Use config
    };
  }
}
