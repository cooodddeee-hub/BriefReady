import { Router } from "express";
import {
  buildBriefDocxFilename,
  buildBriefPdfFilename,
} from "@briefready/shared";
import {
  BriefDocxExportRequestSchema,
  BriefGenerateRequestSchema,
  BriefPdfExportRequestSchema,
} from "../ai/ai.schema.js";
import type { AiService } from "../ai/ai.types.js";
import { createCloudflareAiService } from "../ai/cloudflare.service.js";
import { DOCX_MIME_TYPE, generateBriefDocx } from "../docx/briefDocx.service.js";
import { generateBriefPdf } from "../pdf/briefPdf.service.js";
import { handleAiRouteError, sendValidationError } from "./aiError.js";

/**
 * Creates the Project Brief generation & PDF export router. Accepts an optional
 * AiService instance to support deterministic automated testing.
 */
export function createBriefRouter(
  aiService: AiService = createCloudflareAiService(),
) {
  const router = Router();

  /**
   * POST /api/brief
   * Generates a grounded, editable Project Brief from the original client
   * request and verified requirement analysis.
   */
  router.post("/", async (req, res, next) => {
    const parsed = BriefGenerateRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const result = await aiService.generateProjectBrief(
        parsed.data.request,
        parsed.data.analysis,
        parsed.data.resolutions,
        parsed.data.questions,
      );
      res.status(200).json(result);
    } catch (error) {
      handleAiRouteError(error, res, next);
    }
  });

  /**
   * POST /api/brief/pdf
   * Validates the current edited ProjectBrief and returns a formatted multi-page PDF.
   */
  router.post("/pdf", async (req, res, next) => {
    const parsed = BriefPdfExportRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const filename = buildBriefPdfFilename(parsed.data.brief.projectTitle);
      const { buffer } = await generateBriefPdf(parsed.data.brief);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "no-store");
      res.status(200).send(buffer);
    } catch (error) {
      next(error);
    }
  });

  /**
   * POST /api/brief/docx
   * Validates the current edited ProjectBrief and returns a formatted Word (.docx) document.
   */
  router.post("/docx", async (req, res, next) => {
    const parsed = BriefDocxExportRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    try {
      const filename = buildBriefDocxFilename(parsed.data.brief.projectTitle);
      const buffer = await generateBriefDocx(parsed.data.brief);

      res.setHeader("Content-Type", DOCX_MIME_TYPE);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "no-store");
      res.status(200).send(buffer);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
