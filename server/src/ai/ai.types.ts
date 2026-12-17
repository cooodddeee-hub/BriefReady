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

export interface CloudflareChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type CloudflareResponseFormat =
  | {
      type: "json_schema";
      json_schema: Record<string, unknown>;
    }
  | {
      type: "json_object";
    };

export interface CloudflareRunPayload {
  messages: CloudflareChatMessage[];
  max_tokens?: number;
  temperature?: number;
  response_format?: CloudflareResponseFormat;
  stream?: false;
}

export interface CloudflareConfig {
  accountId?: string;
  apiToken?: string;
  model: string;
  timeoutMs: number;
  maxTokens?: number;
  retryDelayMs?: number;
}

export interface CloudflareServiceDeps {
  fetchFn?: typeof fetch;
  config?: CloudflareConfig;
}

export type AiErrorCode =
  | "AI_MISSING_CREDENTIALS"
  | "AI_AUTH_ERROR"
  | "AI_BAD_REQUEST"
  | "AI_TIMEOUT"
  | "AI_PROVIDER_ERROR"
  | "AI_INVALID_RESPONSE";

export class AiServiceError extends Error {
  readonly code: AiErrorCode;
  readonly statusCode: number;
  readonly retryable: boolean;

  constructor(options: {
    code: AiErrorCode;
    statusCode: number;
    message: string;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = "AiServiceError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.retryable = options.retryable ?? false;
  }
}

export interface AiService {
  runSmokeTest(message: string): Promise<AiTestResponse>;
  analyzeRequest(request: string): Promise<AnalyzeResponse>;
  /** Optional for legacy test/custom AiService implementations; production service provides it. */
  analyzeSources?(input: MultiSourceAnalyzeRequest): Promise<MultiSourceAnalyzeResponse>;
  generateQuestions(
    request: string,
    analysis: AnalyzeResponse,
  ): Promise<QuestionsResponse>;
  resolveQuestionAnswer(
    input: QuestionResolutionRequest,
  ): Promise<QuestionResolutionResponse>;
  generateProjectBrief(
    request: string,
    analysis: AnalyzeResponse,
    resolutions?: QuestionResolutionRecord[],
    questions?: ClarificationQuestion[],
  ): Promise<BriefGenerateResponse>;
}
