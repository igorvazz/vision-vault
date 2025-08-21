# VisionVault - Usage Examples

This document provides step-by-step examples of how to use VisionVault for uploading assets, enriching them with AI-generated tags and embeddings, and performing semantic search.

## Prerequisites

1. Start the development environment:
```bash
docker-compose up
``# Upload to LocalStack S3
aws --endpoint-url=http://localhost:4566 s3 cp \
  /tmp/legacy_img.jpg \
  s3://visionvault-assets/7890/legacy-asset-123/legacy_img.jpg

# 3. Connect to Postgres and insert a "legacy" asset record
docker exec -it visionvault-postgres-1 psql -U visionvault -d visionvaulterify all services are running:
- API: http://localhost:3000/health
- Qdrant Dashboard: http://localhost:6333/dashboard
- Postgres: Available on port 5432


## Running Tests

Before using the system, you can run the comprehensive test suite to verify everything is working correctly.

### Run Tests Inside the API Container

```bash
# Enter the running API container
docker exec -it visionvault-api-1 bash

# Run all tests
npm test

# Run tests with coverage report
npm run test:coverage

# Run tests in watch mode (for development)
npm run test:watch
```

### Expected Test Output

Test Suites: 3 passed, 3 total
Tests: 22 passed, 22 total
Snapshots: 0 total
Time: 3.847 s

### Test Coverage

The test suite covers:
- **Upload Pipeline**: S3 storage, Postgres metadata, SQS queuing
- **ML Services**: CLIP embeddings, YOLO classification (mocked)
- **Error Scenarios**: Network failures, invalid inputs, service errors
- **Business Logic**: Asset creation, enrichment, data validation

## Sample Dataset

We'll use 4 test images to demonstrate the AI capabilities:

### Dogs on Skateboards
- **Dog 1**: https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a339d1b6-4205-4b9c-bdd7-c8be19225996/1712435336-4134575786-1.jpeg
- **Dog 2**: https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/167fd242-e2bd-4670-90b4-31752db0fa58/B85927A0FB5A0A7AE95E135ED48EF3A7112116AE8A9CD7F8F77932DAF7F33D18.jpeg

### Cats on Skateboards  
- **Cat 1**: https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/e01e55bc-ba53-4644-b589-2773fe0a253c/00689-5d208367-1647.jpeg
- **Cat 2**: https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/9d0246b0-6eb6-43c2-857d-80b5a445904d/0213C5BD5B138AE2F5C495C83502E3EE3EF63D307D3BCDFCD2E7BEDE78F6C997.jpeg

## 1. Upload Assets & Automatic Enrichment

Upload each test image. The system will automatically:
1. Store the file in S3
2. Save metadata in Postgres
3. Queue enrichment job in SQS
4. Generate embeddings (CLIP) and tags (YOLO) via background worker
5. Store results in Qdrant

### Upload Dog Images

```bash
# Dog 1
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a339d1b6-4205-4b9c-bdd7-c8be19225996/1712435336-4134575786-1.jpeg",
      "fileName": "dog_skateboard_1.jpg"
    },
    "containerId": "container1"
  }'

# Dog 2  
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/167fd242-e2bd-4670-90b4-31752db0fa58/B85927A0FB5A0A7AE95E135ED48EF3A7112116AE8A9CD7F8F77932DAF7F33D18.jpeg", 
      "fileName": "dog_skateboard_2.jpg"
    },
    "containerId": "container1"
  }'
```

### Upload Cat Images

```bash
# Cat 1
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/e01e55bc-ba53-4644-b589-2773fe0a253c/00689-5d208367-1647.jpeg",
      "fileName": "cat_skateboard_1.jpg"
    },
    "containerId": "container1"
  }'

# Cat 2
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/9d0246b0-6eb6-43c2-857d-80b5a445904d/0213C5BD5B138AE2F5C495C83502E3EE3EF63D307D3BCDFCD2E7BEDE78F6C997.jpeg",
      "fileName": "cat_skateboard_2.jpg"
    },
    "containerId": "container1"
  }'
```

**Expected Response:**
```json
{"assetId":"abc123-def456-ghi789"}
```

**Expected Logs:**
📨 Processing message: xyz789
🔄 Starting enrichment for asset abc123-def456-ghi789
✅ Generated embedding for asset abc123, dimensions: 512
✅ Generated tags for asset abc123: ["dog", "skateboard"]
✅ Enrichment complete for asset abc123 - stored in Qdrant



## 2. Verify Enrichment Status

Check that assets have been processed:

```bash
# Connect to Postgres
docker exec -it visionvault-postgres-1 psql -U visionvault -d visionvault

# Check processing status
SELECT id, filename, processing_status, uploaded_at FROM assets ORDER BY uploaded_at DESC;
```

Expected output:

id | filename | processing_status | uploaded_at
----------------------------------------|--------------------|--------------------|---------------------------
abc123-def456-ghi789 | dog_skateboard_1.jpg| completed | 2025-07-27 08:30:15.123
def456-ghi789-jkl012 | dog_skateboard_2.jpg| completed | 2025-07-27 08:30:18.456



## 3. Semantic Search Examples

### Basic Text Search

```bash
# Search for "animals on wheels"
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{"query": "animals on wheels"}'
```

**Expected Response:**
```json
{
  "items": [
    {
      "id": "abc123-def456-ghi789",
      "tenantId": "7890",
      "filename": "http://localstack:4566/visionvault-assets/7890/abc123-def456-ghi789/dog_skateboard_1.jpg",
      "mimeType": "image",
      "sizeBytes": "91114",
      "uploadedAt": "2025-07-27T08:30:15.123Z",
      "processingStatus": "completed",
      "containerId": "container1",
      "tags": [
        {"name": "skateboard", "confidence": 0.9956},
        {"name": "dog", "confidence": 0.9984}
      ]
    }
    ...
  ],
  "total": 4
}
```

### Tag-Filtered Search

#### Search for Cats Only

```bash
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "a pet playing with toys",
    "filters": [
      {"field": "tag", "operator": "eq", "value": "cat"}
    ]
  }'
