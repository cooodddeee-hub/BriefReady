import type { RefObject } from "react";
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
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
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
  textareaRef,
}: RequestInputCardProps) {
  const charCount = value.length;
  const isOverLimit = charCount > MAX_REQUEST_CHARACTERS;
  const hasContent = value.length > 0;
  const hasError = Boolean(validationError || analysisError);

  return (
    <section
      aria-labelledby="request-input-heading"
      className="brief-surface rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="request-input-heading"
            className="text-base font-semibold text-[#F5F7FF]"
          >
            Client Request Input
          </h2>
          <p className="mt-0.5 text-sm text-[#A6B1C9]">
            Paste an email, chat transcript, or discovery note to analyze
            requirements and verify supporting evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={onInsertExample}
          disabled={isAnalyzing}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[#27C6D9]/35 bg-[#27C6D9]/12 px-3.5 py-2 text-xs font-semibold text-[#98ECF5] transition hover:border-[#27C6D9]/60 hover:bg-[#27C6D9]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer sm:self-auto"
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
          ref={textareaRef}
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
          className={`block w-full resize-y rounded-xl border bg-[#0B1020]/90 px-4 py-3.5 text-sm leading-relaxed text-[#F5F7FF] placeholder:text-[#A6B1C9]/60 transition focus:bg-[#0B1020] focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-70 ${
            hasError || isOverLimit
              ? "border-rose-400/55 focus:border-rose-400 focus:ring-rose-500/25"
              : "border-white/15 focus:border-[#7657F6] focus:ring-[#7657F6]/30"
          }`}
        />
      </div>

      <div className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            id="request-char-counter"
            className={`text-xs font-medium tabular-nums ${
              isOverLimit ? "text-rose-300" : "text-[#A6B1C9]"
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111A30] px-3.5 py-2 text-sm font-medium text-[#A6B1C9] transition hover:border-white/25 hover:bg-white/10 hover:text-[#F5F7FF] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <TrashIcon className="h-4 w-4 text-[#A6B1C9]" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7657F6] to-[#5648DF] px-5 py-2.5 text-sm font-semibold text-[#F5F7FF] shadow-lg shadow-[#7657F6]/25 ring-1 ring-white/15 transition hover:from-[#8366FA] hover:to-[#6557E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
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
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{validationError}</span>
        </div>
      )}

      {!validationError && analysisError && (
        <div
          id="request-api-error"
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{analysisError.message}</span>
          </div>

          {analysisError.retryable && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isAnalyzing}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer sm:self-auto"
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
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-sm text-emerald-100"
        >
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <span>{submissionNotice}</span>
        </div>
      )}
    </section>
  );
}
