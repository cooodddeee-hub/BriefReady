import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  LoaderIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
} from "./Icons";

export const EXAMPLE_CLIENT_REQUEST =
  "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP. Add all important features like a menu page, contact info, and maybe online ordering if that's easy. We also need table booking eventually.";

export const MAX_REQUEST_CHARACTERS = 10000;

export interface AnalysisErrorState {
  message: string;
  retryable: boolean;
}

interface RequestInputCardProps {
  value: string;
  onChange: (nextValue: string) => void;
  onInsertExample: () => void;
  onClear: () => void;
  onAnalyze: () => void;
  onRetry: () => void;
  validationError: string | null;
  analysisError: AnalysisErrorState | null;
  submissionNotice: string | null;
  isAnalyzing: boolean;
}

export function RequestInputCard({
  value,
  onChange,
  onInsertExample,
  onClear,
  onAnalyze,
  onRetry,
  validationError,
  analysisError,
  submissionNotice,
  isAnalyzing,
}: RequestInputCardProps) {
  const charCount = value.length;
  const isOverLimit = charCount > MAX_REQUEST_CHARACTERS;
  const hasContent = value.length > 0;
  const hasError = Boolean(validationError || analysisError);

  return (
    <section
      aria-labelledby="request-input-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="request-input-heading"
            className="text-base font-semibold text-slate-900"
          >
            Client Request Input
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Paste an email, chat transcript, or discovery note to analyze
            requirements and verify supporting evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={onInsertExample}
          disabled={isAnalyzing}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer sm:self-auto"
        >
          <SparklesIcon className="h-3.5 w-3.5" />
          <span>Insert Example Request</span>
        </button>
      </div>

      <div className="mt-4">
        <label htmlFor="client-request-textarea" className="sr-only">
          Client project request
        </label>
        <textarea
          id="client-request-textarea"
          rows={7}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={isAnalyzing}
          placeholder="e.g., Hi, we need a clean web portal where our customers can sign up, upload their documents, and track order progress. Needs to look modern and launch next month—let us know what you think."
          aria-invalid={hasError || isOverLimit}
          aria-describedby={
            validationError ? "request-validation-error" : "request-char-counter"
          }
          className={`block w-full resize-y rounded-xl border bg-slate-50/60 px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-70 ${
            hasError || isOverLimit
              ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
              : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
          }`}
        />
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            id="request-char-counter"
            className={`text-xs font-medium tabular-nums ${
              isOverLimit ? "text-rose-600" : "text-slate-500"
            }`}
          >
            {charCount.toLocaleString()} / {MAX_REQUEST_CHARACTERS.toLocaleString()}{" "}
            characters
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onClear}
            disabled={!hasContent || isAnalyzing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <TrashIcon className="h-4 w-4 text-slate-400" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <LoaderIcon className="h-4 w-4 animate-spin" />
                <span>Analyzing Request...</span>
              </>
            ) : (
              <>
                <span>Analyze Request</span>
                <ArrowRightIcon className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {validationError && (
        <div
          id="request-validation-error"
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{validationError}</span>
        </div>
      )}

      {!validationError && analysisError && (
        <div
          id="request-api-error"
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{analysisError.message}</span>
          </div>

          {analysisError.retryable && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isAnalyzing}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50 cursor-pointer sm:self-auto"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {!validationError && !analysisError && submissionNotice && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-950"
        >
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{submissionNotice}</span>
        </div>
      )}
    </section>
  );
}
