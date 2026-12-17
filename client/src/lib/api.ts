import {
  AnalyzeRequestSchema,
  AnalyzeResponseSchema,
  BriefDocxExportRequestSchema,
  BriefGenerateRequestSchema,
  BriefGenerateResponseSchema,
  BriefPdfExportRequestSchema,
  HealthResponseSchema,
  QuestionsRequestSchema,
  QuestionsResponseSchema,
  MultiSourceAnalyzeRequestSchema,
  MultiSourceAnalyzeResponseSchema,
  QuestionResolutionRequestSchema,
  QuestionResolutionResponseSchema,
  buildBriefDocxFilename,
  buildBriefPdfFilename,
  type AnalyzeResponse,
  type ClarificationQuestion,
  type BriefGenerateResponse,
  type HealthResponse,
  type ProjectBrief,
  type QuestionsResponse,
  type MultiSourceAnalyzeRequest,
  type MultiSourceAnalyzeResponse,
  type QuestionResolutionRequest,
  type QuestionResolutionRecord,
  type QuestionResolutionResponse,
} from "@briefready/shared";
import type { ZodType } from "zod";

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? "").replace(
  /\/$/,
  "",
);

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(options: {
    message: string;
    code: string;
    status: number;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
  }
}

interface ApiErrorBody {
  error?: unknown;
  code?: unknown;
  details?: Record<string, string[] | undefined>;
}

function extractBackendErrorMessage(
  body: ApiErrorBody | null,
  status: number,
): string {
  if (body?.details) {
    for (const messages of Object.values(body.details)) {
      if (Array.isArray(messages) && messages[0]) {
        return messages[0];
      }
    }
  }

  if (typeof body?.error === "string" && body.error.trim().length > 0) {
    return body.error;
  }

  if (status >= 500) {
    return "The AI service is temporarily unavailable. Please try again.";
  }

  return `Request failed with status ${status}.`;
}

async function postJsonAndParse<T>(options: {
  path: string;
  payload: unknown;
  responseSchema: ZodType<T>;
  invalidResponseMessage: string;
  fetchFn: typeof fetch;
}): Promise<T> {
  const fetchImpl = options.fetchFn;
  let response: Response;
  try {
    const url = `${API_BASE_URL}${options.path}`;
    const init: RequestInit = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(options.payload),
    };
    response =
      fetchImpl === fetch
        ? await fetch(url, init)
        : await fetchImpl(url, init);
  } catch {
    throw new ApiClientError({
      message:
        "Unable to reach the BriefReady server. Please verify the backend is running and try again.",
      code: "NETWORK_ERROR",
      status: 0,
      retryable: true,
    });
  }

  if (!response.ok) {
    let errorBody: ApiErrorBody | null = null;
    try {
      errorBody = (await response.json()) as ApiErrorBody;
    } catch {
      errorBody = null;
    }

    const code =
      typeof errorBody?.code === "string"
        ? errorBody.code
        : `HTTP_${response.status}`;

    throw new ApiClientError({
      message: extractBackendErrorMessage(errorBody, response.status),
      code,
      status: response.status,
      retryable: response.status >= 500 || response.status === 429,
    });
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiClientError({
      message: "Server returned malformed JSON in the API response.",
      code: "INVALID_API_RESPONSE",
      status: response.status,
      retryable: true,
    });
  }

  const parsedResponse = options.responseSchema.safeParse(data);
  if (!parsedResponse.success) {
    throw new ApiClientError({
      message: options.invalidResponseMessage,
      code: "INVALID_API_RESPONSE",
      status: response.status,
      retryable: true,
    });
  }

  return parsedResponse.data;
}

