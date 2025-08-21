# VisionVault Architecture

## System Overview

VisionVault is a scalable, multi-tenant digital asset management platform built with Node.js and TypeScript. It provides AI-powered features for image upload, enrichment with tags and embeddings, and hybrid semantic search. The system uses a microservices-inspired architecture with asynchronous processing for scalability and integrates with AWS services (simulated locally via LocalStack).

This implementation features a fully decoupled upload and enrichment pipeline with S3 storage, Postgres metadata, SQS queuing, and background workers.

Key components include:
- **API Layer**: Handles HTTP requests for upload, search, and enrichment.
- **Services Layer**: Business logic for assets, access control, enrichment, and search.
- **ML Layer**: Generates embeddings and tags using AI models (CLIP + YOLO via Xenova Transformers).
- **Data Layer**: Stores metadata in Postgres, vectors in Qdrant, and asset files in S3.
- **Worker Layer**: Background SQS consumers for asynchronous enrichment processing.

### Architecture Diagram

> **Note**: To view the architecture diagram below, install the [Mermaid Preview extension](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid) in VS Code for proper rendering.


```mermaid
graph TD
    A[Client] -->|Upload Asset| B[API Gateway / Express]
    B --> C[Asset Service]
    C --> L[S3 Asset Storage]
    C --> P[Postgres Metadata]
    C --> E[SQS Enrichment Queue]
    E --> F[Enrichment Worker]
    F --> L
    F --> G[CLIP / YOLO Models]
    G --> D[Qdrant Vectors]
    P --> F
    A -->|Search Query| B
    B --> J[Search Service]
    J --> K[Access Control Service]
    J --> D
    A -->|Retroactive Enrich| B
    B --> R[Retroactive Service]
    R --> P
    R --> E
```

## Data Flow

### Asset Upload and Enrichment Flow
1. Client sends upload request with file URL and metadata.
2. **AssetService** downloads the file from the provided URL and uploads it to **S3** for reliable storage.
3. **AssetService** creates a metadata record in **Postgres** with `processing_status = 'pending'`.
4. **AssetService** publishes an enrichment message `{assetId, tenantId}` to **SQS**.
5. **EnrichmentWorker** polls SQS, retrieves the message, and fetches asset metadata from Postgres.
6. Worker downloads the image from S3 using LocalStack HTTP endpoint.
7. Calls **CLIP** (embeddings) and **YOLO** (object detection) models via Xenova Transformers.
8. Stores 512-dimensional embeddings and extracted tags in **Qdrant**.
9. Updates Postgres `processing_status = 'completed'` and deletes SQS message.

### Search Flow
1. Client sends search query with text and filters.
2. API validates user/tenant and calls SearchService.
3. SearchService generates query embedding using CLIP text encoder.
4. Queries Qdrant for semantic matches, applies filters and ACL from AccessControlService.
5. Combines with keyword search if hybrid (Qdrant supports hybrid search natively).
6. Returns ranked results, retrieving additional metadata from Qdrant payload.

### Retroactive Enrichment Flow 
1. API calls **RetroactiveEnrichmentService** for a tenant.
2. Service queries **Postgres** for assets with `processing_status IN ('pending', 'failed')`.
3. Batches and re-queues them for enrichment via **SQS**.
4. **EnrichmentWorker** processes them using the same pipeline as new uploads.

## Component Interaction

- **API Routes** interact with **Services** (Asset, Search, RetroactiveEnrichment).
- **AssetService** interacts with **S3** for file storage, **Postgres** for metadata, and **SQS** for async enrichment.
- **EnrichmentWorker** polls **SQS**, reads from **Postgres**, downloads from **S3**, and writes to **Qdrant**.
- **ML Services** (ClipEmbeddingService, YoloClassificationService) use **Xenova Transformers** for local AI inference.
- **SearchService** interacts with **Qdrant** for vector search and **AccessControlService** for ACL filters.
- **RetroactiveEnrichmentService** queries **Postgres** and publishes to **SQS**.

Components communicate via:
- **Synchronous**: Direct calls within the Node.js app for API responses
- **Asynchronous**: SQS messages for enrichment processing
- **Storage**: Postgres for metadata persistence, Qdrant for vector similarity, S3 for raw assets

## AWS Service Mapping

**Local Development**:
- **Compute**: Node.js API + background worker in Docker containers
- **Storage**: LocalStack S3 for asset files
- **Database**: Postgres for metadata, Qdrant for vectors and search
- **Queueing**: LocalStack SQS for asynchronous enrichment
- **ML/AI**: Xenova Transformers (CLIP + YOLO) running locally in Node.js

**Production Mapping**:
- **Compute**: ECS/Fargate for API; Lambda or ECS for enrichment workers
- **Storage**: S3 for asset files storage and retrieval
- **Database**: RDS Postgres for metadata; Qdrant Cloud or self-hosted on EKS for vectors
- **ML/AI**: Amazon Bedrock for managed AI models (Titan Embeddings, Claude) or continue with Xenova
- **Queueing**: SQS for asynchronous enrichment tasks
- **Monitoring**: CloudWatch for logs and metrics
- **Security**: Cognito for auth, IAM for service roles

## Scaling Considerations

To handle 100M+ assets and high query volume:

**Architecture Foundations**:
- **Decoupled Processing**: Upload and enrichment are fully separated via SQS
- **Async Workers**: Background processing scales independently of API throughput
- **Persistent Storage**: Postgres ensures metadata survives restarts; S3 provides infinite storage

**Production Scaling**:
- **Horizontal Scaling**: Run multiple API instances behind ALB; scale workers based on SQS queue depth
- **Database Scaling**: Postgres read replicas; Qdrant clustering with sharding by tenantId
- **Worker Scaling**: Auto-scaling ECS tasks or Lambda concurrency based on queue metrics
- **Caching**: ElastiCache for ACL results and frequent searches
- **Batch Processing**: Retroactive enrichment processes assets in configurable batches

## Tenant Isolation & Access Control

**Multi-tenant isolation with row-level security:

1. **Metadata (Postgres)** – Every asset row includes `tenant_id` for strict isolation
2. **Objects (S3)** – Files stored with tenant-scoped keys: `{tenantId}/{assetId}/{filename}`
3. **Vectors (Qdrant)** – Each point payload includes `tenantId` and `containerId` for server-side filtering
4. **API Enforcement** – All routes validate `tenant-id` header and inject mandatory filters
5. **Worker Security** – Enrichment processes only assets belonging to the message's tenantId

**AccessControlService** provides container-level permissions within tenants:
- Hardcoded ACL map: `{tenantId: {userId: [containerIds]}}`
- SearchService filters results by authorized containers
- Supports hierarchical permissions (teams, nested folders)

### Search Flow
1. Client sends search query with text and filters.
2. API validates user/tenant and calls **SearchService**.
3. **SearchService** generates query embedding using **CLIP text encoder**.
4. Queries **Qdrant** for semantic matches, applies filters and ACL from AccessControlService.
5. Combines **semantic similarity (70%) + keyword relevance (30%)** for hybrid scoring.
6. Applies post-filtering for tag-based searches.
7. Returns ranked results with pagination support.

### 🚧 TODO
- **Error Handling**: Implement retry logic and dead letter queues
- **Monitoring**: Add metrics for queue depth, processing latency, success rates
- **Testing**: Add more Unit tests for services; integration tests for full pipeline
- **Search Analytics**: Extend feedback capture for search quality measurement
