import type {
  AiTestResponse,
  AnalyzeResponse,
  BriefGenerateResponse,
  QuestionsResponse,
} from "@briefready/shared";
import { env } from "../config/env.js";
import {
  buildAiSmokeTestMessages,
  buildClarificationQuestionsMessages,
  buildProjectBriefMessages,
  buildRequirementAnalysisMessages,
} from "./ai.prompts.js";
import {
  AI_ANALYSIS_JSON_SCHEMA,
  AI_BRIEF_JSON_SCHEMA,
  AI_TEST_RESPONSE_JSON_SCHEMA,
  buildQuestionsJsonSchema,
  parseAiTestResponse,
  parseRawAnalysisOutput,
  parseRawBriefOutput,
  parseRawQuestionsOutput,
} from "./ai.schema.js";
import {
  AiServiceError,
  type AiService,
  type CloudflareChatMessage,
  type CloudflareConfig,
  type CloudflareRunPayload,
  type CloudflareServiceDeps,
} from "./ai.types.js";
import { normalizeAndVerifyProjectBrief } from "./brief.guard.js";
import { checkRequirementCoverage } from "./coverage.checker.js";
import { verifyAnalysisRequirements } from "./evidence.verifier.js";
import { normalizeAndValidateQuestions } from "./questions.guard.js";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
const DEFAULT_RETRY_DELAY_MS = 250;
const DEFAULT_MAX_TOKENS = 2048;
const MAX_TRANSIENT_RETRIES = 1;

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

function classifyHttpError(status: number, model: string): AiServiceError {
  console.error(
    `[ai] stage=http_status status=${status} model=${model}`,
  );

  if (status === 401 || status === 403) {
    return new AiServiceError({
      code: "AI_AUTH_ERROR",
      statusCode: 502,
      message: "Cloudflare Workers AI authentication failed.",
      retryable: false,
    });
  }

  if (status === 400 || status === 404 || status === 422) {
    return new AiServiceError({
      code: "AI_BAD_REQUEST",
      statusCode: 502,
      message: "Cloudflare Workers AI rejected the request.",
      retryable: false,
    });
  }

  if (status === 408) {
    return new AiServiceError({
      code: "AI_TIMEOUT",
      statusCode: 504,
      message: "Cloudflare Workers AI request timed out.",
      retryable: true,
    });
  }

  if (status === 429 || status >= 500) {
    return new AiServiceError({
      code: "AI_PROVIDER_ERROR",
      statusCode: 502,
      message: "Cloudflare Workers AI is temporarily unavailable.",
      retryable: true,
    });
  }

  return new AiServiceError({
    code: "AI_PROVIDER_ERROR",
    statusCode: 502,
    message: "Cloudflare Workers AI returned an unexpected error.",
    retryable: false,
  });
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

  async runSmokeTest(message: string): Promise<AiTestResponse> {
    return this.runJsonPrompt({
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
      messages: buildRequirementAnalysisMessages(originalRequest),
      responseFormat: {
        type: "json_schema",
        json_schema: AI_ANALYSIS_JSON_SCHEMA,
      },
      maxTokens: this.config.maxTokens ?? DEFAULT_MAX_TOKENS,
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
      messages: buildClarificationQuestionsMessages(originalRequest, analysis),
      responseFormat: {
        type: "json_schema",
        json_schema: buildQuestionsJsonSchema(minItems),
      },
      maxTokens: Math.min(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 1800),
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
  ): Promise<BriefGenerateResponse> {
    const model = this.config.model.trim();
    const briefTimeoutMs =
      this.config.timeoutMs >= 5000
        ? Math.max(this.config.timeoutMs, 35000)
        : this.config.timeoutMs;
    const rawBrief = await this.runJsonPrompt({
      messages: buildProjectBriefMessages(originalRequest, analysis),
      responseFormat: {
        type: "json_schema",
        json_schema: AI_BRIEF_JSON_SCHEMA,
      },
      maxTokens: Math.min(Math.max(this.config.maxTokens ?? DEFAULT_MAX_TOKENS, 1800), 2200),
      timeoutMs: briefTimeoutMs,
      parseEnvelope: parseRawBriefOutput,
    });

    const verified = normalizeAndVerifyProjectBrief(
      rawBrief,
      originalRequest,
      analysis,
      model,
    );

    console.info(
      `[ai] stage=brief_generated model=${model} confirmed=${verified.brief.confirmedRequirements.length} deliverables=${verified.brief.proposedDeliverables.length} unresolved=${verified.brief.unresolvedDecisions.length}`,
    );

    return verified;
  }

  private async runJsonPrompt<T>(options: {
    messages: CloudflareChatMessage[];
    responseFormat: CloudflareRunPayload["response_format"];
    maxTokens: number;
    timeoutMs?: number;
    parseEnvelope: (envelopePayload: unknown) => T;
  }): Promise<T> {
    const accountId = this.config.accountId?.trim();
    const apiToken = this.config.apiToken?.trim();
    const model = this.config.model.trim();

    if (
      isMissingOrPlaceholder(accountId) ||
      isMissingOrPlaceholder(apiToken) ||
      !accountId ||
      !apiToken
    ) {
      throw new AiServiceError({
        code: "AI_MISSING_CREDENTIALS",
        statusCode: 503,
        message:
          "Cloudflare Workers AI credentials are not configured on the server.",
        retryable: false,
      });
    }

    if (!isValidModelIdentifier(model)) {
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
    let lastError: AiServiceError | null = null;

    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
      if (attempt > 0) {
        await delay(retryDelayMs);
      }

      try {
        return await this.executeSingleRequest(
          url,
          apiToken,
          model,
          payload,
          options.timeoutMs ?? this.config.timeoutMs,
          options.parseEnvelope,
        );
      } catch (error) {
        const aiError =
          error instanceof AiServiceError
            ? error
            : new AiServiceError({
                code: "AI_PROVIDER_ERROR",
                statusCode: 502,
                message: "Unexpected error communicating with AI provider.",
                retryable: false,
              });

        lastError = aiError;

        if (!aiError.retryable || attempt >= MAX_TRANSIENT_RETRIES) {
          throw aiError;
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
    model: string,
    payload: CloudflareRunPayload,
    timeoutMs: number,
    parseEnvelope: (envelopePayload: unknown) => T,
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
        console.error(`[ai] stage=http_request reason=timeout model=${model}`);
        throw new AiServiceError({
          code: "AI_TIMEOUT",
          statusCode: 504,
          message: "Cloudflare Workers AI request timed out.",
          retryable: true,
        });
      }

      console.error(
        `[ai] stage=http_request reason=network_error model=${model}`,
      );
      throw new AiServiceError({
        code: "AI_PROVIDER_ERROR",
        statusCode: 502,
        message: "Failed to reach Cloudflare Workers AI service.",
        retryable: true,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw classifyHttpError(response.status, model);
    }

    let jsonEnvelope: unknown;
    try {
      jsonEnvelope = await response.json();
    } catch {
      console.error(
        `[ai] stage=http_body_parse status=${response.status} model=${model}`,
      );
      throw new AiServiceError({
        code: "AI_INVALID_RESPONSE",
        statusCode: 502,
        message: "Cloudflare Workers AI returned invalid JSON.",
        retryable: false,
      });
    }

    return parseEnvelope(jsonEnvelope);
  }
}

export function createCloudflareAiService(
  deps?: CloudflareServiceDeps,
): CloudflareAiService {
  return new CloudflareAiService(deps);
}
