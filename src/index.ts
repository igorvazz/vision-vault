/**
 * VisionVault - AI-Powered Digital Asset Management Platform
 * 
 * Main Application Entry Point
 *
 * This file sets up and starts the Express server with all necessary middleware and routes
 * for the VisionVault asset management and semantic search platform.
 */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import routes from "./api/routes";

// Load environment variables
dotenv.config();

// Initialize Express app
const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Routes
app.use("/api", routes);

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// Start server
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
  console.log(`Health check available at http://localhost:${port}/health`);
});

import { EnrichmentWorker } from "./workers/enrichmentWorker";

const worker = new EnrichmentWorker();
worker.start();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  worker.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  worker.stop();
  process.exit(0);
});

export default app;
