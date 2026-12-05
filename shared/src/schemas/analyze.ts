import { z } from "zod";

export const RequirementPrioritySchema = z.enum(["high", "medium", "low"]);
export type RequirementPriority = z.infer<typeof RequirementPrioritySchema>;

export const RequirementCategorySchema = z.enum([
  "confirmed",
  "unclear",
  "missing",
]);
export type RequirementCategory = z.infer<typeof RequirementCategorySchema>;

export const VerificationIssueSchema = z.enum([
  "missing_evidence",
  "quote_not_found",
]);
export type VerificationIssue = z.infer<typeof VerificationIssueSchema>;

/**
 * Base requirement fields shared across classification categories.
 */
export const RequirementItemSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  priority: RequirementPrioritySchema,
  evidence: z.string().nullable(),
});
export type RequirementItem = z.infer<typeof RequirementItemSchema>;

/**
 * Confirmed requirement verified against an exact substring of the original request.
 */
export const ConfirmedRequirementSchema = RequirementItemSchema.extend({
  evidence: z.string().min(1),
  verified: z.literal(true),
});
export type ConfirmedRequirement = z.infer<typeof ConfirmedRequirementSchema>;

/**
 * Unclear requirement verified against an exact ambiguous quote from the original request.
 */
export const UnclearRequirementSchema = RequirementItemSchema.extend({
  evidence: z.string().min(1),
  verified: z.literal(true),
});
export type UnclearRequirement = z.infer<typeof UnclearRequirementSchema>;

/**
 * Missing requirement absent from the original request; evidence must be null.
 */
export const MissingRequirementSchema = RequirementItemSchema.extend({
  evidence: z.null(),
});
export type MissingRequirement = z.infer<typeof MissingRequirementSchema>;

/**
 * Requirement flagged because its evidence quote was missing or not an exact match.
 */
export const UnverifiedRequirementSchema = RequirementItemSchema.extend({
  originalClassification: z.enum(["confirmed", "unclear"]),
  verified: z.literal(false),
  verificationIssue: VerificationIssueSchema,
});
export type UnverifiedRequirement = z.infer<typeof UnverifiedRequirementSchema>;

/**
 * Summary of deterministic backend evidence verification.
 */
export const AnalysisVerificationSummarySchema = z.object({
  verifiedCount: z.number().int().nonnegative(),
  unverifiedCount: z.number().int().nonnegative(),
  requiresHumanReview: z.boolean(),
});
export type AnalysisVerificationSummary = z.infer<
  typeof AnalysisVerificationSummarySchema
>;

/**
 * Deterministic clause-level coverage diagnostic comparing extracted evidence
 * against distinct clauses in the original request.
 */
export const AnalysisCoverageSummarySchema = z.object({
  totalClauses: z.number().int().nonnegative(),
  coveredClauses: z.number().int().nonnegative(),
  uncoveredClauses: z.array(z.string()).max(100),
  completeCoverage: z.boolean(),
});
export type AnalysisCoverageSummary = z.infer<
  typeof AnalysisCoverageSummarySchema
>;

/**
 * Request body contract for POST /api/analyze.
 */
export const AnalyzeRequestSchema = z.object({
  request: z
    .string()
    .trim()
    .min(1, "Client request is required.")
    .max(10000, "Client request must be 10,000 characters or fewer."),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/**
 * Complete verified analysis response returned by POST /api/analyze.
 */
export const AnalyzeResponseSchema = z.object({
  confirmed: z.array(ConfirmedRequirementSchema).max(100),
  unclear: z.array(UnclearRequirementSchema).max(100),
  missing: z.array(MissingRequirementSchema).max(100),
  needsReview: z.array(UnverifiedRequirementSchema).max(100),
  verification: AnalysisVerificationSummarySchema,
  coverage: AnalysisCoverageSummarySchema.optional(),
  meta: z.object({
    model: z.string().min(1),
    analyzedAt: z.iso.datetime(),
  }),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