```

#### Search for Skateboards (All Animals)

```bash
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "skateboard",
    "filters": [
      {"field": "tag", "operator": "in", "value": ["skateboard"]}
    ]
  }'
```

**Expected Response:**
```json
{
  "items": [
    {
      "id": "def456-ghi789-jkl012",
      "tags": [
        {"name": "skateboard", "confidence": 0.9956},
        {"name": "dog", "confidence": 0.9984}
      ]
    },
    {
      "id": "ghi789-jkl012-mno345", 
      "tags": [
        {"name": "skateboard", "confidence": 0.9996},
        {"name": "cat", "confidence": 0.9656}
      ]
    }
  ],
  "total": 2
}
```

### Multi-Tag Search

```bash
# Search for images containing BOTH cats AND skateboards
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "feline on wheels",
    "filters": [
      {"field": "tag", "operator": "in", "value": ["cat", "skateboard"]}
    ]
  }'
```

### Exclude Tags

```bash
# Search for skateboards but exclude dogs
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "skateboard",
    "filters": [
      {"field": "tag", "operator": "in", "value": ["skateboard"]},
      {"field": "tag", "operator": "nin", "value": ["dog"]}
    ]
  }'
```

## 4. Retroactive Enrichment

This demonstrates enriching assets that were uploaded but not yet processed (useful for legacy data).

### Simulate Legacy Assets

First, let's upload an image to S3 and create a "legacy" asset record that points to it:

```bash
# 1. Download an image locally
curl -o /tmp/legacy_img.jpg "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/c12c13d8-955c-496b-8eda-8e8c6591a5fa/4D548111EC5E3F6A55C36DFE4229C46FA6428EC05125BECC26F2FCD311E295ED.jpeg"

# 2. Upload to LocalStack S3
aws --endpoint-url=http://localhost:4566 s3 cp \
  /tmp/legacy_img.jpg \
  s3://visionvault-assets/7890/legacy-asset-123/legacy_img.jpg

# 3. Connect to Postgres and insert a "legacy" asset record
docker exec -it visionvault-postgres-1 psql -U visionvault -d visionvault

INSERT INTO assets (id, tenant_id, container_id, s3_bucket, s3_key, filename, mime_type, size_bytes, uploaded_at, processing_status)
VALUES (
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  '7890', 
  'container1',
  'visionvault-assets',
  '7890/legacy-asset-123/legacy_img.jpg',  -- Points to actual S3 file
  'legacy_img.jpg',
  'image',
  50000,
  NOW() - INTERVAL '1 day',
  'pending'  -- This will trigger enrichment
);
```

### Trigger Retroactive Enrichment

```bash
curl -X POST http://localhost:3000/api/enrich \
  -H 'user-id: 1234' -H 'tenant-id: 7890'
```

**Expected Response:**
```json
{}
```

**Expected Logs:**

🔄 Starting retroactive enrichment for tenant 7890
📋 Found 1 assets to enrich for tenant 7890
📤 Queued asset legacy-asset-123 for enrichment
✅ Retroactive enrichment queued 1 assets for tenant 7890
📨 Processing message: ...
🔄 Starting enrichment for asset legacy-asset-123


## 5. Monitoring & Verification

### Check Qdrant Dashboard

Visit http://localhost:6333/dashboard to see:
- Collection: `asset_embeddings`
- Points count: Should match your uploaded assets
- Vector dimensions: 512 (from CLIP model)

### Verify Data Flow

```bash
# Check SQS queue (should be empty when processing complete)
aws --endpoint-url=http://localhost:4566 sqs receive-message \
  --queue-url http://localhost:4566/000000000000/asset-upload

# Check S3 objects
aws --endpoint-url=http://localhost:4566 s3 ls s3://visionvault-assets --recursive

# Check Postgres status
docker exec -it visionvault-postgres-1 psql -U visionvault -d visionvault \
  -c "SELECT processing_status, COUNT(*) FROM assets GROUP BY processing_status;"
```

## 6. Access Control Examples

### Different Container Access

```bash
# Upload to container2 (user 1234 doesn't have access)
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a339d1b6-4205-4b9c-bdd7-c8be19225996/1712435336-4134575786-1.jpeg",
      "fileName": "restricted_image.jpg"
    },
    "containerId": "container2"
  }'

# Search as user 1234 - won't see container2 assets
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 1234' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{"query": "skateboard"}'

# Search as user 5678 - can see container2 assets
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: 5678' -H 'tenant-id: 7890' \
  -H 'Content-Type: application/json' \
  -d '{"query": "skateboard"}'
```

## Performance Notes

- **Upload Response Time**: ~200-500ms (sync S3 upload + Postgres insert)
- **Enrichment Processing**: ~2-5 seconds per image (async via worker)
- **Search Response Time**: ~100-300ms (hybrid semantic + keyword search)
- **Model Loading**: First request takes ~5-10 seconds (CLIP + YOLO model loading)

## Troubleshooting

### No Search Results
1. Check enrichment worker logs for processing errors
2. Verify assets have `processing_status = 'completed'` in Postgres
3. Check Qdrant dashboard for vector count

### Slow Processing
1. First requests are slow due to model loading (normal)
2. Check Docker container resources
3. Monitor SQS queue depth

### Access Denied
1. Verify `user-id` and `tenant-id` headers
2. Check `AccessControlService` configuration
3. Ensure `containerId` matches user permissions