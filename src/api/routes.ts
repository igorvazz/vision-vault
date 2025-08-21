import express, { Request, Response } from "express";
import { AccessControlService } from "../services/accessControlService";
import { SearchFilter } from "../types/search";
import { SearchService } from "../search/searchService";
import { AssetService } from "../services/assetService";
import { RetroactiveEnrichmentService } from "../services/retroactiveEnrichmentService";

const router = express.Router();

const searchService = new SearchService(); // replace with actual search service implementation
const accessControlService = new AccessControlService(); // replace with actual access control service implementation
const assetService = new AssetService();
const retroactiveEnrichmentService = new RetroactiveEnrichmentService();

/**
 * Search assets
 *
 * POST /api/search
 */
router.post("/search", async (req: Request, res: Response) => {
  try {
    const { query, filters = [] } = req.body;

    const userId = req.headers["user-id"] as string;
    const tenantId = req.headers["tenant-id"] as string;

    if (!userId || !tenantId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Apply access control filters
    const authorizedContainerIds =
      accessControlService.getAuthorizedContainerIds(userId, tenantId);

    const allFilters: SearchFilter[] = [
      ...(filters as SearchFilter[]),
      {
        field: "tenantId",
        operator: "eq",
        value: tenantId,
      },
      {
        field: "containerId",
        operator: "in",
        value: authorizedContainerIds,
      },
    ];

    const results = await searchService.search(query, allFilters);

    return res.json(results);
  } catch (error) {
    console.error("Search error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * Upload a file from a given url, process it, and create an asset record.
 *
 * Note: for simplicitly sake, the file url is a robust/reliable location, no need to store it anywhere else.
 *
 * POST /api/upload
 */
router.post("/upload", async (req: Request, res: Response) => {
  const userId = req.headers["user-id"] as string;
  const tenantId = req.headers["tenant-id"] as string;

  if (!userId || !tenantId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { file, containerId } = req.body;
  if (!file || !file.url || !file.fileName) {
    return res.status(400).json({ error: "file must be provided" });
  }

  if (!containerId) {
    return res.status(400).json({ error: "containerId must be provided" });
  }

  const { assetId } = await assetService.create({
    file,
    containerId,
    userId,
    tenantId,
  });

  return res.status(201).json({ assetId });
});

/**
 * Retroactively enrich a tenants assets with embeddings and tags
 *
 * POST /api/enrich
 */
router.post("/enrich", async (req: Request, res: Response) => {
  const userId = req.headers["user-id"] as string;
  const tenantId = req.headers["tenant-id"] as string;

  if (!userId || !tenantId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  await retroactiveEnrichmentService.enrichAssets(tenantId);

  return res.status(201).json();
});

export default router;
