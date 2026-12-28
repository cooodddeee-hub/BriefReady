import crypto from "node:crypto";
import type {
  AiTestResponse,
  AnalyzeResponse,
  BriefGenerateResponse,
  ClarificationQuestion,
  QuestionsResponse,
  QuestionResolutionRecord,
  QuestionResolutionRequest,
  QuestionResolutionResponse,
  MultiSourceAnalyzeRequest,
  MultiSourceAnalyzeResponse,
} from "@briefready/shared";
import type { AiRawMultiSourceRelationshipPairOutput, AiRawMultiSourceRelationshipsOutput } from "./ai.schema.js";
import { env } from "../config/env.js";
import {
  buildAiSmokeTestMessages,
  buildClarificationQuestionsMessages,
  buildProjectBriefMessages,
  buildQuestionAnswerResolutionMessages,
  buildRequirementAnalysisMessages,
  buildMultiSourceRelationshipPairMessages,
  buildMultiSourceSourceMessages,
} from "./ai.prompts.js";
import {
  AI_ANALYSIS_JSON_SCHEMA,
  buildAiMultiSourceSourceJsonSchema,
  buildAiMultiSourceRelationshipPairJsonSchema,
  AI_BRIEF_JSON_SCHEMA,
  AI_TEST_RESPONSE_JSON_SCHEMA,
  buildQuestionsJsonSchema,
  buildQuestionResolutionJsonSchema,
  parseAiTestResponse,
  parseRawAnalysisOutput,
  parseRawMultiSourceRelationshipPairOutput,
  parseRawMultiSourceSourceOutput,
  parseRawBriefOutput,
  parseRawQuestionsOutput,
  parseRawQuestionResolutionOutput,
  getCloudflareResponseDiagnostics,
} from "./ai.schema.js";
import type { CloudflareResponseDiagnostics } from "./ai.schema.js";
import {
  AiServiceError,
  type AiService,
  type CloudflareChatMessage,
  type CloudflareConfig,
  type CloudflareRunPayload,
  type CloudflareServiceDeps,
} from "./ai.types.js";
import { normalizeAndVerifyProjectBrief } from "./brief.guard.js";
import { checkRequirementCoverage, extractSourceCandidateClauses, MAX_SOURCE_CANDIDATE_CLAUSES } from "./coverage.checker.js";
import { verifyAnalysisRequirements } from "./evidence.verifier.js";
import { getSourceClassificationIdIssue, guardMultiSourceAnalysis } from "./multi-source.guard.js";
import { normalizeAndValidateQuestions } from "./questions.guard.js";
import { getQuestionResolutionRequestIssue, guardQuestionResolution } from "./question-resolution.guard.js";
import {
  chunkMultiSourceRelationshipPairs,
  generateMultiSourceRelationshipPairs,
  MAX_MULTI_SOURCE_RELATIONSHIP_PAIRS,
} from "./multi-source.relationships.js";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
const DEFAULT_RETRY_DELAY_MS = 250;
const DEFAULT_MAX_TOKENS = 2048;
const MIN_PRODUCTION_AI_TIMEOUT_MS = 45_000;
const MAX_TRANSIENT_RETRIES = 1;

export type AiOperationName =
  | "smoke_test"
  | "analyze_request"
  | "analyze_sources"
  | "compare_source_findings"
  | "generate_questions"
  | "resolve_question_answer"
  | "generate_brief";

const PLACEHOLDER_CREDENTIALS = new Set([
  "your_cloudflare_account_id",
  "your_cloudflare_api_token",
]);

