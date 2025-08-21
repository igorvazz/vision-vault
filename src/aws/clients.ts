import { S3Client } from "@aws-sdk/client-s3";
import { SQSClient } from "@aws-sdk/client-sqs";
import { config } from "../config";

export const s3Client = new S3Client({
  region: config.s3.region,
  ...(config.s3.endpoint ? { 
    endpoint: config.s3.endpoint, 
    forcePathStyle: true 
  } : {}),
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  },
});

export const sqsClient = new SQSClient({
  region: config.s3.region,
  ...(config.sqs.endpoint ? { endpoint: config.sqs.endpoint } : {}),
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  },
}); 