# VisionVault

**An AI-powered digital asset management platform with semantic search capabilities**

VisionVault is a modern, scalable platform for storing, organizing, and discovering visual content using advanced AI techniques. Built with TypeScript/Node.js, it combines traditional asset management with cutting-edge computer vision and natural language processing.

## **Overview**

VisionVault provides an intelligent way to manage digital assets through:

1. **Smart Asset Processing** - Automatically generates AI-powered tags and embeddings for uploaded images
2. **Vector Storage** - Efficiently stores and retrieves high-dimensional embeddings using Qdrant
3. **Semantic Search** - Find images using natural language queries, not just keywords
4. **Multi-tenant Architecture** - Secure, isolated environments for different users and organizations
5. **Retroactive Enrichment** - Process existing asset libraries with new AI capabilities

## **Key Features**

- **AI-Powered Tagging**: Automatic object detection and classification using YOLO models
- **Semantic Embeddings**: Generate rich vector representations using CLIP models
- **Hybrid Search**: Combine semantic similarity with traditional filtering
- **Asynchronous Processing**: Handle large-scale operations through message queues
- **Access Control**: Hierarchical permissions and tenant isolation
- **Real-time Processing**: Background workers for scalable asset enrichment

## **Architecture**

VisionVault uses a modern microservices-inspired architecture:

```
/
├── docs/                  # Architecture and usage documentation
├── src/
│   ├── api/               # REST API endpoints
│   ├── db/                # Database schemas and connections
│   ├── ml/                # Machine learning services (CLIP, YOLO)
│   ├── search/            # Semantic search implementation
│   ├── services/          # Business logic services
│   ├── workers/           # Background processing workers
│   └── types/             # TypeScript type definitions
├── docker-compose.yml     # Local development environment
└── package.json           # Dependencies and scripts
```

### **Tech Stack**

- **Backend**: TypeScript, Node.js, Express
- **AI/ML**: CLIP embeddings, YOLO object detection via Xenova Transformers
- **Databases**: PostgreSQL (metadata), Qdrant (vector storage)
- **Storage**: AWS S3 (via LocalStack for development)
- **Queuing**: AWS SQS for asynchronous processing
- **Infrastructure**: Docker, Docker Compose

## **Getting Started**

### **Prerequisites**

- Node.js 18+ (use `nvm use` if you have nvm)
- Docker and Docker Compose
- Git

### **Installation**

1. Clone the repository:
```bash
git clone <your-repo-url>
cd visionvault
```

2. Install dependencies:
```bash
npm install
```

3. Start the development environment:
```bash
docker-compose up
```

4. Verify the setup:
- API Health Check: http://localhost:3000/health
- Qdrant Dashboard: http://localhost:6333/dashboard

## **Usage**

### **Upload an Asset**

```bash
curl -X POST http://localhost:3000/api/upload \
  -H 'user-id: user123' \
  -H 'tenant-id: tenant456' \
  -H 'Content-Type: application/json' \
  -d '{
    "file": {
      "url": "https://example.com/image.jpg",
      "fileName": "example.jpg"
    },
    "containerId": "container1"
  }'
```

### **Search Assets**

```bash
curl -X POST http://localhost:3000/api/search \
  -H 'user-id: user123' \
  -H 'tenant-id: tenant456' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "images of cats and dogs"
  }'
```

### **Retroactive Enrichment**

Process existing assets that haven't been enriched yet:

```bash
curl -X POST http://localhost:3000/api/enrich \
  -H 'user-id: user123' \
  -H 'tenant-id: tenant456'
```

## **Testing**

Run the test suite:

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode for development
npm run test:watch
```

## **Documentation**

- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** - Detailed system architecture and design decisions
- **[USAGE_EXAMPLES.md](docs/USAGE_EXAMPLES.md)** - Comprehensive API examples and testing scenarios
- **[SEARCH_EVAL.md](docs/SEARCH_EVAL.md)** - Search quality evaluation and feedback mechanisms

## **Contributing**

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## **License**

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## **Acknowledgments**

- Built with [Xenova Transformers](https://github.com/xenova/transformers.js) for client-side AI
- Vector storage powered by [Qdrant](https://qdrant.tech/)
- Inspired by modern content management and AI research
