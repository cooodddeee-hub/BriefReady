import { z } from "zod";
import {
  AiTestRequestSchema,
  AiTestResponseSchema,
  AnalyzeRequestSchema,
  MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE,
  MAX_MULTI_SOURCE_RELATIONSHIPS,
  BriefDocxExportRequestSchema,
  BriefGenerateRequestSchema,
  BriefItemStatusSchema,
  BriefPdfExportRequestSchema,
  ClarificationCategorySchema,
  QuestionsRequestSchema,
  QuestionResolutionAiResultSchema,
  QuestionResolutionRequestSchema,
  MultiSourceAnalyzeRequestSchema,
  RequirementItemSchema,
  RequirementPrioritySchema,
  type AiTestResponse,
  type BriefItemStatus,
  type ClarificationCategory,
  type QuestionResolutionAiResult,
} from "@briefready/shared";
import { MULTI_SOURCE_RELATIONSHIP_BATCH_SIZE } from "./multi-source.relationships.js";
import { AiServiceError } from "./ai.types.js";
import { MAX_SOURCE_CANDIDATE_CLAUSES } from "./coverage.checker.js";

export {
  AiTestRequestSchema,
  AiTestResponseSchema,
  AnalyzeRequestSchema,
  MultiSourceAnalyzeRequestSchema,
  BriefDocxExportRequestSchema,
  BriefGenerateRequestSchema,
  BriefPdfExportRequestSchema,
  QuestionsRequestSchema,
  QuestionResolutionRequestSchema,
};

const RAW_MULTI_SOURCE_FINDING_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" }, description: { type: "string" },
    priority: { type: "string", enum: ["high", "medium", "low"] },
    proposedClassification: { type: "string", enum: ["confirmed", "unclear"] },
    evidence: { type: "string" },
  },
  required: ["title", "description", "priority", "proposedClassification", "evidence"],
  additionalProperties: false,
} as const;

export function buildAiMultiSourceSourceJsonSchema(clauseIds: string[]): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      clauses: {
        type: "array",
        minItems: clauseIds.length,
        maxItems: clauseIds.length,
        items: {
          type: "object",
          properties: {
            clauseId: { type: "string", enum: clauseIds },
            classification: { type: "string", enum: ["requirement", "not_requirement", "ambiguous"] },
            findings: { type: "array", maxItems: MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE, items: RAW_MULTI_SOURCE_FINDING_SCHEMA },
          },
          required: ["clauseId", "classification", "findings"],
          additionalProperties: false,
        },
      },
    },
    required: ["clauses"],
    additionalProperties: false,
  };
}

export function buildAiMultiSourceRelationshipPairJsonSchema(pairIds: string[]): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      classifications: {
        type: "array", minItems: pairIds.length, maxItems: pairIds.length,
        items: {
          type: "object",
          properties: {
            pairId: { type: "string", enum: pairIds },
            classification: { type: "string", enum: ["conflict", "consistent", "no_relationship", "needs_review"] },
            explanation: { type: "string", maxLength: 320 },
          },
          required: ["pairId", "classification", "explanation"],
          additionalProperties: false,
        },
      },
    },
    required: ["classifications"],
    additionalProperties: false,
  };
}

const RawMultiSourceFindingSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(2000),
  priority: RequirementPrioritySchema,
  proposedClassification: z.enum(["confirmed", "unclear"]),
  evidence: z.string().optional().transform((value) => value?.trim() ? value : null),
}).strict();

const RawMultiSourceClauseClassificationSchema = z.object({
  clauseId: z.string().trim().min(1).max(100),
  classification: z.enum(["requirement", "not_requirement", "ambiguous"]),
  findings: z.array(RawMultiSourceFindingSchema).max(MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE),
}).strict();

const RawMultiSourceRelationshipSchema = z.object({
  kind: z.enum(["consistent", "conflict", "needs_review"]),
  findingIds: z.array(z.string().trim().min(1).max(100)).length(2),
  explanation: z.string().trim().min(1).max(1000),
}).strict();

const RawMultiSourceRelationshipPairClassificationSchema = z.object({
  pairId: z.string().trim().min(1).max(100),
  classification: z.enum(["conflict", "consistent", "no_relationship", "needs_review"]),
  explanation: z.string().trim().max(320),
}).strict();

