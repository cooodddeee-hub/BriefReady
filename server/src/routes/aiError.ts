import type { NextFunction, Response } from "express";
import { z, type ZodError } from "zod";
import { AiServiceError } from "../ai/ai.types.js";

/**
 * Sends a standardized 400 validation error response without leaking internals.
 */
export function sendValidationError(res: Response, error: ZodError): void {
  res.status(400).json({
    error: "Invalid request payload.",
    details: z.flattenError(error).fieldErrors,
  });
}

/**
 * Maps typed AI service errors to safe HTTP responses and forwards unexpected errors.
 */
export function handleAiRouteError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof AiServiceError) {
    console.error(`[ai] ${error.code}: ${error.message}`);
    res.status(error.statusCode).json({
      error: error.message,
      code: error.code,
    });
    return;
  }

  next(error);
}
