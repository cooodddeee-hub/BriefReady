import { Router } from "express";
import { QuestionsRequestSchema, QuestionResolutionRequestSchema } from "../ai/ai.schema.js";
import type { AiService } from "../ai/ai.types.js";
import { createCloudflareAiService } from "../ai/cloudflare.service.js";
import { handleAiRouteError, sendValidationError } from "./aiError.js";

/**
 * Creates the clarification questions router. Accepts an optional AiService
 * instance to support deterministic automated testing.
 */
export function createQuestionsRouter(
  aiService: AiService = createCloudflareAiService(),
) {
  const router = Router();

  /**
   * POST /api/questions
   * Generates prioritized client clarification questions from the original
   * request and verified requirement analysis.
   */
  router.post("/", async (req, res, next) => {
    const parsed = QuestionsRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const result = await aiService.generateQuestions(
        parsed.data.request,
        parsed.data.analysis,
      );
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  router.post("/resolve", async (req, res, next) => {
    const parsed = QuestionResolutionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }
    try {
      const result = await aiService.resolveQuestionAnswer(parsed.data);
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  return router;
}