export const AiRawMultiSourceSourceOutputSchema = z.object({
  clauses: z.array(RawMultiSourceClauseClassificationSchema).max(MAX_SOURCE_CANDIDATE_CLAUSES),
}).strict();
export type AiRawMultiSourceSourceOutput = z.infer<typeof AiRawMultiSourceSourceOutputSchema>;

export const AiRawMultiSourceRelationshipsOutputSchema = z.object({
  relationships: z.array(RawMultiSourceRelationshipSchema).max(MAX_MULTI_SOURCE_RELATIONSHIPS),
}).strict();
export type AiRawMultiSourceRelationshipsOutput = z.infer<typeof AiRawMultiSourceRelationshipsOutputSchema>;

export const AiRawMultiSourceRelationshipPairOutputSchema = z.object({
  classifications: z.array(RawMultiSourceRelationshipPairClassificationSchema).max(MULTI_SOURCE_RELATIONSHIP_BATCH_SIZE),
}).strict();
export type AiRawMultiSourceRelationshipPairOutput = z.infer<typeof AiRawMultiSourceRelationshipPairOutputSchema>;

/**
 * JSON Schema passed to Cloudflare Workers AI JSON Mode for smoke-test responses.
 */
export const AI_TEST_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    status: {
      type: "string",
      enum: ["success"],
    },
    message: {
      type: "string",
    },
    testResult: {
      type: "string",
    },
  },
  required: ["status", "message", "testResult"],
  additionalProperties: false,
};

/**
 * JSON Schema for confirmed/unclear items (uses plain string type without
 * multi-type unions for broad Workers AI guided-decoding compatibility).
 */
const QUOTED_REQUIREMENT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    description: { type: "string" },
    priority: { type: "string", enum: ["high", "medium", "low"] },
    evidence: { type: "string" },
  },
  required: ["id", "title", "description", "priority", "evidence"],
  additionalProperties: false,
};

/**
 * JSON Schema for missing items (evidence is omitted/null and enforced as null
 * by backend verification).
 */
const MISSING_REQUIREMENT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    description: { type: "string" },
    priority: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["id", "title", "description", "priority"],
  additionalProperties: false,
};

/**
 * JSON Schema passed to Cloudflare Workers AI JSON Mode for requirement analysis.
 */
export const AI_ANALYSIS_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    confirmed: {
      type: "array",
      items: QUOTED_REQUIREMENT_JSON_SCHEMA,
    },
    unclear: {
      type: "array",
      items: QUOTED_REQUIREMENT_JSON_SCHEMA,
    },
    missing: {
      type: "array",
      items: MISSING_REQUIREMENT_JSON_SCHEMA,
    },
  },
  required: ["confirmed", "unclear", "missing"],
  additionalProperties: false,
};

const RawQuotedOrMissingItemSchema = RequirementItemSchema.extend({
  evidence: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

/**
 * Raw AI analysis payload validated before deterministic evidence verification.
 */
export const AiRawAnalysisOutputSchema = z.object({
  confirmed: z.array(RawQuotedOrMissingItemSchema).max(100),
  unclear: z.array(RawQuotedOrMissingItemSchema).max(100),
  missing: z.array(RawQuotedOrMissingItemSchema).max(100),
});

export type AiRawAnalysisOutput = z.infer<typeof AiRawAnalysisOutputSchema>;

/**
 * JSON Schema passed to Cloudflare Workers AI JSON Mode for clarification questions.
 * Uses flat scalar fields (no nested arrays inside array items) so Workers AI
 * guided decoding reliably populates all properties.
 */
export const AI_QUESTIONS_JSON_SCHEMA: Record<string, unknown> =
  buildQuestionsJsonSchema(1);

/**
 * Builds a Workers AI JSON Schema for clarification questions with a bounded `minItems`
 * matching the number of unresolved findings.
 */
export function buildQuestionsJsonSchema(
  minItems: number,
): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      questions: {
        type: "array",
        ...(minItems > 0 ? { minItems } : {}),
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            question: { type: "string" },
            relatedRequirementId: { type: "string" },
            category: {
              type: "string",
              enum: [
                "scope",
                "timeline",
                "budget",
                "functionality",
                "design",
                "technical",
                "content",
                "general",
              ],
            },
            priority: {
              type: "string",
              enum: ["high", "medium", "low"],
            },
            whyItMatters: { type: "string" },
            suggestedOptionsText: { type: "string" },
          },
          required: [
            "id",
            "question",
            "relatedRequirementId",
            "category",
            "priority",
            "whyItMatters",
            "suggestedOptionsText",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["questions"],
    additionalProperties: false,
  };
}

const VALID_CLARIFICATION_CATEGORIES = new Set<string>(
  ClarificationCategorySchema.options,
);

function parseSuggestedOptions(
  suggestedOptions: string[] | null | undefined,
  suggestedOptionsText: string | null | undefined,
): string[] | null {
  if (Array.isArray(suggestedOptions)) {
    const cleaned = suggestedOptions
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && /[a-z0-9]/i.test(item));
    return cleaned.length > 0 ? cleaned.slice(0, 6) : null;
  }

  if (typeof suggestedOptionsText === "string") {
    const trimmed = suggestedOptionsText.trim();
    const lower = trimmed.toLowerCase();
    if (
      !trimmed ||
      lower === "none" ||
      lower === "null" ||
      lower === "n/a" ||
      !/[a-z0-9]/i.test(trimmed)
    ) {
      return null;
    }

    const split = trimmed
      .split(/\s*\|\s*|\s*;\s*/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && /[a-z0-9]/i.test(part));
    return split.length > 0 ? split.slice(0, 6) : null;
  }

  return null;
}

