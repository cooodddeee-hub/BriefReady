import { Router } from "express";
import { AiTestRequestSchema } from "../ai/ai.schema.js";
import type { AiService } from "../ai/ai.types.js";
import { createCloudflareAiService } from "../ai/cloudflare.service.js";
import { handleAiRouteError, sendValidationError } from "./aiError.js";

/**
 * Creates the AI integration router. Accepts an optional AiService instance
 * to support deterministic unit and integration testing.
 */
export function createAiRouter(
  aiService: AiService = createCloudflareAiService(),
) {
  const router = Router();

  /**
   * POST /api/ai/test
   * Smoke-test endpoint verifying Cloudflare Workers AI structured JSON output.
   */
  router.post("/test", async (req, res, next) => {
    const parsed = AiTestRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const result = await aiService.runSmokeTest(parsed.data.message);
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  return router;
}
