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

export const ResolutionStatusSchema = z.enum([
  "partially_resolved",
  "resolved",
  "unresolved",
]);
export type ResolutionStatus = z.infer<typeof ResolutionStatusSchema>;

export const ScopeDispositionSchema = z.enum([
  "include",
  "defer",
  "exclude",
  "undecided",
]);
export type ScopeDisposition = z.infer<typeof ScopeDispositionSchema>;

export const AnswerStatusSchema = z.enum(["answered", "unanswered"]);
export type AnswerStatus = z.infer<typeof AnswerStatusSchema>;

/** Derived answer state for a question, including questions with no submission yet. */
export const QuestionAnswerStateSchema = z
  .object({
    questionId: z.string().trim().min(1).max(100),
    answerStatus: AnswerStatusSchema,
    resolutionStatus: ResolutionStatusSchema.nullable(),
    disposition: ScopeDispositionSchema.nullable(),
  })
  .strict()
  .superRefine((state, context) => {
    if (state.answerStatus === "unanswered" && (state.resolutionStatus !== null || state.disposition !== null)) {
      context.addIssue({ code: "custom", message: "Unanswered questions cannot have a resolution or disposition." });
    }
    if (state.answerStatus === "answered" && (state.resolutionStatus === null || state.disposition === null)) {
      context.addIssue({ code: "custom", message: "Answered questions require resolution status and scope disposition." });
    }
    if (state.resolutionStatus === "resolved" && state.disposition === "undecided") {
      context.addIssue({ code: "custom", message: "Resolved answers require an explicit scope disposition." });
    }
  });
export type QuestionAnswerState = z.infer<typeof QuestionAnswerStateSchema>;

export const ClarificationAnswerTextSchema = z
  .string()
  .min(1, "An answer is required.")
  .max(4000, "Answers must be 4,000 characters or fewer.")
  .refine((answer) => answer.trim().length > 0, "An answer is required.");

export const QuestionResolutionAiResultSchema = z
  .object({
    questionId: z.string().trim().min(1).max(100),
    relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
    answer: ClarificationAnswerTextSchema,
    resolutionStatus: ResolutionStatusSchema,
    disposition: ScopeDispositionSchema,
    interpretation: z.string().trim().min(1).max(1500),
    followUpQuestion: z.string().trim().min(1).max(1000).nullable(),
  })
  .strict();
export type QuestionResolutionAiResult = z.infer<
  typeof QuestionResolutionAiResultSchema
>;

/** A validated user answer and its separate, answer-derived interpretation. */
export const QuestionResolutionRecordSchema = z
  .object({
    questionId: z.string().trim().min(1).max(100),
    questionText: z.string().min(1).max(2000),
    relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
    answer: ClarificationAnswerTextSchema,
    answerStatus: z.literal("answered"),
    resolutionStatus: ResolutionStatusSchema,
    disposition: ScopeDispositionSchema,
    interpretation: z.string().trim().min(1).max(1500),
    followUpQuestion: z.string().trim().min(1).max(1000).nullable(),
    source: z.literal("user_answer"),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((record, context) => {
    if (record.resolutionStatus === "resolved" && record.disposition === "undecided") {
      context.addIssue({ code: "custom", message: "Resolved answers require an explicit scope disposition.", path: ["disposition"] });
    }
  });
export type QuestionResolutionRecord = z.infer<
  typeof QuestionResolutionRecordSchema
>;

/** Request body for POST /api/questions/resolve. */
const AnswerableClarificationQuestionSchema = ClarificationQuestionSchema.extend({
  id: z.string().trim().min(1).max(100),
  question: z.string().trim().min(1).max(2000),
  relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
  whyItMatters: z.string().trim().min(1).max(500),
  suggestedOptions: z.array(z.string().trim().min(1).max(250)).min(1).max(6).nullable(),
}).strict();

function sameQuestionIdentity(
  left: z.infer<typeof AnswerableClarificationQuestionSchema>,
  right: z.infer<typeof AnswerableClarificationQuestionSchema>,
): boolean {
  return left.id === right.id && left.question === right.question &&
    left.relatedRequirementId === right.relatedRequirementId &&
    left.category === right.category && left.priority === right.priority &&
    left.whyItMatters === right.whyItMatters &&
    JSON.stringify(left.suggestedOptions) === JSON.stringify(right.suggestedOptions);
}

export const QuestionResolutionRequestSchema = z
  .object({
    request: AnalyzeRequestSchema.shape.request,
    analysis: AnalyzeResponseSchema,
    questions: z.array(AnswerableClarificationQuestionSchema).max(12),
    question: AnswerableClarificationQuestionSchema,
    answer: ClarificationAnswerTextSchema,
  })
  .strict()
  .refine(
    (input) => input.questions.some((question) => sameQuestionIdentity(question, input.question)),
    { message: "Submitted question must exactly match an item in the current generated question set.", path: ["question"] },
  )
  .superRefine((input, context) => {
    const ids = input.questions.map((question) => question.id);
    if (new Set(ids).size !== ids.length) {
      context.addIssue({ code: "custom", message: "Generated question IDs must be unique.", path: ["questions"] });
    }
  });
export type QuestionResolutionRequest = z.infer<
  typeof QuestionResolutionRequestSchema
>;

export const QuestionResolutionResponseSchema = z
  .object({
    resolution: QuestionResolutionRecordSchema,
    meta: z.object({
      model: z.string().min(1),
      generatedAt: z.iso.datetime(),
    }),
  })
  .strict();
export type QuestionResolutionResponse = z.infer<
  typeof QuestionResolutionResponseSchema
>;