const RawClarificationQuestionSchema = z
  .object({
    id: z.string().trim().min(1),
    question: z.string().trim().min(1),
    relatedRequirementId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((value) => {
        if (!value || value.length === 0) {
          return null;
        }
        const lower = value.toLowerCase();
        if (lower === "none" || lower === "null" || lower === "n/a") {
          return null;
        }
        return value;
      }),
    category: z
      .string()
      .trim()
      .toLowerCase()
      .transform((value): ClarificationCategory =>
        VALID_CLARIFICATION_CATEGORIES.has(value)
          ? (value as ClarificationCategory)
          : "general",
      ),
    priority: z.string().trim().toLowerCase().pipe(RequirementPrioritySchema),
    whyItMatters: z.string().trim().min(1),
    suggestedOptions: z
      .array(z.string())
      .nullable()
      .optional(),
    suggestedOptionsText: z.string().nullable().optional(),
  })
  .transform((item) => ({
    id: item.id,
    question: item.question,
    relatedRequirementId: item.relatedRequirementId,
    category: item.category,
    priority: item.priority,
    whyItMatters: item.whyItMatters,
    suggestedOptions: parseSuggestedOptions(
      item.suggestedOptions,
      item.suggestedOptionsText,
    ),
  }));

export const AiRawQuestionsOutputSchema = z.object({
  questions: z.array(RawClarificationQuestionSchema).max(20),
});

export type AiRawQuestionsOutput = z.infer<typeof AiRawQuestionsOutputSchema>;

const RawQuestionResolutionOutputSchema = z
  .object({
    questionId: z.string().trim().min(1),
    relatedRequirementId: z.string().trim().min(1),
    answer: z.string(),
    resolutionStatus: QuestionResolutionAiResultSchema.shape.resolutionStatus,
    disposition: QuestionResolutionAiResultSchema.shape.disposition,
    interpretation: z.string().trim().min(1),
    followUpQuestion: z.string().trim(),
  }).strict()
  .transform((result) => ({
    ...result,
    relatedRequirementId:
      result.relatedRequirementId.toLowerCase() === "none"
        ? null
        : result.relatedRequirementId,
    followUpQuestion:
      result.followUpQuestion.toLowerCase() === "none"
        ? null
        : result.followUpQuestion,
  }));

export type AiRawQuestionResolutionOutput = QuestionResolutionAiResult;

export function buildQuestionResolutionJsonSchema(
  questionId: string,
  relatedRequirementId: string | null,
): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      questionId: { type: "string", enum: [questionId] },
      relatedRequirementId: {
        type: "string",
        enum: [relatedRequirementId ?? "none"],
      },
      answer: { type: "string" },
      resolutionStatus: {
        type: "string",
        enum: ["partially_resolved", "resolved", "unresolved"],
      },
      disposition: {
        type: "string",
        enum: ["include", "defer", "exclude", "undecided"],
      },
      interpretation: { type: "string" },
      followUpQuestion: { type: "string" },
    },
    required: [
      "questionId",
      "relatedRequirementId",
      "answer",
      "resolutionStatus",
      "disposition",
      "interpretation",
      "followUpQuestion",
    ],
    additionalProperties: false,
  };
}

