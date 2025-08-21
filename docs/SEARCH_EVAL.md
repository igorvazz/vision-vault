# Search Evaluation & Feedback Loop

This document describes how VisionVault captures user feedback, measures search quality, and iterates on ranking models in a safe, data-driven fashion.

---

## 1  Feedback Capture

| Signal | Source | Granularity | Purpose |
|--------|--------|-------------|---------|
| **Query / Top-K results** | API gateway (every search response) | per-query | Ground-truth for offline replay & metrics |
| **Click / Open asset** | Front-end → `/api/feedback` *(action: `click`)* | per-interaction | Primary relevance signal (implicit positive) |
| **Dwell time ≥ t** | Front-end heartbeat or unload event | per-interaction | Strong positive signal (user consumed content) |
| **Dismiss / Skip** | Front-end *(action: `dismiss`)* | per-interaction | Weak negative signal |
| **Like / Add tag** | UI buttons | per-interaction | Explicit relevance / metadata quality |
| **Upload → Search** | Correlate sessions | session | Discovery success rate |

Implementation stub (backend):
```ts
// src/search/searchService.ts
recordFeedback({ userId, assetId, action, timestamp });
```
Internally this emits on `SearchFeedbackBus` (Node `EventEmitter`). A lightweight listener writes JSON lines to S3 or forwards to Kafka; in production we would replace this with AWS EventBridge + Kinesis Firehose.

## 2  Data Pipeline
```
            ┌─────────────┐        ┌──────────┐
            │Node API     │        │EventBridge│
Search Resp ►│emit events  ├──▶json│   Bus     │
            └─────────────┘        └────┬──────┘
                                        │
                                (Kinesis Firehose)
                                        ▼
                                Amazon S3 (Data Lake)
                                        ▼
                               AWS Glue Catalog
                                        ▼
                              Athena / Trino SQL
```
Reasons:
* **Cheap & durable** storage of raw events (append-only Parquet).
* Serverless querying for ad-hoc analysis.
* Same lake feeds ML training jobs (SageMaker, Databricks).

## 3  Offline Evaluation
1. Nightly job replays past N days of queries against the **current** search index.
2. Compute standard IR metrics:
   * **CTR@K**
   * **nDCG@10** (implicit relevance from clicks/dwell)
   * **MRR** for first relevant click
   * **Tag-recall / precision** for facet filtering
3. Publish results to QuickSight dashboards & compare to historical baselines.
4. Regression guard: pipeline fails build if any key metric drops > 2 %.

## 4  Online Experiments
* Feature flag service (e.g. LaunchDarkly) assigns traffic ⓐ control vs. ⓑ candidate ranker.
* Interleaving (Team Draft) preferred over A/B for higher sensitivity with less traffic.
* Metrics streamed near-real-time to ClickHouse → Grafana for alerting (< 5 min latency).

## 5  Learning to Rank (Future Work)
1. **Feature generation** – combine:
   * Semantic similarity score
   * Keyword match score
   * Asset freshness, popularity, ACL depth, etc.
2. **Model** – LambdaMART or LightGBM-rank on offline logs.
3. Periodic retraining (daily) & shadow deployment.
4. Canary promotion conditioned on online metrics improving.

## 6  Privacy & Safety
* Pseudonymise user IDs before storage.
* TTL / GDPR erase pipeline to delete user data on request.
* Aggregate metrics only made available to tenant admins.

## 7  Minimal Stub in Repo (implemented)
* `SearchFeedbackBus` – in-process event emitter.
* `recordFeedback()` – API hook.
* `feedbackCollector.ts` – sample listener writing to `/tmp/search_feedback.log` (disabled by default).

These stubs prove the loop can be wired end-to-end while keeping scope manageable for the challenge. 