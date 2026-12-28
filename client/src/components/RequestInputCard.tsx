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
import { PaperLoading } from "./PaperLoading";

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
      className="brief-surface rounded-2xl p-5 sm:p-7"
      aria-busy={isAnalyzing}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="request-input-heading"
            className="br-editorial-heading text-xl text-[#22251F] sm:text-2xl"
          >
            Client Request Input
          </h2>
          <p className="mt-0.5 text-sm text-[#53594F]">
            Paste an email, chat transcript, or discovery note to analyze
            requirements and verify supporting evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={onInsertExample}
          disabled={isAnalyzing}
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl border border-[#D5CFC1] bg-[#F3EFE6] px-3.5 py-2 text-sm font-semibold text-[#4C5148] transition-colors hover:border-[#A54827]/45 hover:bg-[#EEE8DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer sm:self-auto"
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
          rows={6}
          value={value}
          data-tour="request-input"
          onChange={(e) => onChange(e.target.value)}
          disabled={isAnalyzing}
          placeholder="e.g., Hi, we need a clean web portal where our customers can sign up, upload their documents, and track order progress. Needs to look modern and launch next month—let us know what you think."
          aria-invalid={hasError || isOverLimit}
          aria-describedby={
            validationError ? "request-validation-error" : "request-char-counter"
          }
          className={`br-input block min-h-48 w-full resize-y rounded-xl px-4 py-4 text-base leading-relaxed transition focus:bg-[#FFFDF8] focus:outline-none focus:ring-2 focus:ring-[#A54827]/20 disabled:cursor-not-allowed disabled:opacity-70 ${
            hasError || isOverLimit
              ? "border-[#8F3D35] focus:border-[#8F3D35] focus:ring-[#8F3D35]/20"
              : "focus:border-[#A54827]"
          }`}
        />
      </div>

      {isAnalyzing && (
        <PaperLoading
          className="mt-4"
          title="Analyzing the request and checking evidence"
          detail="Waiting for the analysis response. Findings will appear when verification is complete."
        />
      )}

      <div className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span
            id="request-char-counter"
            className={`text-sm font-medium tabular-nums ${
              isOverLimit ? "text-[#8F3D35]" : "text-[#53594F]"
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
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D5CFC1] bg-[#F3EFE6] px-3.5 py-2 text-sm font-medium text-[#4C5148] transition-colors hover:border-[#A54827]/45 hover:bg-[#EEE8DC] hover:text-[#22251F] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <TrashIcon className="h-4 w-4 text-[#53594F]" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={onAnalyze}
            data-tour="analyze-action"
            disabled={isAnalyzing}
            className="br-primary-button inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <LoaderIcon className="h-4 w-4 motion-safe:animate-spin" />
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
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#CB8B7C] bg-[#F3DFD7] px-4 py-3 text-sm text-[#8F3D35]"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#8F3D35]" />
          <span>{validationError}</span>
        </div>
      )}

      {!validationError && analysisError && (
        <div
          id="request-api-error"
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-[#CB8B7C] bg-[#F3DFD7] px-4 py-3 text-sm text-[#8F3D35] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#8F3D35]" />
            <span>{analysisError.message}</span>
          </div>

          {analysisError.retryable && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isAnalyzing}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#CB8B7C] bg-[#F3DFD7] px-3 py-1.5 text-xs font-semibold text-[#8F3D35] transition hover:bg-[#E8C2B6] disabled:opacity-50 cursor-pointer sm:self-auto"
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
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#A9B996] bg-[#E5EBDD] px-4 py-3 text-sm text-[#42553A]"
        >
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#53664A]" />
          <span>{submissionNotice}</span>
        </div>
      )}
    </section>
  );
}