const BRIEF_SECTION_ITEM_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    id: { type: "string" },
    text: { type: "string" },
    status: { type: "string", enum: ["confirmed", "proposed", "to_be_confirmed"] },
    relatedRequirementId: { type: "string" },
    evidence: { type: "string" },
  },
  required: ["id", "text", "status", "relatedRequirementId", "evidence"],
  additionalProperties: false,
};

const BRIEF_MILESTONE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    targetTiming: { type: "string" },
    status: { type: "string", enum: ["confirmed", "proposed", "to_be_confirmed"] },
    relatedRequirementId: { type: "string" },
    evidence: { type: "string" },
  },
  required: [
    "id",
    "title",
    "targetTiming",
    "status",
    "relatedRequirementId",
    "evidence",
  ],
  additionalProperties: false,
};

const BRIEF_UNRESOLVED_DECISION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    id: { type: "string" },
    topic: { type: "string" },
    detail: { type: "string" },
    relatedRequirementId: { type: "string" },
    evidence: { type: "string" },
  },
  required: ["id", "topic", "detail", "relatedRequirementId", "evidence"],
  additionalProperties: false,
};

/**
 * JSON Schema passed to Cloudflare Workers AI JSON Mode for editable Project Briefs.
 */
export const AI_BRIEF_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    projectTitle: { type: "string" },
    projectOverview: { type: "string" },
    clientGoals: { type: "array", items: BRIEF_SECTION_ITEM_JSON_SCHEMA },
    confirmedRequirements: {
      type: "array",
      items: BRIEF_SECTION_ITEM_JSON_SCHEMA,
    },
    proposedDeliverables: {
      type: "array",
      items: BRIEF_SECTION_ITEM_JSON_SCHEMA,
    },
    scopeIncluded: { type: "array", items: BRIEF_SECTION_ITEM_JSON_SCHEMA },
    scopeExcluded: { type: "array", items: BRIEF_SECTION_ITEM_JSON_SCHEMA },
    timelineAndMilestones: {
      type: "array",
      items: BRIEF_MILESTONE_JSON_SCHEMA,
    },
    budget: {
      type: "object",
      properties: {
        mentionedInRequest: { type: "boolean" },
        summary: { type: "string" },
        status: {
          type: "string",
          enum: ["confirmed", "proposed", "to_be_confirmed"],
        },
        evidence: { type: "string" },
      },
      required: ["mentionedInRequest", "summary", "status", "evidence"],
      additionalProperties: false,
    },
    technicalRequirements: {
      type: "array",
      items: BRIEF_SECTION_ITEM_JSON_SCHEMA,
    },
    unresolvedDecisions: {
      type: "array",
      items: BRIEF_UNRESOLVED_DECISION_JSON_SCHEMA,
    },
    acceptanceCriteria: {
      type: "array",
      items: BRIEF_SECTION_ITEM_JSON_SCHEMA,
    },
  },
  required: [
    "projectTitle",
    "projectOverview",
    "clientGoals",
    "confirmedRequirements",
    "proposedDeliverables",
    "scopeIncluded",
    "scopeExcluded",
    "timelineAndMilestones",
    "budget",
    "technicalRequirements",
    "unresolvedDecisions",
    "acceptanceCriteria",
  ],
  additionalProperties: false,
};

function normalizeOptionalReference(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (
    trimmed.length === 0 ||
    lower === "none" ||
    lower === "null" ||
    lower === "n/a"
  ) {
    return null;
  }
  return trimmed;
}

const VALID_BRIEF_STATUSES = new Set<string>(BriefItemStatusSchema.options);

function normalizeBriefStatus(value: string): BriefItemStatus {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (VALID_BRIEF_STATUSES.has(normalized)) {
    return normalized as BriefItemStatus;
  }
  return "to_be_confirmed";
}

const RawBriefSectionItemSchema = z.object({
  id: z.string().trim().min(1),
  text: z.string().trim().min(1),
  status: z.string().transform(normalizeBriefStatus),
  relatedRequirementId: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
  evidence: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
});

const RawBriefMilestoneSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  targetTiming: z.string().trim().min(1),
  status: z.string().transform(normalizeBriefStatus),
  relatedRequirementId: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
  evidence: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
});

const RawBriefUnresolvedDecisionSchema = z.object({
  id: z.string().trim().min(1),
  topic: z.string().trim().min(1),
  detail: z.string().trim().min(1),
  relatedRequirementId: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
  evidence: z
    .string()
    .nullable()
    .optional()
    .transform(normalizeOptionalReference),
});

