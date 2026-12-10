import {
  BriefGenerateResponseSchema,
  type AnalyzeResponse,
  type ClarificationQuestion,
  type BriefBudget,
  type BriefGenerateResponse,
  type BriefItemStatus,
  type BriefMilestone,
  type BriefSectionItem,
  type BriefUnresolvedDecision,
  type ConfirmedRequirement,
  type UnclearRequirement,
  type QuestionResolutionRecord,
} from "@briefready/shared";
import type { AiRawBriefOutput } from "./ai.schema.js";
import { AiServiceError } from "./ai.types.js";

const FUTURE_FEATURE_PATTERN =
  /\b(eventually|later|future[\s-]?phase|phase\s*2|next\s*phase|post[\s-]?launch)\b/i;

const BUDGET_MENTION_PATTERN =
  /(\$|€|£|₹|\busd\b|\binr\b|\beur\b|\bbudget\b|\bcost\b|\bprice\b|\bpricing\b|\bfunding\b)/i;

const VAGUE_TIMING_PATTERN =
  /\b(asap|as soon as possible|soon|quickly|eventually|later|tbd|to be confirmed)\b/i;

const LEADING_TITLE_PUNCTUATION_PATTERN = /^[\s:.,;!?•·\-–—*_\\/|#>`~]+/;
const EXACT_TBC_TIMING_PATTERN =
  /^(to[\s_-]+be[\s_-]+confirmed)(\s*\(\s*to[\s_-]+be[\s_-]+confirmed\s*\))?$/i;

/**
 * Normalizes raw snake_case or duplicated milestone timing strings such as
 * `"to_be_confirmed"` into a clean `"To Be Confirmed"` label while preserving
 * legitimate natural-language milestone timings.
 */
export function normalizeMilestoneTargetTiming(rawTiming: string): string {
  const trimmed = rawTiming.trim();
  if (!trimmed || EXACT_TBC_TIMING_PATTERN.test(trimmed)) {
    return "To Be Confirmed";
  }

  return trimmed.replace(/\bto_be_confirmed\b/gi, "To Be Confirmed");
}

/**
 * Strips stray leading punctuation (such as `:`, `-`, `.`, bullets, or separators)
 * from generated project titles while preserving meaningful internal punctuation.
 */
export function normalizeProjectTitle(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(LEADING_TITLE_PUNCTUATION_PATTERN, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return cleaned.length > 0 ? cleaned : "Untitled Project Brief";
}

interface AnalysisLookup {
  confirmedById: Map<string, ConfirmedRequirement>;
  unclearById: Map<string, UnclearRequirement>;
  unresolvedIds: Set<string>;
  futureUnclearIds: Set<string>;
  unclearEvidenceList: string[];
}

function buildAnalysisLookup(analysis: AnalyzeResponse): AnalysisLookup {
  const confirmedById = new Map(analysis.confirmed.map((c) => [c.id, c]));
  const unclearById = new Map(analysis.unclear.map((u) => [u.id, u]));
  const unresolvedIds = new Set([
    ...analysis.unclear.map((u) => u.id),
    ...analysis.missing.map((m) => m.id),
    ...analysis.needsReview.map((r) => r.id),
  ]);

  const futureUnclearIds = new Set<string>();
  const unclearEvidenceList: string[] = [];
  for (const item of analysis.unclear) {
    unclearEvidenceList.push(item.evidence);
    if (
      FUTURE_FEATURE_PATTERN.test(item.evidence) ||
      FUTURE_FEATURE_PATTERN.test(item.title) ||
      FUTURE_FEATURE_PATTERN.test(item.description)
    ) {
      futureUnclearIds.add(item.id);
    }
  }
  return {
    confirmedById,
    unclearById,
    unresolvedIds,
    futureUnclearIds,
    unclearEvidenceList,
  };
}

function resolveVerifiedEvidence(
  rawEvidence: string | null,
  relatedId: string | null,
  originalRequest: string,
  lookup: AnalysisLookup,
): string | null {
  if (rawEvidence && originalRequest.includes(rawEvidence)) {
    return rawEvidence;
  }

  if (relatedId) {
    const confirmed = lookup.confirmedById.get(relatedId);
    if (confirmed) {
      return confirmed.evidence;
    }
    const unclear = lookup.unclearById.get(relatedId);
    if (unclear) {
      return unclear.evidence;
    }
  }

  return null;
}

function resolveSafeStatus(options: {
  requestedStatus: BriefItemStatus;
  relatedId: string | null;
  verifiedEvidence: string | null;
  text: string;
  lookup: AnalysisLookup;
  allowProposed: boolean;
}): BriefItemStatus {
  const {
    requestedStatus,
    relatedId,
    verifiedEvidence,
    text,
    lookup,
    allowProposed,
  } = options;

  const evidenceMatchesUnclear =
    verifiedEvidence !== null &&
    !(relatedId !== null && lookup.confirmedById.has(relatedId)) &&
    lookup.unclearEvidenceList.some(
      (ue) => verifiedEvidence.includes(ue) || ue.includes(verifiedEvidence),
    );

  if (
    (relatedId && lookup.unresolvedIds.has(relatedId)) ||
    evidenceMatchesUnclear ||
    FUTURE_FEATURE_PATTERN.test(text) ||
    (verifiedEvidence !== null && FUTURE_FEATURE_PATTERN.test(verifiedEvidence))
  ) {
    return "to_be_confirmed";
  }

  if (requestedStatus === "confirmed") {
    const hasConfirmedTraceability =
      (relatedId !== null && lookup.confirmedById.has(relatedId)) ||
      verifiedEvidence !== null;

    if (hasConfirmedTraceability) {
      return "confirmed";
    }

    return allowProposed ? "proposed" : "to_be_confirmed";
  }

  if (requestedStatus === "proposed") {
    return allowProposed ? "proposed" : "to_be_confirmed";
  }

  return "to_be_confirmed";
}

function sanitizeSectionItems(
  rawItems: AiRawBriefOutput["clientGoals"],
  originalRequest: string,
  lookup: AnalysisLookup,
  allowProposed: boolean,
): BriefSectionItem[] {
  return rawItems.map((item) => {
    const relatedRequirementId =
      item.relatedRequirementId &&
      (lookup.confirmedById.has(item.relatedRequirementId) ||
        lookup.unresolvedIds.has(item.relatedRequirementId))
        ? item.relatedRequirementId
        : null;

    const evidence = resolveVerifiedEvidence(
      item.evidence,
      relatedRequirementId,
      originalRequest,
      lookup,
    );

    const status = resolveSafeStatus({
      requestedStatus: item.status,
      relatedId: relatedRequirementId,
      verifiedEvidence: evidence,
      text: item.text,
      lookup,
      allowProposed,
    });

    return {
      id: item.id,
      text: item.text,
      status,
      relatedRequirementId,
      evidence,
    };
  });
}

function isFuturePhaseItem(
  item: BriefSectionItem,
  lookup: AnalysisLookup,
): boolean {
  if (
    item.relatedRequirementId &&
    lookup.futureUnclearIds.has(item.relatedRequirementId)
  ) {
    return true;
  }
  return (
    FUTURE_FEATURE_PATTERN.test(item.text) ||
    (item.evidence !== null && FUTURE_FEATURE_PATTERN.test(item.evidence))
  );
}

/**
 * Deterministically verifies and grounds AI-generated Project Brief content
 * against the original request and verified analysis, preventing fabricated facts,
 * preserving verified evidence, and marking unresolved items "to_be_confirmed".
 */
export function normalizeAndVerifyProjectBrief(
  rawBrief: AiRawBriefOutput,
  originalRequest: string,
  analysis: AnalyzeResponse,
  model: string,
  resolutions: QuestionResolutionRecord[] = [],
  questions: ClarificationQuestion[] = [],
): BriefGenerateResponse {
  const resolutionQuestionIds = resolutions.map((item) => item.questionId);
  if (new Set(resolutionQuestionIds).size !== resolutionQuestionIds.length) {
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 400,
      message: "Answer records must have unique question IDs.",
      retryable: false,
    });
  }
  const unresolvedIds = new Set([
    ...analysis.unclear.map((item) => item.id),
    ...analysis.missing.map((item) => item.id),
    ...analysis.needsReview.map((item) => item.id),
  ]);
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  if (questionsById.size !== questions.length) {
    throw new AiServiceError({ code: "AI_INVALID_RESPONSE", statusCode: 400, message: "Question IDs must be unique.", retryable: false });
  }
  if (resolutions.length > 0 && questions.length === 0) {
    throw new AiServiceError({ code: "AI_INVALID_RESPONSE", statusCode: 400, message: "Question context is required when submitting answer resolutions.", retryable: false });
  }
  for (const question of questions) {
    if (question.relatedRequirementId !== null && !unresolvedIds.has(question.relatedRequirementId)) {
      throw new AiServiceError({ code: "AI_INVALID_RESPONSE", statusCode: 400, message: "A question references a requirement outside this analysis.", retryable: false });
    }
  }
  const seenResolutionIds = new Set<string>();
  for (const resolution of resolutions) {
    const question = questionsById.get(resolution.questionId);
    if (seenResolutionIds.has(resolution.questionId) || !question || question.question !== resolution.questionText || question.relatedRequirementId !== resolution.relatedRequirementId) {
      throw new AiServiceError({ code: "AI_INVALID_RESPONSE", statusCode: 400, message: "Each answer must match exactly one generated question.", retryable: false });
    }
    seenResolutionIds.add(resolution.questionId);
  }
  if (
    resolutions.some(
      (item) =>
        item.relatedRequirementId !== null &&
        !unresolvedIds.has(item.relatedRequirementId),
    )
  ) {
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 400,
      message: "An answer references a requirement outside this analysis.",
      retryable: false,
    });
  }
  const questionsByRequirement = new Map<string, ClarificationQuestion[]>();
  for (const question of questions) {
    if (question.relatedRequirementId === null) continue;
    const relatedQuestions = questionsByRequirement.get(question.relatedRequirementId) ?? [];
    relatedQuestions.push(question);
    questionsByRequirement.set(question.relatedRequirementId, relatedQuestions);
  }
  const resolutionsByQuestion = new Map(resolutions.map((resolution) => [resolution.questionId, resolution]));
  const resolvedRequirementIds = new Set(
    Array.from(questionsByRequirement.entries())
      .filter(([, requirementQuestions]) => {
        const answers = requirementQuestions.map((question) => resolutionsByQuestion.get(question.id));
        if (answers.some((answer) => !answer)) return false;
        const acceptedAnswers = answers as QuestionResolutionRecord[];
        const dispositions = new Set(acceptedAnswers.map((answer) => answer.disposition));
        return acceptedAnswers.every((answer) => answer.resolutionStatus === "resolved" && answer.disposition !== "undecided") && dispositions.size === 1;
      })
      .map(([requirementId]) => requirementId),
  );
  const lookup = buildAnalysisLookup(analysis);
  const nowIso = new Date().toISOString();

  const clientGoals = sanitizeSectionItems(
    rawBrief.clientGoals,
    originalRequest,
    lookup,
    true,
  );

  // Confirmed requirements: keep only grounded confirmed items and ensure all
  // verified items from analysis.confirmed are represented.
  const sanitizedConfirmed = sanitizeSectionItems(
    rawBrief.confirmedRequirements,
    originalRequest,
    lookup,
    false,
  ).filter((item) => item.status === "confirmed");

  const representedConfirmedIds = new Set(
    sanitizedConfirmed
      .map((item) => item.relatedRequirementId)
      .filter((id): id is string => id !== null),
  );

  for (const confirmed of analysis.confirmed) {
    if (!representedConfirmedIds.has(confirmed.id)) {
      sanitizedConfirmed.push({
        id: `conf-${sanitizedConfirmed.length + 1}`,
        text: `${confirmed.title}: ${confirmed.description}`,
        status: "confirmed",
        relatedRequirementId: confirmed.id,
        evidence: confirmed.evidence,
      });
    }
  }

  // Separate future-phase items out of current deliverables / scopeIncluded.
  const futureDeferredItems: BriefSectionItem[] = [];

  const proposedDeliverables = sanitizeSectionItems(
    rawBrief.proposedDeliverables,
    originalRequest,
    lookup,
    true,
  ).filter((item) => {
    if (isFuturePhaseItem(item, lookup)) {
      futureDeferredItems.push({ ...item, status: "to_be_confirmed" });
      return false;
    }
    return true;
  });

  const scopeIncluded = sanitizeSectionItems(
    rawBrief.scopeIncluded,
    originalRequest,
    lookup,
    true,
  ).filter((item) => {
    if (isFuturePhaseItem(item, lookup)) {
      futureDeferredItems.push({ ...item, status: "to_be_confirmed" });
      return false;
    }
    return true;
  });

  const scopeExcluded = sanitizeSectionItems(
    rawBrief.scopeExcluded,
    originalRequest,
    lookup,
    false,
  ).map((item) => ({
    ...item,
    status:
      item.status === "confirmed" && item.evidence !== null
        ? ("confirmed" as const)
        : ("to_be_confirmed" as const),
  }));

  for (const deferred of futureDeferredItems) {
    const alreadyListed = scopeExcluded.some(
      (excl) =>
        (deferred.relatedRequirementId &&
          excl.relatedRequirementId === deferred.relatedRequirementId) ||
        excl.text.toLowerCase() === deferred.text.toLowerCase(),
    );
    if (!alreadyListed) {
      scopeExcluded.push({
        ...deferred,
        id: `excl-${scopeExcluded.length + 1}`,
        text: `Deferred / future-phase item (To Be Confirmed for Phase 1 exclusion): ${deferred.text}`,
        status: "to_be_confirmed" as const,
      });
    }
  }

  if (scopeExcluded.length === 0) {
    scopeExcluded.push({
      id: "excl-1",
      text: "To Be Confirmed — no explicit exclusions were stated in the original request; confirm out-of-scope features before sign-off.",
      status: "to_be_confirmed",
      relatedRequirementId: null,
      evidence: null,
    });
  }

  const timelineAndMilestones: BriefMilestone[] =
    rawBrief.timelineAndMilestones.map((milestone) => {
      const relatedRequirementId =
        milestone.relatedRequirementId &&
        (lookup.confirmedById.has(milestone.relatedRequirementId) ||
          lookup.unresolvedIds.has(milestone.relatedRequirementId))
          ? milestone.relatedRequirementId
          : null;

      const evidence = resolveVerifiedEvidence(
        milestone.evidence,
        relatedRequirementId,
        originalRequest,
        lookup,
      );

      const normalizedTiming = normalizeMilestoneTargetTiming(
        milestone.targetTiming,
      );

      const isVagueTiming =
        VAGUE_TIMING_PATTERN.test(normalizedTiming) ||
        (evidence !== null && VAGUE_TIMING_PATTERN.test(evidence));

      let status = resolveSafeStatus({
        requestedStatus: milestone.status,
        relatedId: relatedRequirementId,
        verifiedEvidence: evidence,
        text: `${milestone.title} ${normalizedTiming}`,
        lookup,
        allowProposed: true,
      });

      if (isVagueTiming && status === "confirmed") {
        status = "to_be_confirmed";
      }

      return {
        id: milestone.id,
        title: milestone.title,
        targetTiming:
          status === "to_be_confirmed" &&
          !/to be confirmed/i.test(normalizedTiming)
            ? `${normalizedTiming} (To Be Confirmed)`
            : normalizedTiming,
        status,
        relatedRequirementId,
        evidence,
      };
    });

  const budgetMentioned = BUDGET_MENTION_PATTERN.test(originalRequest);
  const budgetEvidence =
    budgetMentioned &&
    rawBrief.budget.evidence &&
    originalRequest.includes(rawBrief.budget.evidence)
      ? rawBrief.budget.evidence
      : null;

  const budget: BriefBudget = budgetMentioned
    ? {
        mentionedInRequest: true,
        summary: rawBrief.budget.summary,
        status: budgetEvidence ? "confirmed" : "to_be_confirmed",
        evidence: budgetEvidence,
      }
    : {
        mentionedInRequest: false,
        summary:
          "To Be Confirmed — no budget or pricing constraints were mentioned in the original request.",
        status: "to_be_confirmed",
        evidence: null,
      };

  const technicalRequirements = sanitizeSectionItems(
    rawBrief.technicalRequirements,
    originalRequest,
    lookup,
    true,
  );

  const acceptanceCriteria = sanitizeSectionItems(
    rawBrief.acceptanceCriteria,
    originalRequest,
    lookup,
    true,
  );

  const unresolvedDecisions: BriefUnresolvedDecision[] =
    rawBrief.unresolvedDecisions.map((decision) => {
      const relatedRequirementId =
        decision.relatedRequirementId &&
        (lookup.confirmedById.has(decision.relatedRequirementId) ||
          lookup.unresolvedIds.has(decision.relatedRequirementId))
          ? decision.relatedRequirementId
          : null;

      const evidence = resolveVerifiedEvidence(
        decision.evidence,
        relatedRequirementId,
        originalRequest,
        lookup,
      );

      return {
        id: decision.id,
        topic: decision.topic,
        detail: decision.detail,
        status: "to_be_confirmed" as const,
        relatedRequirementId,
        evidence,
      };
    }).filter((decision) => !decision.relatedRequirementId || !resolvedRequirementIds.has(decision.relatedRequirementId));

  // Ensure every unclear, missing, and needsReview item is surfaced in unresolvedDecisions.
  const coveredUnresolvedIds = new Set(
    unresolvedDecisions
      .map((d) => d.relatedRequirementId)
      .filter((id): id is string => id !== null),
  );

  for (const item of [
    ...analysis.unclear,
    ...analysis.missing,
    ...analysis.needsReview,
  ]) {
    if (resolvedRequirementIds.has(item.id)) continue;
    if (!coveredUnresolvedIds.has(item.id)) {
      unresolvedDecisions.push({
        id: `unres-${unresolvedDecisions.length + 1}`,
        topic: item.title,
        detail: item.description,
        status: "to_be_confirmed",
        relatedRequirementId: item.id,
        evidence: item.evidence ?? null,
      });
      coveredUnresolvedIds.add(item.id);
    }
  }

  return BriefGenerateResponseSchema.parse({
    brief: {
      projectTitle: normalizeProjectTitle(rawBrief.projectTitle),
      projectOverview: rawBrief.projectOverview,
      clientGoals,
      confirmedRequirements: sanitizedConfirmed,
      proposedDeliverables,
      scopeIncluded,
      scopeExcluded,
      timelineAndMilestones,
      budget,
      technicalRequirements,
      unresolvedDecisions,
      acceptanceCriteria,
      userProvidedAnswers: resolutions,
      generatedDate: nowIso,
    },
    meta: {
      model,
      generatedAt: nowIso,
    },
  });
}
