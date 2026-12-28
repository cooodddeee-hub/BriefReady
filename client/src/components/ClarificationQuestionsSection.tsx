import type {
  AnalyzeResponse,
  ClarificationCategory,
  QuestionsResponse,
  ClarificationQuestion,
  QuestionResolutionRecord,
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
import { PaperLoading } from "./PaperLoading";

interface ClarificationQuestionsSectionProps {
  analysis: AnalyzeResponse | null;
  questionsData: QuestionsResponse | null;
  isGenerating: boolean;
  questionsError: AnalysisErrorState | null;
  onGenerateQuestions: () => void;
  resolutions?: Record<string, QuestionResolutionRecord>;
  answerDrafts?: Record<string, string>;
  resolvingQuestionIds?: string[];
  answerErrors?: Record<string, string>;
  answersDisabled?: boolean;
  onAnswerDraftChange?: (questionId: string, value: string) => void;
  onSubmitAnswer?: (question: ClarificationQuestion) => void;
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
  resolutions = {},
  answerDrafts = {},
  resolvingQuestionIds = [],
  answerErrors = {},
  answersDisabled = false,
  onAnswerDraftChange = () => undefined,
  onSubmitAnswer = () => undefined,
}: ClarificationQuestionsSectionProps) {
  const requirementTitles = buildRequirementTitleMap(analysis);
  const questions = questionsData?.questions ?? [];
  const unansweredCount = questions.filter((question) => {
    const saved = resolutions[question.id];
    return !saved || saved.questionText !== question.question || saved.relatedRequirementId !== question.relatedRequirementId;
  }).length;

  return (
    <section
      aria-labelledby="clarification-questions-heading"
      data-tour="clarification-questions"
      className="brief-surface flex flex-col rounded-2xl p-5 sm:p-6"
      aria-busy={isGenerating}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <MessageSquareIcon className="h-4 w-4 text-[#B8C5A2]" />
            <h3
              id="clarification-questions-heading"
              tabIndex={-1}
              className="br-editorial-heading text-lg text-[#22251F]"
            >
              Clarification Questions
            </h3>
          </div>

          <span className="rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#53594F]">
            {questionsData
              ? `${questionsData.meta.totalQuestions} Questions`
              : analysis
                ? "Ready to Generate"
                : "Awaiting Analysis"}
          </span>
          {questionsData && questions.length > 0 && (
            <span role="status" className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-0.5 text-[11px] font-medium text-[#77391F]">
              {unansweredCount} unanswered
            </span>
          )}
        </div>

        {analysis && (
          <button
            type="button"
            onClick={onGenerateQuestions}
            disabled={isGenerating}
            className="br-primary-button inline-flex min-h-11 items-center gap-2 self-start rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer sm:self-auto"
          >
            {isGenerating ? (
              <>
                <LoaderIcon className="h-3.5 w-3.5 motion-safe:animate-spin" />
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
        <PaperLoading
          className="mt-4"
          title="Preparing clarification questions"
          detail="Organizing questions around the unresolved findings in this analysis."
        />
      )}

      {questionsError && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-[#CB8B7C] bg-[#F3DFD7] px-4 py-3 text-xs text-[#8F3D35] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#8F3D35]" />
            <span>{questionsError.message}</span>
          </div>

          {questionsError.retryable && (
            <button
              type="button"
              onClick={onGenerateQuestions}
              disabled={isGenerating}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#CB8B7C] bg-[#F3DFD7] px-3 py-1.5 text-xs font-semibold text-[#8F3D35] transition hover:bg-[#E8C2B6] disabled:opacity-50 cursor-pointer sm:self-auto"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      <div className="mt-4">
        {questions.length > 0 && (
          <p className="mb-3 text-[11px] text-[#53594F]">Answers are held in this browser session and are not saved across refreshes.</p>
        )}
        {!analysis ? (
          <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
            <p className="text-xs leading-relaxed text-[#53594F]">
              Analyze a client request first to generate targeted follow-up
              questions for unclear and missing scope items.
            </p>
          </div>
        ) : !questionsData ? (
          !isGenerating && (
            <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
              <p className="text-xs leading-relaxed text-[#53594F]">
                Click &ldquo;Generate Questions&rdquo; above to create a
                prioritized list of client-ready questions resolving unclear,
                missing, and flagged requirements.
              </p>
            </div>
          )
        ) : questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
            <p className="text-xs leading-relaxed text-[#53594F]">
              No clarification questions generated—all identified requirements
              were already clear.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((item, questionIndex) => {
              const relatedTitle = item.relatedRequirementId
                ? requirementTitles.get(item.relatedRequirementId)
                : undefined;

              return (
                <article
                  key={item.id}
                  className="brief-card-3d rounded-xl border border-[#D5CFC1] bg-[#FFFDF8] p-5 shadow-[0_2px_8px_rgba(34,37,31,0.035)] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PriorityBadge priority={item.priority} />
                      <span className="inline-flex items-center rounded-full border border-[#D66A3A]/35 bg-[#D66A3A]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#A54827]">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      {item.relatedRequirementId && (
                        <span className="inline-flex items-center rounded-full border border-[#D5CFC1] bg-[#FFFCF5] px-2.5 py-0.5 text-[11px] font-medium text-[#53594F]">
                          Related:{" "}
                          {relatedTitle
                            ? `${relatedTitle} (${item.relatedRequirementId})`
                            : item.relatedRequirementId}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-base font-semibold leading-snug text-[#22251F]">
                    {item.question}
                  </p>

                  <p className="text-sm leading-relaxed text-[#4C5148]">
                    <span className="font-medium text-[#22251F]/90">
                      Why this matters:
                    </span>{" "}
                    {item.whyItMatters}
                  </p>

                  {item.suggestedOptions && item.suggestedOptions.length > 0 && (
                    <div className="rounded-lg border border-[#D5CFC1] bg-[#F7F3EA] p-3.5">
                      <p className="text-xs font-medium text-[#4C5148]">
                        Suggested options to offer client (not client answers):
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.suggestedOptions.map((option) => (
                          <span
                            key={option}
                            className="inline-flex items-center rounded-md border border-[#B8C5A2]/25 bg-[#F3EFE6]/70 px-2.5 py-1 text-xs text-[#4C5148]"
                          >
                            {option}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const saved = resolutions[item.id];
                    const savedMatches = saved?.questionText === item.question && saved.relatedRequirementId === item.relatedRequirementId;
                    const isResolving = resolvingQuestionIds.includes(item.id);
                    const draft = answerDrafts[item.id] ?? (savedMatches ? saved.answer : "");
                    return (
                      <div
                        className="space-y-3 border-t border-[#D5CFC1] pt-4"
                        data-tour={questionIndex === 0 ? "requirement-resolution" : undefined}
                      >
                        {savedMatches && (
                          <div className="rounded-lg border border-[#B8C5A2] bg-[#EDF0E8] p-3 text-sm text-[#35402F]">
                            <p className="font-semibold">User-provided answer</p>
                            <p className="mt-1 whitespace-pre-wrap">{saved.answer}</p>
                            <div className="mt-2 flex flex-wrap gap-2 text-xs">
                              <span>Answer: {saved.answerStatus}</span>
                              <span>Resolution: {saved.resolutionStatus.replaceAll("_", " ")}</span>
                              <span>Disposition: {saved.disposition}</span>
                            </div>
                            <p className="mt-2 text-xs">Interpretation: {saved.interpretation}</p>
                            {saved.followUpQuestion && <p className="mt-1 text-xs">Still needed: {saved.followUpQuestion}</p>}
                            <p className="mt-2 text-[11px] font-medium">Source: user-provided answer. This is not original client request evidence.</p>
                          </div>
                        )}
                        <label htmlFor={`answer-${item.id}`} className="block text-xs font-semibold text-[#22251F]">
                          {savedMatches ? "Edit answer" : "Client answer"}
                        </label>
                        <textarea
                          id={`answer-${item.id}`}
                          maxLength={4000}
                          value={draft}
                          onChange={(event) => onAnswerDraftChange(item.id, event.target.value)}
                          disabled={answersDisabled || isResolving}
                          placeholder="Enter the answer received for this question…"
                          className="min-h-24 w-full rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-3 text-sm text-[#22251F] focus:border-[#D66A3A] focus:outline-2 focus:outline-offset-1 focus:outline-[#A54827] disabled:opacity-60"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#53594F]">{draft.length}/4000 characters · {savedMatches ? "Previously answered" : "Unanswered"}</span>
                          <button
                            type="button"
                            onClick={() => onSubmitAnswer(item)}
                            disabled={answersDisabled || isResolving || draft.trim().length === 0 || draft.length > 4000}
                            className="br-primary-button min-h-10 rounded-lg px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isResolving ? "Interpreting answer…" : savedMatches ? "Update answer" : "Submit answer"}
                          </button>
                        </div>
                        {answerErrors[item.id] && <p role="alert" className="text-xs text-[#8F3D35]">{answerErrors[item.id]}</p>}
                      </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