export async function fetchApiHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/health`);

  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  const data: unknown = await response.json();
  return HealthResponseSchema.parse(data);
}

export async function analyzeClientRequest(
  rawRequest: string,
  fetchFn: typeof fetch = fetch,
): Promise<AnalyzeResponse> {
  const validatedRequest = AnalyzeRequestSchema.safeParse({
    request: rawRequest,
  });

  if (!validatedRequest.success) {
    throw new ApiClientError({
      message:
        validatedRequest.error.issues[0]?.message ??
        "Please enter a valid client project request.",
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }

  return postJsonAndParse({
    path: "/api/analyze",
    payload: { request: validatedRequest.data.request },
    responseSchema: AnalyzeResponseSchema,
    invalidResponseMessage:
      "Server returned an analysis response that failed schema validation.",
    fetchFn,
  });
}

/** Analyze separately labeled source texts without changing the single-request API. */
export async function analyzeMultipleSources(
  rawSources: MultiSourceAnalyzeRequest["sources"],
  fetchFn: typeof fetch = fetch,
): Promise<MultiSourceAnalyzeResponse> {
  const validatedRequest = MultiSourceAnalyzeRequestSchema.safeParse({
    sources: rawSources,
  });

  if (!validatedRequest.success) {
    throw new ApiClientError({
      message:
        validatedRequest.error.issues[0]?.message ??
        "Please review the source labels and text before analyzing.",
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }

  return postJsonAndParse({
    path: "/api/analyze/sources",
    payload: validatedRequest.data,
    responseSchema: MultiSourceAnalyzeResponseSchema,
    invalidResponseMessage:
      "Server returned a multi-source analysis response that failed schema validation.",
    fetchFn,
  });
}

export async function generateClarificationQuestions(
  request: string,
  analysis: AnalyzeResponse,
  fetchFn: typeof fetch = fetch,
): Promise<QuestionsResponse> {
  const validatedPayload = QuestionsRequestSchema.safeParse({
    request,
    analysis,
  });

  if (!validatedPayload.success) {
    throw new ApiClientError({
      message:
        validatedPayload.error.issues[0]?.message ??
        "Valid client request and analysis results are required to generate questions.",
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }

  return postJsonAndParse({
    path: "/api/questions",
    payload: validatedPayload.data,
    responseSchema: QuestionsResponseSchema,
    invalidResponseMessage:
      "Server returned clarification questions that failed schema validation.",
    fetchFn,
  });
}

export async function generateEditableProjectBrief(
  request: string,
  analysis: AnalyzeResponse,
  fetchFn: typeof fetch = fetch,
  resolutions: QuestionResolutionRecord[] = [],
  questions: ClarificationQuestion[] = [],
): Promise<BriefGenerateResponse> {
  const validatedPayload = BriefGenerateRequestSchema.safeParse({
    request,
    analysis,
    resolutions,
    questions,
  });

  if (!validatedPayload.success) {
    throw new ApiClientError({
      message:
        validatedPayload.error.issues[0]?.message ??
        "Valid client request and analysis results are required to generate a project brief.",
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }

  return postJsonAndParse({
    path: "/api/brief",
    payload: validatedPayload.data,
    responseSchema: BriefGenerateResponseSchema,
    invalidResponseMessage:
      "Server returned a project brief that failed schema validation.",
    fetchFn,
  });
}

export async function resolveClarificationAnswer(
  payload: QuestionResolutionRequest,
  fetchFn: typeof fetch = fetch,
): Promise<QuestionResolutionResponse> {
  const validatedPayload = QuestionResolutionRequestSchema.safeParse(payload);
  if (!validatedPayload.success) {
    throw new ApiClientError({
      message: validatedPayload.error.issues[0]?.message ?? "Review the answer and try again.",
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }
  return postJsonAndParse({
    path: "/api/questions/resolve",
    payload: validatedPayload.data,
    responseSchema: QuestionResolutionResponseSchema,
    invalidResponseMessage: "Server returned an invalid answer resolution.",
    fetchFn,
  });
}

export interface ExportedFileResult {
  blob: Blob;
  filename: string;
}

export type ExportedPdfResult = ExportedFileResult;
export type ExportedDocxResult = ExportedFileResult;

async function exportProjectBriefBinary(options: {
  brief: ProjectBrief;
  schema:
    | typeof BriefPdfExportRequestSchema
    | typeof BriefDocxExportRequestSchema;
  endpoint: "/api/brief/pdf" | "/api/brief/docx";
  expectedMimeType: string;
  formatLabel: "PDF" | "DOCX";
  buildFallbackFilename: (projectTitle: string) => string;
  fetchFn: typeof fetch;
}): Promise<ExportedFileResult> {
  const {
    brief,
    schema,
    endpoint,
    expectedMimeType,
    formatLabel,
    buildFallbackFilename,
    fetchFn,
  } = options;

  const validatedPayload = schema.safeParse({ brief });

  if (!validatedPayload.success) {
    throw new ApiClientError({
      message:
        validatedPayload.error.issues[0]?.message ??
        `Please fix empty or invalid brief fields before exporting to ${formatLabel}.`,
      code: "CLIENT_VALIDATION_ERROR",
      status: 400,
      retryable: false,
    });
  }

  const url = `${API_BASE_URL}${endpoint}`;
  const init: RequestInit = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(validatedPayload.data),
  };

  let response: Response;
  try {
    response =
      fetchFn === fetch ? await fetch(url, init) : await fetchFn(url, init);
  } catch {
    throw new ApiClientError({
      message: `Unable to reach the BriefReady server to export the ${formatLabel}. Please try again.`,
      code: "NETWORK_ERROR",
      status: 0,
      retryable: true,
    });
  }

  if (!response.ok) {
    let errorBody: ApiErrorBody | null = null;
    try {
      errorBody = (await response.json()) as ApiErrorBody;
    } catch {
      errorBody = null;
    }

    const code =
      typeof errorBody?.code === "string"
        ? errorBody.code
        : `HTTP_${response.status}`;

    throw new ApiClientError({
      message: extractBackendErrorMessage(errorBody, response.status),
      code,
      status: response.status,
      retryable: response.status >= 500 || response.status === 429,
    });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes(expectedMimeType)) {
    throw new ApiClientError({
      message: `Server did not return a valid ${formatLabel} document.`,
      code: "INVALID_API_RESPONSE",
      status: response.status,
      retryable: true,
    });
  }

  const blob = await response.blob();
  if (blob.size === 0) {
    throw new ApiClientError({
      message: `Generated ${formatLabel} document was empty.`,
      code: "INVALID_API_RESPONSE",
      status: response.status,
      retryable: true,
    });
  }

  const disposition = response.headers.get("content-disposition") ?? "";
  const filenameMatch = /filename="([^"]+)"/i.exec(disposition);
  const rawHeaderName = filenameMatch?.[1]?.replace(/^.*[\\/]/, "").trim() ?? "";
  const safeHeaderName = rawHeaderName.replace(/[^a-zA-Z0-9._-]/g, "");
  const filename =
    safeHeaderName.length > 0
      ? safeHeaderName
      : buildFallbackFilename(validatedPayload.data.brief.projectTitle);

  return { blob, filename };
}

export async function exportProjectBriefPdf(
  brief: ProjectBrief,
  fetchFn: typeof fetch = fetch,
): Promise<ExportedPdfResult> {
  return exportProjectBriefBinary({
    brief,
    schema: BriefPdfExportRequestSchema,
    endpoint: "/api/brief/pdf",
    expectedMimeType: "application/pdf",
    formatLabel: "PDF",
    buildFallbackFilename: buildBriefPdfFilename,
    fetchFn,
  });
}

export async function exportProjectBriefDocx(
  brief: ProjectBrief,
  fetchFn: typeof fetch = fetch,
): Promise<ExportedDocxResult> {
  return exportProjectBriefBinary({
    brief,
    schema: BriefDocxExportRequestSchema,
    endpoint: "/api/brief/docx",
    expectedMimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    formatLabel: "DOCX",
    buildFallbackFilename: buildBriefDocxFilename,
    fetchFn,
  });
}