export const AiRawBriefOutputSchema = z.object({
  projectTitle: z.string().trim().min(1),
  projectOverview: z.string().trim().min(1),
  clientGoals: z.array(RawBriefSectionItemSchema).max(20),
  confirmedRequirements: z.array(RawBriefSectionItemSchema).max(50),
  proposedDeliverables: z.array(RawBriefSectionItemSchema).max(50),
  scopeIncluded: z.array(RawBriefSectionItemSchema).max(50),
  scopeExcluded: z.array(RawBriefSectionItemSchema).max(50),
  timelineAndMilestones: z.array(RawBriefMilestoneSchema).max(20),
  budget: z.object({
    mentionedInRequest: z.boolean(),
    summary: z.string().trim().min(1),
    status: z.string().transform(normalizeBriefStatus),
    evidence: z
      .string()
      .nullable()
      .optional()
      .transform(normalizeOptionalReference),
  }),
  technicalRequirements: z.array(RawBriefSectionItemSchema).max(30),
  unresolvedDecisions: z.array(RawBriefUnresolvedDecisionSchema).max(50),
  acceptanceCriteria: z.array(RawBriefSectionItemSchema).max(30),
});

export type AiRawBriefOutput = z.infer<typeof AiRawBriefOutputSchema>;

/**
 * Envelope returned by Cloudflare Workers AI REST API `/ai/run/{model}`.
 */
export const CloudflareApiEnvelopeSchema = z.object({
  success: z.boolean(),
  errors: z
    .array(
      z.object({
        code: z.number().optional(),
        message: z.string(),
      }),
    )
    .optional(),
  result: z
    .object({
      response: z.unknown().optional(),
      choices: z
        .array(
          z.object({
            finish_reason: z.string().optional(),
            message: z
              .object({
                content: z.unknown().optional(),
              })
              .passthrough()
              .optional(),
          }).passthrough(),
        )
        .optional(),
    })
    .passthrough()
    .optional(),
});

/** Metadata safe to emit for an empty source extraction. Never contains model output values. */
export interface CloudflareResponseDiagnostics {
  providerSuccess: boolean;
  errorsEmpty: boolean;
  responsePath: "result.response" | "choices[0].message.content" | "direct_result" | "missing";
  responseType: "string" | "object" | "array" | "number" | "boolean" | "null" | "undefined";
  responseCharacterLength?: number;
  responseObjectKeys?: string[];
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  completionMetadata?: "stop" | "length" | "tool_calls" | "content_filter" | "function_call" | "error" | "other";
}

/** Extracts allowlisted envelope metadata without retaining or returning provider content. */
export function getCloudflareResponseDiagnostics(
  envelopePayload: unknown,
): CloudflareResponseDiagnostics {
  const envelope = CloudflareApiEnvelopeSchema.safeParse(envelopePayload);
  if (!envelope.success) {
    return {
      providerSuccess: false,
      errorsEmpty: false,
      responsePath: "missing",
      responseType: "undefined",
    };
  }

  const result = envelope.data.result;
  let value: unknown = result?.response;
  let responsePath: CloudflareResponseDiagnostics["responsePath"] = "result.response";
  if (value === undefined || value === null) {
    value = result?.choices?.[0]?.message?.content;
    responsePath = "choices[0].message.content";
  }
  if ((value === undefined || value === null) && result && isDirectStructuredResult(result)) {
    value = result;
    responsePath = "direct_result";
  }

  let responseType: CloudflareResponseDiagnostics["responseType"];
  if (value === null) responseType = "null";
  else if (Array.isArray(value)) responseType = "array";
  else if (typeof value === "object") responseType = "object";
  else if (typeof value === "string") responseType = "string";
  else if (typeof value === "number") responseType = "number";
  else if (typeof value === "boolean") responseType = "boolean";
  else responseType = "undefined";

  const usageValue = result?.usage;
  const usageRecord = usageValue && typeof usageValue === "object" && !Array.isArray(usageValue)
    ? usageValue as Record<string, unknown>
    : undefined;
  const usage: NonNullable<CloudflareResponseDiagnostics["usage"]> = {};
  for (const [providerKey, safeKey] of [
    ["prompt_tokens", "promptTokens"],
    ["completion_tokens", "completionTokens"],
    ["total_tokens", "totalTokens"],
  ] as const) {
    const count = usageRecord?.[providerKey];
    if (typeof count === "number" && Number.isFinite(count) && count >= 0) {
      usage[safeKey] = count;
    }
  }

  const finishReason = result?.choices?.[0]?.finish_reason;
  const knownFinishReasons = new Set(["stop", "length", "tool_calls", "content_filter", "function_call", "error"]);
  const diagnostics: CloudflareResponseDiagnostics = {
    providerSuccess: envelope.data.success,
    errorsEmpty: (envelope.data.errors?.length ?? 0) === 0,
    responsePath,
    responseType,
    ...(typeof value === "string" ? { responseCharacterLength: value.length } : {}),
    ...(value !== null && typeof value === "object" && !Array.isArray(value)
      // This diagnostic is only used for source extraction, whose output contract
      // has one top-level property. Do not log arbitrary model-controlled keys.
      ? { responseObjectKeys: Object.keys(value).filter((key) => key === "clauses") }
      : {}),
    ...(Object.keys(usage).length > 0 ? { usage } : {}),
    ...(typeof finishReason === "string"
      ? { completionMetadata: knownFinishReasons.has(finishReason) ? finishReason as NonNullable<CloudflareResponseDiagnostics["completionMetadata"]> : "other" }
      : {}),
  };
  return diagnostics;
}

