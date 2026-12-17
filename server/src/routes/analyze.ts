import { Router } from "express";
import { AnalyzeRequestSchema, MultiSourceAnalyzeRequestSchema } from "../ai/ai.schema.js";
import type { AiService } from "../ai/ai.types.js";
import { createCloudflareAiService } from "../ai/cloudflare.service.js";
import { handleAiRouteError, sendValidationError } from "./aiError.js";

/**
 * Creates the requirement analysis router. Accepts an optional AiService
 * instance to support deterministic automated testing.
 */
export function createAnalyzeRouter(
  aiService: AiService = createCloudflareAiService(),
) {
  const router = Router();

  /** POST /api/analyze/sources — extracts source-bound findings and proposed relationships. */
  router.post("/sources", async (req, res, next) => {
    const parsed = MultiSourceAnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }
    if (!aiService.analyzeSources) {
      res.status(501).json({ error: "Multi-source analysis is unavailable.", code: "OPERATION_UNAVAILABLE" });
      return;
    }
    try {
      const result = await aiService.analyzeSources(parsed.data);
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  /**
   * POST /api/analyze
   * Analyzes an informal client request into verified confirmed, unclear,
   * and missing requirements.
   */
  router.post("/", async (req, res, next) => {
    const parsed = AnalyzeRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const result = await aiService.analyzeRequest(parsed.data.request);
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  return router;
}
