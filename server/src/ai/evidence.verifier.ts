import {
  AnalyzeResponseSchema,
  type AnalyzeResponse,
  type ConfirmedRequirement,
  type MissingRequirement,
  type RequirementItem,
  type UnclearRequirement,
  type UnverifiedRequirement,
} from "@briefready/shared";
import type { AiRawAnalysisOutput } from "./ai.schema.js";

function verifyQuotedItems<T extends ConfirmedRequirement | UnclearRequirement>(
  items: RequirementItem[],
  classification: "confirmed" | "unclear",
  originalRequest: string,
): { verified: T[]; unverified: UnverifiedRequirement[] } {
  const verified: T[] = [];
  const unverified: UnverifiedRequirement[] = [];

  for (const item of items) {
    const evidence = item.evidence;

    if (evidence === null || evidence.trim().length === 0) {
      unverified.push({
        ...item,
        evidence,
        originalClassification: classification,
        verified: false,
        verificationIssue: "missing_evidence",
      });
      continue;
    }

    if (!originalRequest.includes(evidence)) {
      unverified.push({
        ...item,
        evidence,
        originalClassification: classification,
        verified: false,
        verificationIssue: "quote_not_found",
      });
      continue;
    }

    verified.push({
      ...item,
      evidence,
      verified: true,
    } as T);
  }

  return { verified, unverified };
}

/**
 * Deterministically verifies every confirmed and unclear evidence quote against
 * the original request using exact substring matching, ensures missing items have
 * null evidence, and flags unsupported items for human review without fabricating quotes.
 */
export function verifyAnalysisRequirements(
  rawAnalysis: AiRawAnalysisOutput,
  originalRequest: string,
  model: string,
): AnalyzeResponse {
  const confirmedCheck = verifyQuotedItems<ConfirmedRequirement>(
    rawAnalysis.confirmed,
    "confirmed",
    originalRequest,
  );

  const unclearCheck = verifyQuotedItems<UnclearRequirement>(
    rawAnalysis.unclear,
    "unclear",
    originalRequest,
  );

  const missing: MissingRequirement[] = rawAnalysis.missing.map((item) => ({
    ...item,
    evidence: null,
  }));

  const needsReview: UnverifiedRequirement[] = [
    ...confirmedCheck.unverified,
    ...unclearCheck.unverified,
  ];

  const verifiedCount =
    confirmedCheck.verified.length + unclearCheck.verified.length;
  const unverifiedCount = needsReview.length;

  return AnalyzeResponseSchema.parse({
    confirmed: confirmedCheck.verified,
    unclear: unclearCheck.verified,
    missing,
    needsReview,
    verification: {
      verifiedCount,
      unverifiedCount,
      requiresHumanReview: unverifiedCount > 0,
    },
    meta: {
      model,
      analyzedAt: new Date().toISOString(),
    },
  });
}
