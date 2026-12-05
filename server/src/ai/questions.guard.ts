import {
  QuestionsResponseSchema,
  type AnalyzeResponse,
  type ClarificationQuestion,
  type QuestionsResponse,
  type RequirementPriority,
} from "@briefready/shared";
import type { AiRawQuestionsOutput } from "./ai.schema.js";

const PRIORITY_RANK: Record<RequirementPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const MAX_QUESTIONS_RETURNED = 8;

function normalizeQuestionKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministically deduplicates, prioritizes, filters out questions targeting
 * already-confirmed requirements, normalizes IDs, and validates against QuestionsResponseSchema.
 */
export function normalizeAndValidateQuestions(
  rawOutput: AiRawQuestionsOutput,
  analysis: AnalyzeResponse,
  model: string,
): QuestionsResponse {
  const confirmedIds = new Set(analysis.confirmed.map((item) => item.id));
  const unresolvedIds = new Set([
    ...analysis.unclear.map((item) => item.id),
    ...analysis.missing.map((item) => item.id),
    ...analysis.needsReview.map((item) => item.id),
  ]);

  const sortedByPriority = [...rawOutput.questions].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
  );

  const seenQuestions = new Set<string>();
  const usedIds = new Set<string>();
  const filtered: ClarificationQuestion[] = [];

  for (const item of sortedByPriority) {
    // Never ask unnecessary questions linked directly to already-confirmed requirements.
    if (
      item.relatedRequirementId &&
      confirmedIds.has(item.relatedRequirementId) &&
      !unresolvedIds.has(item.relatedRequirementId)
    ) {
      continue;
    }

    const normalizedKey = normalizeQuestionKey(item.question);
    if (!normalizedKey || seenQuestions.has(normalizedKey)) {
      continue;
    }
    seenQuestions.add(normalizedKey);

    const relatedRequirementId =
      item.relatedRequirementId && unresolvedIds.has(item.relatedRequirementId)
        ? item.relatedRequirementId
        : null;

    let uniqueId = item.id;
    if (usedIds.has(uniqueId)) {
      uniqueId = `q-${filtered.length + 1}`;
      while (usedIds.has(uniqueId)) {
        uniqueId = `${uniqueId}-dup`;
      }
    }
    usedIds.add(uniqueId);

    const deduplicatedOptions = item.suggestedOptions
      ? Array.from(new Set(item.suggestedOptions))
      : null;

    filtered.push({
      id: uniqueId,
      question: item.question,
      relatedRequirementId,
      category: item.category,
      priority: item.priority,
      whyItMatters: item.whyItMatters,
      suggestedOptions:
        deduplicatedOptions && deduplicatedOptions.length > 0
          ? deduplicatedOptions
          : null,
    });

    if (filtered.length >= MAX_QUESTIONS_RETURNED) {
      break;
    }
  }

  return QuestionsResponseSchema.parse({
    questions: filtered,
    meta: {
      model,
      generatedAt: new Date().toISOString(),
      totalQuestions: filtered.length,
    },
  });
}
