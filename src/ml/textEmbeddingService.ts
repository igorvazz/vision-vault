import type {
    CLIPTokenizer,
    CLIPTextModelWithProjection,
    Tensor,
  } from "@xenova/transformers";
  
  export interface TextEmbeddingResult {
    text: string;
    embedding: number[];
    modelVersion: string;
    dimensions: number;
  }
  
  export interface TextEmbeddingService {
    generateEmbedding(text: string): Promise<TextEmbeddingResult>;
  }
  
  // Singleton Manager for the explicit text model and tokenizer
  class TextModelManager {
    static modelName = "Xenova/clip-vit-base-patch32";
    static tokenizer: CLIPTokenizer | null = null;
    static model: CLIPTextModelWithProjection | null = null;
  
    static async getInstances() {
      if (this.model === null || this.tokenizer === null) {
        const { AutoTokenizer, CLIPTextModelWithProjection } = await import(
          "@xenova/transformers"
        );
        this.tokenizer = await AutoTokenizer.from_pretrained(this.modelName);
        this.model = await CLIPTextModelWithProjection.from_pretrained(
          this.modelName
        );
      }
      return { tokenizer: this.tokenizer!, model: this.model! };
    }
  }
  
  export class ClipTextEmbeddingService implements TextEmbeddingService {
    async generateEmbedding(text: string): Promise<TextEmbeddingResult> {
      const { tokenizer, model } = await TextModelManager.getInstances();
  
      // Manually tokenize the text
      const textInputs = tokenizer([text], { padding: true, truncation: true });
  
      // Get the text embeddings from the model
      const { text_embeds }: { text_embeds: Tensor } = await model(textInputs);
  
      // Normalize the embeddings to a unit vector (important for search)
      const normalizedEmbeds = text_embeds.normalize(2, -1);
  
      const embedding = Array.from(normalizedEmbeds.data as Float32Array);
  
      return {
        text,
        embedding,
        modelVersion: TextModelManager.modelName,
        dimensions: normalizedEmbeds.dims[1],
      };
    }
  }