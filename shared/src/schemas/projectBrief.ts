import { z } from "zod";
import { AnalyzeRequestSchema, AnalyzeResponseSchema } from "./analyze.js";
import {
  ClarificationQuestionSchema,
  QuestionResolutionRecordSchema,
} from "./questions.js";

export const BriefItemStatusSchema = z.enum([
  "confirmed",
  "proposed",
  "to_be_confirmed",
]);
export type BriefItemStatus = z.infer<typeof BriefItemStatusSchema>;

/**
 * Editable brief entry with optional traceability to a verified requirement ID and quote.
 */
export const BriefSectionItemSchema = z.object({
  id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(5000),
  status: BriefItemStatusSchema,
  relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
  evidence: z.string().trim().min(1).max(2000).nullable(),
});
export type BriefSectionItem = z.infer<typeof BriefSectionItemSchema>;

/**
 * Editable timeline milestone entry.
 */
export const BriefMilestoneSchema = z.object({
  id: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(300),
  targetTiming: z.string().trim().min(1).max(300),
  status: BriefItemStatusSchema,
  relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
  evidence: z.string().trim().min(1).max(2000).nullable(),
});
export type BriefMilestone = z.infer<typeof BriefMilestoneSchema>;

/**
 * Budget section; must remain "to_be_confirmed" unless explicitly stated in the request.
 */
export const BriefBudgetSchema = z.object({
  mentionedInRequest: z.boolean(),
  summary: z.string().trim().min(1).max(2000),
  status: BriefItemStatusSchema,
  evidence: z.string().trim().min(1).max(2000).nullable(),
});
export type BriefBudget = z.infer<typeof BriefBudgetSchema>;

/**
 * Unresolved decision requiring client confirmation before scope lock.
 */
export const BriefUnresolvedDecisionSchema = z.object({
  id: z.string().trim().min(1).max(100),
  topic: z.string().trim().min(1).max(300),
  detail: z.string().trim().min(1).max(5000),
  status: z.literal("to_be_confirmed"),
  relatedRequirementId: z.string().trim().min(1).max(100).nullable(),
  evidence: z.string().trim().min(1).max(2000).nullable(),
});
export type BriefUnresolvedDecision = z.infer<
  typeof BriefUnresolvedDecisionSchema
>;

/**
 * Complete editable Project Brief document generated from the request and verified analysis.
 */
export const ProjectBriefSchema = z.object({
  projectTitle: z
    .string()
    .trim()
    .min(1, "Project title cannot be empty.")
    .max(300, "Project title must be 300 characters or fewer."),
  projectOverview: z
    .string()
    .trim()
    .min(1, "Project overview cannot be empty.")
    .max(10000, "Project overview must be 10,000 characters or fewer."),
  clientGoals: z.array(BriefSectionItemSchema).max(20),
  confirmedRequirements: z.array(BriefSectionItemSchema).max(50),
  proposedDeliverables: z.array(BriefSectionItemSchema).max(50),
  scopeIncluded: z.array(BriefSectionItemSchema).max(50),
  scopeExcluded: z.array(BriefSectionItemSchema).max(50),
  timelineAndMilestones: z.array(BriefMilestoneSchema).max(20),
  budget: BriefBudgetSchema,
  technicalRequirements: z.array(BriefSectionItemSchema).max(30),
  unresolvedDecisions: z.array(BriefUnresolvedDecisionSchema).max(50),
  acceptanceCriteria: z.array(BriefSectionItemSchema).max(30),
  userProvidedAnswers: z.array(QuestionResolutionRecordSchema).max(12).optional(),
  generatedDate: z.iso.datetime(),
});
export type ProjectBrief = z.infer<typeof ProjectBriefSchema>;

/**
 * Request body contract for POST /api/brief.
 */
export const BriefGenerateRequestSchema = z.object({
  request: AnalyzeRequestSchema.shape.request,
  analysis: AnalyzeResponseSchema,
  resolutions: z.array(QuestionResolutionRecordSchema).max(12).optional(),
  questions: z.array(ClarificationQuestionSchema).max(12).optional(),
}).superRefine((input, context) => {
  const resolutions = input.resolutions ?? [];
  const questions = input.questions;
  if (resolutions.length > 0 && !questions) {
    context.addIssue({ code: "custom", message: "Question context is required when submitting answer resolutions.", path: ["questions"] });
    return;
  }
  if (!questions) return;
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  if (questionsById.size !== questions.length) {
    context.addIssue({ code: "custom", message: "Question IDs must be unique.", path: ["questions"] });
  }
  const seenResolutionIds = new Set<string>();
  for (const [index, resolution] of resolutions.entries()) {
    const question = questionsById.get(resolution.questionId);
    if (seenResolutionIds.has(resolution.questionId) || !question ||
      question.question !== resolution.questionText ||
      question.relatedRequirementId !== resolution.relatedRequirementId) {
      context.addIssue({ code: "custom", message: "Each resolution must match exactly one supplied question.", path: ["resolutions", index] });
    }
    seenResolutionIds.add(resolution.questionId);
  }
});
export type BriefGenerateRequest = z.infer<typeof BriefGenerateRequestSchema>;

/**
 * Validated response returned by POST /api/brief.
 */
export const BriefGenerateResponseSchema = z.object({
  brief: ProjectBriefSchema,
  meta: z.object({
    model: z.string().min(1),
    generatedAt: z.iso.datetime(),
  }),
});
export type BriefGenerateResponse = z.infer<typeof BriefGenerateResponseSchema>;

/**
 * Request body contract for POST /api/brief/pdf.
 */
export const BriefPdfExportRequestSchema = z.object({
  brief: ProjectBriefSchema,
});
export type BriefPdfExportRequest = z.infer<typeof BriefPdfExportRequestSchema>;

/**
 * Request body contract for POST /api/brief/docx.
 */
export const BriefDocxExportRequestSchema = z.object({
  brief: ProjectBriefSchema,
});
export type BriefDocxExportRequest = z.infer<
  typeof BriefDocxExportRequestSchema
>;

function buildBriefExportFilename(
  projectTitle: string,
  extension: "pdf" | "docx",
): string {
  const slug = projectTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");

  if (!slug) {
    return `briefready-project-brief.${extension}`;
  }

  return slug.endsWith("brief")
    ? `${slug}.${extension}`
    : `${slug}-project-brief.${extension}`;
}

/**
 * Builds a safe, filesystem-friendly PDF filename from a project title.
 */
export function buildBriefPdfFilename(projectTitle: string): string {
  return buildBriefExportFilename(projectTitle, "pdf");
}

/**
 * Builds a safe, filesystem-friendly DOCX filename from a project title.
 */
export function buildBriefDocxFilename(projectTitle: string): string {
  return buildBriefExportFilename(projectTitle, "docx");
}