function unwrapMarkdownJsonFence(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = /^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```\s*$/i.exec(
    trimmed,
  );
  return fenceMatch?.[1] !== undefined ? fenceMatch[1].trim() : trimmed;
}

function isDirectStructuredResult(result: Record<string, unknown>): boolean {
  return (
    ("confirmed" in result && "unclear" in result && "missing" in result) ||
    ("status" in result && "testResult" in result)
  );
}

/**
 * Extracts and parses the JSON model output from a Cloudflare REST envelope.
 * Supports direct objects, JSON strings, Markdown-fenced JSON, and OpenAI-style choices.
 */
export function extractCloudflareModelOutput(envelopePayload: unknown): unknown {
  const envelope = CloudflareApiEnvelopeSchema.safeParse(envelopePayload);

  if (!envelope.success) {
    console.error("[ai] stage=envelope_parse reason=invalid_envelope");
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "Cloudflare Workers AI returned an unexpected response envelope.",
    });
  }

  if (!envelope.data.success || (envelope.data.errors?.length ?? 0) > 0 || !envelope.data.result) {
    console.error(
      `[ai] stage=envelope_parse reason=provider_unsuccessful providerSuccess=${envelope.data.success} errorCount=${envelope.data.errors?.length ?? 0}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "Cloudflare Workers AI returned an unexpected response envelope.",
    });
  }

  const resultObj = envelope.data.result;
  let rawModelOutput: unknown = resultObj.response;

  if (rawModelOutput === undefined || rawModelOutput === null) {
    rawModelOutput = resultObj.choices?.[0]?.message?.content;
  }

  if (
    (rawModelOutput === undefined || rawModelOutput === null) &&
    isDirectStructuredResult(resultObj)
  ) {
    rawModelOutput = resultObj;
  }

  if (rawModelOutput === undefined || rawModelOutput === null) {
    console.error("[ai] stage=model_output_extract reason=missing_output");
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "Cloudflare Workers AI response did not include model output.",
    });
  }

  if (typeof rawModelOutput === "object") {
    return rawModelOutput;
  }

  if (typeof rawModelOutput === "string") {
    const cleaned = unwrapMarkdownJsonFence(rawModelOutput);
    if (cleaned.length === 0) {
      console.error("[ai] stage=model_json_parse reason=empty_string");
      throw new AiServiceError({
        code: "AI_INVALID_RESPONSE",
        statusCode: 502,
        message: "AI model output was not valid JSON.",
      });
    }

    try {
      return JSON.parse(cleaned);
    } catch {
      const likelyTruncated = !cleaned.endsWith("}");
      console.error(
        `[ai] stage=model_json_parse length=${rawModelOutput.length} likelyTruncated=${likelyTruncated}`,
      );
      throw new AiServiceError({
        code: "AI_INVALID_RESPONSE",
        statusCode: 502,
        message: "AI model output was not valid JSON.",
      });
    }
  }

  console.error(
    `[ai] stage=model_output_extract reason=unsupported_type type=${typeof rawModelOutput}`,
  );
  throw new AiServiceError({
    code: "AI_INVALID_RESPONSE",
    statusCode: 502,
    message: "Cloudflare Workers AI returned an unsupported model output type.",
  });
}

