export interface Config {
  s3: {
    bucket: string;
    endpoint?: string;
    region: string;
  };
  sqs: {
    queueUrl: string;
    endpoint?: string;
  };
  qdrant: {
    url: string;
    collection: string;
  };
  postgres: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
  ml: {
    clipModel: string;
    classificationModel: string;
  };
}

export const config: Config = {
  s3: {
    bucket: process.env.S3_BUCKET || 'visionvault-assets',
    endpoint: process.env.AWS_ENDPOINT,
    region: process.env.AWS_REGION || 'us-east-1',
  },
  sqs: {
    queueUrl: process.env.SQS_QUEUE_URL || 'http://localstack:4566/000000000000/asset-upload',
    endpoint: process.env.AWS_ENDPOINT,
  },
  qdrant: {
    url: process.env.QDRANT_URL || 'http://qdrant:6333',
    collection: process.env.QDRANT_COLLECTION || 'asset_embeddings',
  },
  postgres: {
    host: process.env.PG_HOST || 'postgres',
    port: Number(process.env.PG_PORT || 5432),
    database: process.env.PG_DATABASE || 'visionvault',
    user: process.env.PG_USER || 'visionvault',
    password: process.env.PG_PASSWORD || 'visionvault',
  },
  ml: {
    clipModel: process.env.CLIP_MODEL || 'Xenova/clip-vit-base-patch32',
    classificationModel: process.env.CLASSIFICATION_MODEL || 'Xenova/detr-resnet-101',
  },
};

function validateConfig(config: Config): void {
  if (!config.s3.bucket) {
    throw new Error('S3_BUCKET is required');
  }
  if (!config.postgres.host) {
    throw new Error('PG_HOST is required');
  }
  // Add more validations as needed
}

// Call this in your main app startup
validateConfig(config); 