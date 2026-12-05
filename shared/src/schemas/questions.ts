import { z } from "zod";
import {
  AnalyzeRequestSchema,
  AnalyzeResponseSchema,
  RequirementPrioritySchema,
} from "./analyze.js";

export const ClarificationCategorySchema = z.enum([
  "scope",
  "timeline",
  "budget",
  "functionality",
  "design",
  "technical",
  "content",
  "general",
]);
export type ClarificationCategory = z.infer<
  typeof ClarificationCategorySchema
>;

/**
 * Single client-facing clarification question derived from analysis gaps.
 */
export const ClarificationQuestionSchema = z.object({
  id: z.string().trim().min(1),
  question: z.string().trim().min(1),
  relatedRequirementId: z.string().trim().min(1).nullable(),
  category: ClarificationCategorySchema,
  priority: RequirementPrioritySchema,
  whyItMatters: z.string().trim().min(1),
  suggestedOptions: z
    .array(z.string().trim().min(1))
    .min(1)
    .max(6)
    .nullable(),
});
export type ClarificationQuestion = z.infer<typeof ClarificationQuestionSchema>;

/**
 * Request body contract for POST /api/questions.
 */
export const QuestionsRequestSchema = z.object({
  request: AnalyzeRequestSchema.shape.request,
  analysis: AnalyzeResponseSchema,
});
export type QuestionsRequest = z.infer<typeof QuestionsRequestSchema>;

/**
 * Validated response returned by POST /api/questions.
 */
export const QuestionsResponseSchema = z.object({
  questions: z.array(ClarificationQuestionSchema).max(12),
  meta: z.object({
    model: z.string().min(1),
    generatedAt: z.iso.datetime(),
    totalQuestions: z.number().int().nonnegative(),
  }),
});
export type QuestionsResponse = z.infer<typeof QuestionsResponseSchema>;