/**
 * Parses and Zod-validates the smoke-test output from Cloudflare's envelope.
 */
export function parseAiTestResponse(envelopePayload: unknown): AiTestResponse {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiTestResponseSchema.safeParse(parsedOutput);

  if (!validated.success) {
    const issuePaths = validated.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(",");
    console.error(
      `[ai] stage=schema_validation target=smoke_test issues=${issuePaths}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed structured schema validation.",
    });
  }

  return validated.data;
}

/**
 * Parses and Zod-validates raw requirement classification arrays from Cloudflare's envelope.
 */
export function parseRawAnalysisOutput(
  envelopePayload: unknown,
): AiRawAnalysisOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawAnalysisOutputSchema.safeParse(parsedOutput);

  if (!validated.success) {
    const issuePaths = validated.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(",");
    console.error(
      `[ai] stage=schema_validation target=analysis issues=${issuePaths}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message:
        "AI model output failed requirement classification schema validation.",
    });
  }

  return validated.data;
}

/** Parses model output before source references and evidence are deterministically guarded. */
export function parseRawMultiSourceSourceOutput(envelopePayload: unknown): AiRawMultiSourceSourceOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawMultiSourceSourceOutputSchema.safeParse(parsedOutput);
  if (!validated.success) {
    const issuePaths = validated.error.issues.map((issue) => issue.path.join(".") || "root").join(",");
    console.error(`[ai] stage=schema_validation target=multi_source_source issues=${issuePaths}`);
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed source extraction validation.",
    });
  }
  return validated.data;
}

export function parseRawMultiSourceRelationshipsOutput(envelopePayload: unknown): AiRawMultiSourceRelationshipsOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawMultiSourceRelationshipsOutputSchema.safeParse(parsedOutput);
  if (!validated.success) {
    const issuePaths = validated.error.issues.map((issue) => issue.path.join(".") || "root").join(",");
    console.error(`[ai] stage=schema_validation target=multi_source_relationships issues=${issuePaths}`);
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed relationship validation.",
    });
  }
  return validated.data;
}

export function parseRawMultiSourceRelationshipPairOutput(envelopePayload: unknown): AiRawMultiSourceRelationshipPairOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawMultiSourceRelationshipPairOutputSchema.safeParse(parsedOutput);
  if (!validated.success) {
    const issuePaths = validated.error.issues.map((issue) => issue.path.join(".") || "root").join(",");
    console.error(`[ai] stage=schema_validation target=multi_source_relationship_pairs issues=${issuePaths}`);
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed relationship pair validation.",
    });
  }
  return validated.data;
}

/**
 * Parses and Zod-validates raw clarification questions from Cloudflare's envelope.
 */
export function parseRawQuestionsOutput(
  envelopePayload: unknown,
): AiRawQuestionsOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawQuestionsOutputSchema.safeParse(parsedOutput);

  if (!validated.success) {
    const issuePaths = validated.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(",");
    console.error(
      `[ai] stage=schema_validation target=questions issues=${issuePaths}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message:
        "AI model output failed clarification questions schema validation.",
    });
  }

  return validated.data;
}

export function parseRawQuestionResolutionOutput(
  envelopePayload: unknown,
): AiRawQuestionResolutionOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validatedRaw = RawQuestionResolutionOutputSchema.safeParse(parsedOutput);
  const validated = validatedRaw.success
    ? QuestionResolutionAiResultSchema.safeParse(validatedRaw.data)
    : validatedRaw;

  if (!validated.success) {
    const issuePaths = validated.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(",");
    console.error(
      `[ai] stage=schema_validation target=question_resolution issues=${issuePaths}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed question answer resolution validation.",
    });
  }

  return validated.data;
}

/**
 * Parses and Zod-validates raw Project Brief output from Cloudflare's envelope.
 */
export function parseRawBriefOutput(
  envelopePayload: unknown,
): AiRawBriefOutput {
  const parsedOutput = extractCloudflareModelOutput(envelopePayload);
  const validated = AiRawBriefOutputSchema.safeParse(parsedOutput);

  if (!validated.success) {
    const issuePaths = validated.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(",");
    console.error(
      `[ai] stage=schema_validation target=brief issues=${issuePaths}`,
    );
    throw new AiServiceError({
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
      message: "AI model output failed project brief schema validation.",
    });
  }

  return validated.data;
}