function isMissingOrPlaceholder(value: string | undefined): boolean {
  if (!value) {
    return true;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 || PLACEHOLDER_CREDENTIALS.has(trimmed);
}

function getRelationshipPairClassificationIssue(
  expectedPairIds: readonly string[],
  output: AiRawMultiSourceRelationshipPairOutput,
): string | null {
  const expected = new Set(expectedPairIds);
  const seen = new Set<string>();
  for (const row of output.classifications) {
    if (!expected.has(row.pairId)) return "unknown_pair_id";
    if (seen.has(row.pairId)) return "duplicate_pair_id";
    seen.add(row.pairId);
    if (row.classification !== "no_relationship" && !row.explanation.trim()) return "missing_explanation";
  }
  if (seen.size !== expected.size) return "missing_pair_id";
  return null;
}

function invalidRelationshipPairOutput(): AiServiceError {
  return new AiServiceError({
    code: "AI_INVALID_RESPONSE",
    statusCode: 502,
    message: "AI model output failed relationship pair validation.",
    retryable: false,
  });
}

function isValidModelIdentifier(model: string): boolean {
  if (!model || model.length > 200) {
    return false;
  }
  if (
    model.startsWith("/") ||
    model.endsWith("/") ||
    model.includes("..") ||
    model.includes("?") ||
    model.includes("#") ||
    /\s/.test(model)
  ) {
    return false;
  }
  return true;
}

function supportsJsonSchema(model: string): boolean {
  return model.startsWith("@cf/");
}

function buildCloudflareRunUrl(accountId: string, model: string): string {
  const safeAccountId = encodeURIComponent(accountId);
  return `${CLOUDFLARE_API_BASE}/accounts/${safeAccountId}/ai/run/${model}`;
}

interface ClassifiedAttemptError {
  error: AiServiceError;
  httpStatus: number | null;
  reason: string;
  autoRetry: boolean;
}

function classifyHttpError(status: number): ClassifiedAttemptError {
  if (status === 401 || status === 403) {
    return {
      error: new AiServiceError({
        code: "AI_AUTH_ERROR",
        statusCode: 502,
        message: "Cloudflare Workers AI authentication failed.",
        retryable: false,
      }),
      httpStatus: status,
      reason: "auth_failed",
      autoRetry: false,
    };
  }

  if (status === 400 || status === 404 || status === 422) {
    return {
      error: new AiServiceError({
        code: "AI_BAD_REQUEST",
        statusCode: 502,
        message: "Cloudflare Workers AI rejected the request.",
        retryable: false,
      }),
      httpStatus: status,
      reason: status === 404 ? "invalid_model_or_route" : "bad_request",
      autoRetry: false,
    };
  }

  if (status === 408) {
    return {
      error: new AiServiceError({
        code: "AI_TIMEOUT",
        statusCode: 504,
        message: "Cloudflare Workers AI request timed out.",
        retryable: true,
      }),
      httpStatus: status,
      reason: "upstream_408_timeout",
      autoRetry: true,
    };
  }

  if (status === 429) {
    return {
      error: new AiServiceError({
        code: "AI_PROVIDER_ERROR",
        statusCode: 502,
        message: "Cloudflare Workers AI is temporarily unavailable.",
        retryable: true,
      }),
      httpStatus: status,
      reason: "rate_limited",
      autoRetry: true,
    };
  }

  if (status >= 500) {
    return {
      error: new AiServiceError({
        code: "AI_PROVIDER_ERROR",
        statusCode: 502,
        message: "Cloudflare Workers AI is temporarily unavailable.",
        retryable: true,
      }),
      httpStatus: status,
      reason: "upstream_5xx",
      autoRetry: true,
    };
  }

  return {
    error: new AiServiceError({
      code: "AI_PROVIDER_ERROR",
      statusCode: 502,
      message: "Cloudflare Workers AI returned an unexpected error.",
      retryable: false,
    }),
    httpStatus: status,
    reason: "unexpected_http_status",
    autoRetry: false,
  };
}

class AttemptFailure extends Error {
  readonly classified: ClassifiedAttemptError;

  constructor(classified: ClassifiedAttemptError) {
    super(classified.error.message);
    this.classified = classified;
  }
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CloudflareAiService implements AiService {
  private readonly fetchFn: typeof fetch;
  private readonly config: CloudflareConfig;

  constructor(deps: CloudflareServiceDeps = {}) {
    this.fetchFn = deps.fetchFn ?? fetch;
    this.config = deps.config ?? {
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      apiToken: env.CLOUDFLARE_API_TOKEN,
      model: env.CLOUDFLARE_AI_MODEL,
      timeoutMs: env.CLOUDFLARE_AI_TIMEOUT_MS,
      maxTokens: env.CLOUDFLARE_AI_MAX_TOKENS,
      retryDelayMs: DEFAULT_RETRY_DELAY_MS,
    };
  }

  private resolveOperationTimeoutMs(): number {
    // Preserve sub-5s timeouts used in deterministic unit tests while ensuring
    // production deployments allow enough headroom for guided 70B JSON generation.
    return this.config.timeoutMs >= 5000
      ? Math.max(this.config.timeoutMs, MIN_PRODUCTION_AI_TIMEOUT_MS)
      : this.config.timeoutMs;
  }

  async runSmokeTest(message: string): Promise<AiTestResponse> {
    return this.runJsonPrompt({
      operation: "smoke_test",
      messages: buildAiSmokeTestMessages(message),
      responseFormat: {
        type: "json_schema",
        json_schema: AI_TEST_RESPONSE_JSON_SCHEMA,
      },
      maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 512),
      parseEnvelope: parseAiTestResponse,
    });
  }

  async analyzeRequest(originalRequest: string): Promise<AnalyzeResponse> {
    const model = this.config.model.trim();
    const rawAnalysis = await this.runJsonPrompt({
      operation: "analyze_request",
      messages: buildRequirementAnalysisMessages(originalRequest),
      responseFormat: {
        type: "json_schema",
        json_schema: AI_ANALYSIS_JSON_SCHEMA,
      },
      maxTokens: this.config.maxTokens ?? DEFAULT_MAX_TOKENS,
      timeoutMs: this.resolveOperationTimeoutMs(),
      parseEnvelope: parseRawAnalysisOutput,
    });

    const verified = verifyAnalysisRequirements(
      rawAnalysis,
      originalRequest,
      model,
    );

    const coverage = checkRequirementCoverage(originalRequest, verified);

    if (verified.verification.requiresHumanReview) {
      console.warn(
        `[ai] stage=evidence_verification model=${model} verifiedCount=${verified.verification.verifiedCount} unverifiedCount=${verified.verification.unverifiedCount}`,
      );
    }

    if (!coverage.completeCoverage) {
      console.warn(
        `[ai] stage=coverage_check model=${model} covered=${coverage.coveredClauses}/${coverage.totalClauses}`,
      );
    }

    return {
      ...verified,
      coverage,
    };
  }

  async analyzeSources(input: MultiSourceAnalyzeRequest): Promise<MultiSourceAnalyzeResponse> {
    // Isolate extraction calls so the model has no field in which to choose or reassign source identity.
    const sourcePlans = input.sources.map((source, index) => ({
      sourceId: `source-${index + 1}`,
      clauses: extractSourceCandidateClauses(source.text, `source-${index + 1}`),
    }));
    if (sourcePlans.some((plan) => plan.clauses.length > MAX_SOURCE_CANDIDATE_CLAUSES)) {
      throw new AiServiceError({
        code: "AI_BAD_REQUEST",
        statusCode: 400,
        message: "This source contains too many clauses to analyze completely. Split it into shorter source segments.",
      });
    }

    const extractions = await Promise.all(sourcePlans.map(async ({ sourceId, clauses }) => {
      if (clauses.length === 0) {
        return { sourceId, clauses, output: { clauses: [] } };
      }
      let classificationValidationFailure = false;
      try {
        let providerDiagnostics: (CloudflareResponseDiagnostics & { providerHttpStatus: number; requestId: string }) | undefined;
        const output = await this.runJsonPrompt({
          operation: "analyze_sources",
          messages: buildMultiSourceSourceMessages(clauses),
          responseFormat: { type: "json_schema", json_schema: buildAiMultiSourceSourceJsonSchema(clauses.map((clause) => clause.clauseId)) },
          // The 1,024-token cap could truncate several concise atomic findings
          // plus their complete source sentences. Use the existing bounded
          // 2,048-token default (or a lower configured value), never more.
          maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, DEFAULT_MAX_TOKENS),
          timeoutMs: this.resolveOperationTimeoutMs(),
          parseEnvelope: parseRawMultiSourceSourceOutput,
          captureProviderDiagnostics: (envelopePayload, providerHttpStatus, requestId) => {
            providerDiagnostics = {
              ...getCloudflareResponseDiagnostics(envelopePayload),
              providerHttpStatus,
              requestId,
            };
          },
        });
        // Validate after Zod parsing so normalized (for example, whitespace-trimmed)
        // duplicate IDs are rejected before this source is marked successful.
        const classificationIssue = getSourceClassificationIdIssue(clauses, output);
        if (classificationIssue) {
          classificationValidationFailure = true;
          if (classificationIssue === "duplicate_clause_id") {
            console.warn(
              `[ai] event=source_extraction_validation_failed sourceId=${sourceId} outcome=duplicate_clause_id expectedClassificationCount=${clauses.length} returnedClassificationCount=${output.clauses.length}`,
            );
          }
          throw new AiServiceError({
            code: "AI_INVALID_RESPONSE",
            statusCode: 502,
            message: "AI model output failed source extraction validation.",
          });
        }
        const findingCount = output.clauses.reduce((sum, result) => sum + result.findings.length, 0);
        const outcome = findingCount > 0 ? "findings_extracted" : "no_findings_returned";
        if (outcome === "no_findings_returned" && providerDiagnostics) {
          const metadata = providerDiagnostics;
          const fields = [
            `requestId=${metadata.requestId ?? "unavailable"}`,
            `sourceId=${sourceId}`,
            `providerHttpStatus=${metadata.providerHttpStatus}`,
            `providerSuccess=${metadata.providerSuccess}`,
            `errorsEmpty=${metadata.errorsEmpty}`,
            `responsePath=${metadata.responsePath}`,
            `responseType=${metadata.responseType}`,
            ...(metadata.responseCharacterLength !== undefined ? [`responseCharacterLength=${metadata.responseCharacterLength}`] : []),
            ...(metadata.responseObjectKeys ? [`responseObjectKeys=${metadata.responseObjectKeys.join(",")}`] : []),
            ...(metadata.usage?.promptTokens !== undefined ? [`promptTokens=${metadata.usage.promptTokens}`] : []),
            ...(metadata.usage?.completionTokens !== undefined ? [`completionTokens=${metadata.usage.completionTokens}`] : []),
            ...(metadata.usage?.totalTokens !== undefined ? [`totalTokens=${metadata.usage.totalTokens}`] : []),
            ...(metadata.completionMetadata ? [`completionMetadata=${metadata.completionMetadata}`] : []),
            `parsedFindingCount=${findingCount}`,
            `outcome=${outcome}`,
          ];
          console.info(`[ai] event=source_extraction_diagnostic ${fields.join(" ")}`);
        } else {
          console.info(`[ai] event=source_extraction_complete sourceId=${sourceId} outcome=${outcome} findingCount=${findingCount}`);
        }
        return { sourceId, clauses, output };
      } catch (error) {
        if (!classificationValidationFailure) {
          console.warn(`[ai] event=source_extraction_complete sourceId=${sourceId} outcome=failed`);
        }
        throw error;
      }
    }));

    // Validate clause completeness before relationship generation so omitted or
    // misattributed classifications cannot be hidden by a later AI pass.
    const baseAnalysis = guardMultiSourceAnalysis(input, extractions, { relationships: [] }, this.config.model.trim());
    const serverFindings = baseAnalysis.findings;
    const hasCrossSourcePair = new Set(serverFindings.map((finding) => finding.sourceId)).size > 1;
    if (!hasCrossSourcePair) {
      console.info("[ai] event=relationship_stage outcome=skipped reason=no_cross_source_findings validRelationshipCount=0");
      return baseAnalysis;
    }

    let candidatePairs;
    try {
      candidatePairs = generateMultiSourceRelationshipPairs(serverFindings);
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "RelationshipPairLimitError") throw error;
      console.warn(`[ai] event=relationship_stage outcome=failed reason=pair_limit_exceeded maxPairs=${MAX_MULTI_SOURCE_RELATIONSHIP_PAIRS}`);
      throw new AiServiceError({
        code: "AI_BAD_REQUEST",
        statusCode: 400,
        message: `This analysis would require more than ${MAX_MULTI_SOURCE_RELATIONSHIP_PAIRS} cross-source comparisons. Split the sources into smaller analyses.`,
        retryable: false,
      });
    }
    const batches = chunkMultiSourceRelationshipPairs(candidatePairs);
    console.info(`[ai] event=relationship_stage outcome=started findingCount=${serverFindings.length} pairCount=${candidatePairs.length} batchCount=${batches.length}`);

    const acceptedRelationships: AiRawMultiSourceRelationshipsOutput["relationships"] = [];
    let parsedClassificationCount = 0;
    for (const [batchOffset, batch] of batches.entries()) {
      let relationshipDiagnostics: (CloudflareResponseDiagnostics & { providerHttpStatus: number; requestId: string }) | undefined;
      const output = await this.runJsonPrompt({
        operation: "compare_source_findings",
        messages: buildMultiSourceRelationshipPairMessages(batch),
        responseFormat: {
          type: "json_schema",
          json_schema: buildAiMultiSourceRelationshipPairJsonSchema(batch.map((pair) => pair.pairId)),
        },
        maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 1024),
        timeoutMs: this.resolveOperationTimeoutMs(),
        parseEnvelope: parseRawMultiSourceRelationshipPairOutput,
        captureProviderDiagnostics: (envelopePayload, providerHttpStatus, requestId) => {
          relationshipDiagnostics = {
            ...getCloudflareResponseDiagnostics(envelopePayload),
            providerHttpStatus,
            requestId,
          };
        },
      });
      const validationIssue = getRelationshipPairClassificationIssue(batch.map((pair) => pair.pairId), output);
      if (validationIssue) {
        console.warn(`[ai] event=relationship_batch_validation_failed batchIndex=${batchOffset + 1} outcome=${validationIssue} expectedCount=${batch.length} returnedCount=${output.classifications.length}`);
        throw invalidRelationshipPairOutput();
      }
      parsedClassificationCount += output.classifications.length;
      const pairById = new Map(batch.map((pair) => [pair.pairId, pair]));
      for (const classification of output.classifications) {
        if (classification.classification === "no_relationship") continue;
        const pair = pairById.get(classification.pairId);
        if (!pair) throw invalidRelationshipPairOutput();
        acceptedRelationships.push({
          kind: classification.classification,
          findingIds: pair.findingIds,
          explanation: classification.explanation,
        });
      }
      const metadata = relationshipDiagnostics;
      const diagnosticFields = metadata
        ? [
            `requestId=${metadata.requestId}`,
            `providerHttpStatus=${metadata.providerHttpStatus}`,
            `providerSuccess=${metadata.providerSuccess}`,
            `errorsEmpty=${metadata.errorsEmpty}`,
            `responsePath=${metadata.responsePath}`,
            `responseType=${metadata.responseType}`,
            ...(metadata.usage?.promptTokens !== undefined ? [`promptTokens=${metadata.usage.promptTokens}`] : []),
            ...(metadata.usage?.completionTokens !== undefined ? [`completionTokens=${metadata.usage.completionTokens}`] : []),
            ...(metadata.usage?.totalTokens !== undefined ? [`totalTokens=${metadata.usage.totalTokens}`] : []),
            ...(metadata.completionMetadata ? [`completionMetadata=${metadata.completionMetadata}`] : []),
          ]
        : [];
      console.info(`[ai] event=relationship_batch outcome=completed batchIndex=${batchOffset + 1} batchCount=${batches.length} pairCount=${batch.length} parsedClassificationCount=${output.classifications.length} ${diagnosticFields.join(" ")}`.trim());
    }

    const relationships: AiRawMultiSourceRelationshipsOutput = { relationships: acceptedRelationships };
    if (relationships.relationships.length === 0) {
      console.info(`[ai] event=relationship_stage outcome=completed pairCount=${candidatePairs.length} parsedClassificationCount=${parsedClassificationCount} parsedRelationshipCount=0 validRelationshipCount=0`);
      return baseAnalysis;
    }

    const analysis = guardMultiSourceAnalysis(input, extractions, relationships, this.config.model.trim());
    console.info(`[ai] event=relationship_stage outcome=completed pairCount=${candidatePairs.length} parsedClassificationCount=${parsedClassificationCount} parsedRelationshipCount=${relationships.relationships.length} validRelationshipCount=${analysis.relationships.length}`);
    return analysis;
  }

  async generateQuestions(
    originalRequest: string,
    analysis: AnalyzeResponse,
  ): Promise<QuestionsResponse> {
    const model = this.config.model.trim();
    const unresolvedCount =
      analysis.unclear.length +
      analysis.missing.length +
      analysis.needsReview.length +
      (analysis.coverage?.uncoveredClauses.length ?? 0);

    if (unresolvedCount === 0) {
      return normalizeAndValidateQuestions(
        { questions: [] },
        analysis,
        model,
      );
    }

    const minItems = Math.min(3, unresolvedCount);
    const rawQuestions = await this.runJsonPrompt({
      operation: "generate_questions",
      messages: buildClarificationQuestionsMessages(originalRequest, analysis),
      responseFormat: {
        type: "json_schema",
        json_schema: buildQuestionsJsonSchema(minItems),
      },
      maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 1800),
      timeoutMs: this.resolveOperationTimeoutMs(),
      parseEnvelope: parseRawQuestionsOutput,
    });

    const result = normalizeAndValidateQuestions(rawQuestions, analysis, model);
    console.info(
      `[ai] stage=questions_generated model=${model} rawCount=${rawQuestions.questions.length} finalCount=${result.questions.length}`,
    );
    return result;
  }

  async generateProjectBrief(
    originalRequest: string,
    analysis: AnalyzeResponse,
    resolutions: QuestionResolutionRecord[] = [],
    questions: ClarificationQuestion[] = [],
  ): Promise<BriefGenerateResponse> {
    const model = this.config.model.trim();
    const rawBrief = await this.runJsonPrompt({
      operation: "generate_brief",
      messages: buildProjectBriefMessages(originalRequest, analysis, resolutions, questions),
      responseFormat: {
        type: "json_schema",
        json_schema: AI_BRIEF_JSON_SCHEMA,
      },
      maxTokens: Math.min(
        Math.max(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 1800),
        2200,
      ),
      timeoutMs: this.resolveOperationTimeoutMs(),
      parseEnvelope: parseRawBriefOutput,
    });

    const verified = normalizeAndVerifyProjectBrief(
      rawBrief,
      originalRequest,
      analysis,
      model,
      resolutions,
      questions,
    );

    console.info(
      `[ai] stage=brief_generated model=${model} confirmed=${verified.brief.confirmedRequirements.length} deliverables=${verified.brief.proposedDeliverables.length} unresolved=${verified.brief.unresolvedDecisions.length}`,
    );

    return verified;
  }

  async resolveQuestionAnswer(
    input: QuestionResolutionRequest,
  ): Promise<QuestionResolutionResponse> {
    const issue = getQuestionResolutionRequestIssue(input);
    if (issue) {
      throw new AiServiceError({
        code: "AI_INVALID_RESPONSE",
        statusCode: 400,
        message: issue,
        retryable: false,
      });
    }
    const model = this.config.model.trim();
    const interpreted = await this.runJsonPrompt({
      operation: "resolve_question_answer",
      messages: buildQuestionAnswerResolutionMessages(input),
      responseFormat: {
        type: "json_schema",
        json_schema: buildQuestionResolutionJsonSchema(
          input.question.id,
          input.question.relatedRequirementId,
        ),
      },
      maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 700),
      timeoutMs: this.resolveOperationTimeoutMs(),
      parseEnvelope: parseRawQuestionResolutionOutput,
    });
    return {
      resolution: guardQuestionResolution(interpreted, input),
      meta: { model, generatedAt: new Date().toISOString() },
    };
  }

  private async runJsonPrompt<T>(options: {
    operation: AiOperationName;
    messages: CloudflareChatMessage[];
    responseFormat: CloudflareRunPayload["response_format"];
    maxTokens: number;
    timeoutMs?: number;
    parseEnvelope: (envelopePayload: unknown) => T;
    captureProviderDiagnostics?: (envelopePayload: unknown, providerHttpStatus: number, requestId: string) => void;
  }): Promise<T> {
    const requestId = crypto.randomUUID().slice(0, 8);
    const accountId = this.config.accountId?.trim();
    const apiToken = this.config.apiToken?.trim();
    const model = this.config.model.trim();
    const effectiveTimeoutMs = options.timeoutMs ?? this.config.timeoutMs;
    const maxAttempts = MAX_TRANSIENT_RETRIES + 1;

    if (
      isMissingOrPlaceholder(accountId) ||
      isMissingOrPlaceholder(apiToken) ||
      !accountId ||
      !apiToken
    ) {
      console.error(
        `[ai] event=request_failed requestId=${requestId} operation=${options.operation} model=${model || "unset"} attempt=0 elapsedMs=0 status=none code=AI_MISSING_CREDENTIALS reason=missing_credentials`,
      );
      throw new AiServiceError({
        code: "AI_MISSING_CREDENTIALS",
        statusCode: 503,
        message:
          "Cloudflare Workers AI credentials are not configured on the server.",
        retryable: false,
      });
    }

    if (!isValidModelIdentifier(model)) {
      console.error(
        `[ai] event=request_failed requestId=${requestId} operation=${options.operation} model=invalid attempt=0 elapsedMs=0 status=none code=AI_BAD_REQUEST reason=invalid_model`,
      );
      throw new AiServiceError({
        code: "AI_BAD_REQUEST",
        statusCode: 502,
        message: "Configured Cloudflare Workers AI model identifier is invalid.",
        retryable: false,
      });
    }

    const url = buildCloudflareRunUrl(accountId, model);
    const payload: CloudflareRunPayload = {
      messages: options.messages,
      max_tokens: options.maxTokens,
      temperature: 0.1,
      stream: false,
      ...(supportsJsonSchema(model) && options.responseFormat
        ? {
            response_format: options.responseFormat,
          }
        : {}),
    };

    const retryDelayMs = this.config.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    const totalStartMs = Date.now();
    let lastError: AiServiceError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        await delay(retryDelayMs);
      }

      const attemptNum = attempt + 1;
      const attemptStartMs = Date.now();

      console.info(
        `[ai] event=attempt_start requestId=${requestId} operation=${options.operation} model=${model} attempt=${attemptNum}/${maxAttempts} timeoutMs=${effectiveTimeoutMs} maxTokens=${options.maxTokens}`,
      );

      try {
        const result = await this.executeSingleRequest(
          url,
          apiToken,
          payload,
          effectiveTimeoutMs,
          options.parseEnvelope,
          options.captureProviderDiagnostics,
          requestId,
        );
        const totalElapsedMs = Date.now() - totalStartMs;
        console.info(
          `[ai] event=request_success requestId=${requestId} operation=${options.operation} model=${model} attempt=${attemptNum}/${maxAttempts} elapsedMs=${totalElapsedMs} status=200 code=OK`,
        );
        return result;
      } catch (error) {
        const attemptElapsedMs = Date.now() - attemptStartMs;
        const totalElapsedMs = Date.now() - totalStartMs;

        const classified: ClassifiedAttemptError =
          error instanceof AttemptFailure
            ? error.classified
            : error instanceof AiServiceError
              ? {
                  error,
                  httpStatus: 200,
                  reason: "invalid_model_output",
                  autoRetry: false,
                }
              : {
                  error: new AiServiceError({
                    code: "AI_PROVIDER_ERROR",
                    statusCode: 502,
                    message: "Unexpected error communicating with AI provider.",
                    retryable: false,
                  }),
                  httpStatus: null,
                  reason: "unexpected_exception",
                  autoRetry: false,
                };

        lastError = classified.error;
        const canRetry =
          classified.autoRetry && attempt < MAX_TRANSIENT_RETRIES;

        console.error(
          `[ai] event=attempt_error requestId=${requestId} operation=${options.operation} model=${model} attempt=${attemptNum}/${maxAttempts} elapsedMs=${attemptElapsedMs} totalElapsedMs=${totalElapsedMs} status=${classified.httpStatus ?? "none"} code=${classified.error.code} reason=${classified.reason} willRetry=${canRetry}`,
        );

        if (!canRetry) {
          throw classified.error;
        }
      }
    }

    throw (
      lastError ??
      new AiServiceError({
        code: "AI_PROVIDER_ERROR",
        statusCode: 502,
        message: "Failed to complete Cloudflare Workers AI request.",
      })
    );
  }

  private async executeSingleRequest<T>(
    url: string,
    apiToken: string,
    payload: CloudflareRunPayload,
    timeoutMs: number,
    parseEnvelope: (envelopePayload: unknown) => T,
    captureProviderDiagnostics?: (envelopePayload: unknown, providerHttpStatus: number, requestId: string) => void,
    requestId?: string,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    let response: Response;

    try {
      response = await this.fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        // Keep retryable=true so users can retry from the UI, while avoiding
        // automatic duplicate 70B requests after waiting out a full request timeout.
        throw new AttemptFailure({
          error: new AiServiceError({
            code: "AI_TIMEOUT",
            statusCode: 504,
            message: "Cloudflare Workers AI request timed out.",
            retryable: true,
          }),
          httpStatus: null,
          reason: "client_abort_timeout",
          autoRetry: false,
        });
      }

      throw new AttemptFailure({
        error: new AiServiceError({
          code: "AI_PROVIDER_ERROR",
          statusCode: 502,
          message: "Failed to reach Cloudflare Workers AI service.",
          retryable: true,
        }),
        httpStatus: null,
        reason: "network_error",
        autoRetry: true,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new AttemptFailure(classifyHttpError(response.status));
    }

    let jsonEnvelope: unknown;
    try {
      jsonEnvelope = await response.json();
    } catch {
      throw new AttemptFailure({
        error: new AiServiceError({
          code: "AI_INVALID_RESPONSE",
          statusCode: 502,
          message: "Cloudflare Workers AI returned invalid JSON.",
          retryable: false,
        }),
        httpStatus: response.status,
        reason: "http_body_invalid_json",
        autoRetry: false,
      });
    }

    captureProviderDiagnostics?.(jsonEnvelope, response.status, requestId ?? "unavailable");
    return parseEnvelope(jsonEnvelope);
  }
}

export function createCloudflareAiService(
  deps?: CloudflareServiceDeps,
): CloudflareAiService {
  return new CloudflareAiService(deps);
}
