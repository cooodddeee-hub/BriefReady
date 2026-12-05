import type {
  AnalyzeResponse,
  ClarificationCategory,
  QuestionsResponse,
} from "@briefready/shared";
import {
  AlertCircleIcon,
  LoaderIcon,
  MessageSquareIcon,
  RefreshIcon,
  SparklesIcon,
} from "./Icons";
import { PriorityBadge } from "./PriorityBadge";
import type { AnalysisErrorState } from "./RequestInputCard";

interface ClarificationQuestionsSectionProps {
  analysis: AnalyzeResponse | null;
  questionsData: QuestionsResponse | null;
  isGenerating: boolean;
  questionsError: AnalysisErrorState | null;
  onGenerateQuestions: () => void;
}

const CATEGORY_LABELS: Record<ClarificationCategory, string> = {
  scope: "Scope",
  timeline: "Timeline",
  budget: "Budget",
  functionality: "Functionality",
  design: "Design",
  technical: "Technical",
  content: "Content",
  general: "General",
};

function buildRequirementTitleMap(
  analysis: AnalyzeResponse | null,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!analysis) {
    return map;
  }
  for (const item of [
    ...analysis.unclear,
    ...analysis.missing,
    ...analysis.needsReview,
  ]) {
    map.set(item.id, item.title);
  }
  return map;
}

export function ClarificationQuestionsSection({
  analysis,
  questionsData,
  isGenerating,
  questionsError,
  onGenerateQuestions,
}: ClarificationQuestionsSectionProps) {
  const requirementTitles = buildRequirementTitleMap(analysis);
  const questions = questionsData?.questions ?? [];

  return (
    <section
      aria-labelledby="clarification-questions-heading"
      className="brief-surface flex flex-col rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <MessageSquareIcon className="h-4 w-4 text-[#27C6D9]" />
            <h3
              id="clarification-questions-heading"
              className="text-sm font-semibold text-[#F5F7FF]"
            >
              Clarification Questions
            </h3>
          </div>

          <span className="rounded-full border border-white/15 bg-[#111A30] px-2.5 py-0.5 text-[11px] font-medium text-[#A6B1C9]">
            {questionsData
              ? `${questionsData.meta.totalQuestions} Questions`
              : analysis
                ? "Ready to Generate"
                : "Awaiting Analysis"}
          </span>
        </div>

        {analysis && (
          <button
            type="button"
            onClick={onGenerateQuestions}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r from-[#7657F6] to-[#5648DF] px-4 py-2 text-xs font-semibold text-[#F5F7FF] shadow-md shadow-[#7657F6]/25 ring-1 ring-white/15 transition hover:from-[#8366FA] hover:to-[#6557E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:self-auto"
          >
            {isGenerating ? (
              <>
                <LoaderIcon className="h-3.5 w-3.5 animate-spin" />
                <span>Generating Questions...</span>
              </>
            ) : (
              <>
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>
                  {questionsData ? "Regenerate Questions" : "Generate Questions"}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {isGenerating && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center gap-3 rounded-xl border border-[#7657F6]/35 bg-[#7657F6]/15 px-4 py-3 text-xs text-[#E1DCFF]"
        >
          <LoaderIcon className="h-4 w-4 shrink-0 text-[#27C6D9] animate-spin" />
          <span>
            Generating prioritized client clarification questions from unclear
            and missing findings...
          </span>
        </div>
      )}

      {questionsError && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{questionsError.message}</span>
          </div>

          {questionsError.retryable && (
            <button
              type="button"
              onClick={onGenerateQuestions}
              disabled={isGenerating}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer sm:self-auto"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      <div className="mt-4">
        {!analysis ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#0B1020]/50 p-4">
            <p className="text-xs leading-relaxed text-[#A6B1C9]">
              Analyze a client request first to generate targeted follow-up
              questions for unclear and missing scope items.
            </p>
          </div>
        ) : !questionsData ? (
          !isGenerating && (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#0B1020]/50 p-4">
              <p className="text-xs leading-relaxed text-[#A6B1C9]">
                Click &ldquo;Generate Questions&rdquo; above to create a
                prioritized list of client-ready questions resolving unclear,
                missing, and flagged requirements.
              </p>
            </div>
          )
        ) : questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#0B1020]/50 p-4">
            <p className="text-xs leading-relaxed text-[#A6B1C9]">
              No clarification questions generated—all identified requirements
              were already clear.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((item) => {
              const relatedTitle = item.relatedRequirementId
                ? requirementTitles.get(item.relatedRequirementId)
                : undefined;

              return (
                <article
                  key={item.id}
                  className="brief-card-3d rounded-xl border border-white/12 bg-[#0E162B]/90 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PriorityBadge priority={item.priority} />
                      <span className="inline-flex items-center rounded-full border border-[#7657F6]/35 bg-[#7657F6]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#D8CFFF]">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      {item.relatedRequirementId && (
                        <span className="inline-flex items-center rounded-full border border-white/12 bg-[#151F38] px-2.5 py-0.5 text-[11px] font-medium text-[#A6B1C9]">
                          Related:{" "}
                          {relatedTitle
                            ? `${relatedTitle} (${item.relatedRequirementId})`
                            : item.relatedRequirementId}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-[#F5F7FF]">
                    {item.question}
                  </p>

                  <p className="text-xs leading-relaxed text-[#A6B1C9]">
                    <span className="font-medium text-[#F5F7FF]/90">
                      Why this matters:
                    </span>{" "}
                    {item.whyItMatters}
                  </p>

                  {item.suggestedOptions && item.suggestedOptions.length > 0 && (
                    <div className="rounded-lg border border-white/10 bg-[#151F38]/75 p-3">
                      <p className="text-[11px] font-medium text-[#A6B1C9]">
                        Suggested options to offer client (not client answers):
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.suggestedOptions.map((option) => (
                          <span
                            key={option}
                            className="inline-flex items-center rounded-md border border-[#27C6D9]/25 bg-[#0B1020]/70 px-2.5 py-1 text-xs text-[#E2F8FB]"
                          >
                            {option}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
