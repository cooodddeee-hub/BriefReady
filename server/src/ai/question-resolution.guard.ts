import {
  QuestionResolutionAiResultSchema,
  QuestionResolutionRecordSchema,
  type QuestionResolutionAiResult,
  type QuestionResolutionRecord,
  type QuestionResolutionRequest,
} from "@briefready/shared";
import { AiServiceError } from "./ai.types.js";

function matchesQuestion(left: QuestionResolutionRequest["question"], right: QuestionResolutionRequest["question"]): boolean {
  return left.id === right.id && left.question === right.question &&
    left.relatedRequirementId === right.relatedRequirementId &&
    left.category === right.category && left.priority === right.priority &&
    left.whyItMatters === right.whyItMatters &&
    JSON.stringify(left.suggestedOptions) === JSON.stringify(right.suggestedOptions);
}

/** Validates that a submitted question targets a real unresolved analysis item. */
export function getQuestionResolutionRequestIssue(
  input: QuestionResolutionRequest,
): string | null {
  // This endpoint is stateless: identity checks validate the caller-supplied
  // question set and its selected member, but cannot prove that the server
  // previously generated or persisted that question.
  if (!input.questions.some((question) => matchesQuestion(question, input.question))) {
    return "Submitted question does not match the current generated question set.";
  }
  const ids = [
    ...input.analysis.confirmed.map((item) => item.id),
    ...input.analysis.unclear.map((item) => item.id),
    ...input.analysis.missing.map((item) => item.id),
    ...input.analysis.needsReview.map((item) => item.id),
  ];
  if (new Set(ids).size !== ids.length) {
    return "Analysis requirement IDs must be unique.";
  }

  for (const item of [...input.analysis.confirmed, ...input.analysis.unclear]) {
    if (!input.request.includes(item.evidence)) {
      return "Analysis evidence must match the original request.";
    }
  }

  const relatedRequirementId = input.question.relatedRequirementId;
  if (relatedRequirementId === null) {
    return null;
  }

  const confirmed = input.analysis.confirmed.some(
    (item) => item.id === relatedRequirementId,
  );
  if (confirmed) {
    return "Clarification answers cannot target an already confirmed requirement.";
  }

  const unresolved = [
    ...input.analysis.unclear,
    ...input.analysis.missing,
    ...input.analysis.needsReview,
  ].some((item) => item.id === relatedRequirementId);

  return unresolved
    ? null
    : "Question requirement reference does not match an unresolved requirement.";
}

const UNCERTAINTY_PATTERNS = [
  /\bmaybe\b/i,
  /\bnot sure\b/i,
  /\bunsure\b/i,
  /\bi (?:do not|don't) know\b/i,
  /\bperhaps\b/i,
  /\bpossibly\b/i,
  /\bprobably\b/i,
  /\bit depends\b/i,
  /\b(?:tbd|to be decided|not decided|haven't decided|have not decided)\b/i,
  /\bneed to (?:check|confirm|discuss|decide)\b/i,
  /\b(?:check|confirm|decide) (?:this|that|it) later\b/i,
];

// Deliberately narrow: downgrade clear opposing choices about the same item,
// without trying to infer every possible natural-language contradiction.
const SAME_ITEM_CONTRADICTION_PATTERNS = [
  /\b(?:include|add|keep)\s+(?:it|this|that|the same (?:feature|item))\b.{0,80}\b(?:but|however|and)\b.{0,40}\b(?:exclude|remove|leave out)\s+(?:it|this|that|the same (?:feature|item))\b/i,
  /\b(?:exclude|remove|leave out)\s+(?:it|this|that|the same (?:feature|item))\b.{0,80}\b(?:but|however|and)\b.{0,40}\b(?:include|add|keep)\s+(?:it|this|that|the same (?:feature|item))\b/i,
];

function needsHumanResolutionReview(answer: string): boolean {
  return UNCERTAINTY_PATTERNS.some((pattern) => pattern.test(answer)) ||
    SAME_ITEM_CONTRADICTION_PATTERNS.some((pattern) => pattern.test(answer));
}

/** Binds model output to the exact question, requirement, and answer submitted. */
export function guardQuestionResolution(
  rawResult: QuestionResolutionAiResult,
  input: QuestionResolutionRequest,
): QuestionResolutionRecord {
  const parsed = QuestionResolutionAiResultSchema.safeParse(rawResult);
  if (
    !parsed.success ||
    parsed.data.questionId !== input.question.id ||
    parsed.data.relatedRequirementId !== input.question.relatedRequirementId ||
    parsed.data.answer !== input.answer
  ) {
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI response did not match the submitted clarification answer.",
      retryable: false,
    });
  }

  const requiresReview = needsHumanResolutionReview(input.answer) ||
    (parsed.data.resolutionStatus === "resolved" && parsed.data.disposition === "undecided");
  return QuestionResolutionRecordSchema.parse({
    questionId: input.question.id,
    questionText: input.question.question,
    relatedRequirementId: input.question.relatedRequirementId,
    answer: input.answer,
    answerStatus: "answered",
    resolutionStatus: requiresReview ? "unresolved" : parsed.data.resolutionStatus,
    disposition: requiresReview ? "undecided" : parsed.data.disposition,
    interpretation: requiresReview
      ? "This answer contains uncertainty or conflicting scope choices and needs human clarification."
      : parsed.data.interpretation,
    followUpQuestion: requiresReview
      ? parsed.data.followUpQuestion ?? "Please clarify the intended decision before this requirement is resolved."
      : parsed.data.followUpQuestion,
    source: "user_answer",
    updatedAt: new Date().toISOString(),
  });
}
