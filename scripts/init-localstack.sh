#!/bin/bash
set -e

echo "Waiting for LocalStack to be ready..."
until curl -s http://localstack:4566/_localstack/health > /dev/null 2>&1; do
  echo "LocalStack not ready yet, waiting..."
  sleep 2
done

echo "LocalStack is ready!"

# Set AWS config for the container
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=us-east-1

echo "Creating SQS queue..."
aws sqs create-queue \
  --queue-name asset-upload \
  --endpoint-url http://localstack:4566 \
  --region us-east-1 || echo "Queue might already exist"

echo "Creating S3 bucket..."
aws s3 mb s3://visionvault-assets \
  --endpoint-url http://localstack:4566 \
  --region us-east-1 || echo "Bucket might already exist"

echo "LocalStack resources initialized successfully!"