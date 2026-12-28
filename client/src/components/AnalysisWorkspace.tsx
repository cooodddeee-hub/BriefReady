import type {
  AnalyzeResponse,
  ConfirmedRequirement,
  MissingRequirement,
  ProjectBrief,
  QuestionsResponse,
  ClarificationQuestion,
  QuestionResolutionRecord,
  UnclearRequirement,
  UnverifiedRequirement,
} from "@briefready/shared";
import { ClarificationQuestionsSection } from "./ClarificationQuestionsSection";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  HelpCircleIcon,
  QuoteIcon,
  ShieldCheckIcon,
} from "./Icons";
import { PriorityBadge } from "./PriorityBadge";
import { ProjectBriefSection } from "./ProjectBriefSection";
import type { AnalysisErrorState } from "./RequestInputCard";

interface AnalysisWorkspaceProps {
  analysis: AnalyzeResponse | null;
  analyzedRequest: string | null;
  isAnalyzing: boolean;
  analysisError: AnalysisErrorState | null;
  questionsData: QuestionsResponse | null;
  isGeneratingQuestions: boolean;
  questionsError: AnalysisErrorState | null;
  onGenerateQuestions: () => void;
  resolutions?: Record<string, QuestionResolutionRecord>;
  answerDrafts?: Record<string, string>;
  resolvingQuestionIds?: string[];
  answerErrors?: Record<string, string>;
  answersDisabled?: boolean;
  onAnswerDraftChange?: (questionId: string, value: string) => void;
  onSubmitAnswer?: (question: ClarificationQuestion) => void;
  generatedBrief: ProjectBrief | null;
  editedBrief: ProjectBrief | null;
  hasUserEditedBrief: boolean;
  briefModel: string | null;
  isGeneratingBrief: boolean;
  briefError: AnalysisErrorState | null;
  pendingRegenerateBriefConfirm: boolean;
  onGenerateBrief: () => void;
  onConfirmRegenerateBrief: () => void;
  onCancelRegenerateBrief: () => void;
  onUpdateBrief: (nextBrief: ProjectBrief) => void;
  onRestoreGeneratedBrief: () => void;
  resolutionsAreStale?: boolean;
}

function QuotedRequirementCard({
  item,
  accent,
  evidenceTourTarget,
}: {
  item: ConfirmedRequirement | UnclearRequirement;
  accent: "confirmed" | "unclear";
  evidenceTourTarget?: boolean;
}) {
  const cardBorder =
    accent === "confirmed"
      ? "border-[#A9B996] hover:border-[#879A75]"
      : "border-[#D99B78] hover:border-[#A54827]";
  const quoteBorder =
    accent === "confirmed" ? "border-[#53664A]" : "border-[#D99B78]";

  return (
    <article
      id={`finding-${item.id}`}
      tabIndex={-1}
      className={`brief-card-3d rounded-xl border ${cardBorder} bg-[#FFFCF5]/90 p-4 space-y-2.5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-[#22251F]">{item.title}</h4>
        <PriorityBadge priority={item.priority} />
      </div>

      <p className="text-xs leading-relaxed text-[#53594F]">
        {item.description}
      </p>

      <blockquote
        data-tour={evidenceTourTarget ? "evidence-quote" : undefined}
        className={`border-l-2 ${quoteBorder} bg-[#FFFCF5]/85 px-3 py-2 text-xs italic text-[#4C5148] rounded-r-lg`}
      >
        &ldquo;{item.evidence}&rdquo;
      </blockquote>

      <div className="flex items-center justify-between pt-0.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#53664A]">
          <CheckCircleIcon className="h-3.5 w-3.5 text-[#53664A]" />
          <span>
            {item.verified ? "Verified quote" : "Unverified"}
          </span>
        </span>
      </div>
    </article>
  );
}

function MissingRequirementCard({ item }: { item: MissingRequirement }) {
  return (
    <article id={`finding-${item.id}`} tabIndex={-1} className="brief-card-3d rounded-xl border border-[#CB8B7C] bg-[#FFFCF5]/90 p-4 space-y-2.5 hover:border-[#A96356]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-[#22251F]">{item.title}</h4>
        <PriorityBadge priority={item.priority} />
      </div>

      <p className="text-xs leading-relaxed text-[#53594F]">
        {item.description}
      </p>

      <div className="rounded-lg border border-[#D5CFC1] bg-[#FFFCF5]/75 px-3 py-2 text-xs text-[#53594F]">
        Evidence: None (absent from original request)
      </div>

      <div className="pt-0.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8F3D35]">
          <AlertCircleIcon className="h-3.5 w-3.5 text-[#8F3D35]" />
          <span>Missing from request</span>
        </span>
      </div>
    </article>
  );
}

function UnverifiedReviewCard({ item }: { item: UnverifiedRequirement }) {
  const reasonText =
    item.verificationIssue === "missing_evidence"
      ? "Flagged for human review: the AI did not provide a supporting quote from the original request, so this finding cannot be marked as verified."
      : "Flagged for human review: the quoted text could not be matched verbatim in the original request, so this finding was excluded from verified requirements.";

  return (
    <article id={`finding-${item.id}`} tabIndex={-1} className="rounded-xl border border-[#D99B78] bg-[#FFFCF5]/95 p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-[#22251F]">{item.title}</h4>
          <p className="text-[11px] font-medium text-[#53594F]">
            AI proposed classification:{" "}
            <span className="uppercase text-[#22251F]">
              {item.originalClassification}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={item.priority} />
          <span className="inline-flex items-center rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-0.5 text-[11px] font-semibold text-[#77391F]">
            Unverified — Needs Review
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[#53594F]">
        {item.description}
      </p>

      <div className="rounded-lg border border-[#D99B78] bg-[#F5E5D9] px-3 py-2.5 text-xs text-[#77391F]">
        {item.evidence ? (
          <p className="italic">Returned quote: &ldquo;{item.evidence}&rdquo;</p>
        ) : (
          <p>Returned quote: None provided</p>
        )}
        <p className="mt-1 font-medium text-[#77391F]">{reasonText}</p>
      </div>
    </article>
  );
}

export function AnalysisWorkspace({
  analysis,
  analyzedRequest,
  isAnalyzing,
  analysisError,
  questionsData,
  isGeneratingQuestions,
  questionsError,
  onGenerateQuestions,
  resolutions = {},
  answerDrafts = {},
  resolvingQuestionIds = [],
  answerErrors = {},
  answersDisabled = false,
  onAnswerDraftChange = () => undefined,
  onSubmitAnswer = () => undefined,
  generatedBrief,
  editedBrief,
  hasUserEditedBrief,
  briefModel,
  isGeneratingBrief,
  briefError,
  pendingRegenerateBriefConfirm,
  onGenerateBrief,
  onConfirmRegenerateBrief,
  onCancelRegenerateBrief,
  onUpdateBrief,
  onRestoreGeneratedBrief,
  resolutionsAreStale = false,
}: AnalysisWorkspaceProps) {
  const statusPillText = isAnalyzing
    ? "Analyzing request..."
    : analysisError
      ? "Analysis failed — retry above"
      : analysis
        ? analysis.verification.requiresHumanReview
          ? "Analyzed — human review required"
          : "Analyzed & evidence verified"
        : "Awaiting request analysis";

  const coverage = analysis?.coverage;
  const isCoverageComplete = Boolean(
    coverage &&
      coverage.completeCoverage &&
      coverage.uncoveredClauses.length === 0,
  );

  return (
    <section
      id="analysis"
      aria-labelledby="analysis-workspace-heading"
      className="scroll-mt-24 space-y-5"
      aria-busy={isAnalyzing}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#53664A]">
            Deterministic Verification
          </span>
          <h2
            id="analysis-workspace-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-[#22251F]"
          >
            Analysis Workspace
          </h2>
          <p className="mt-0.5 text-sm text-[#53594F]">
            AI-extracted requirements verified deterministically against the
            original client request.
          </p>
        </div>

        <span className="inline-flex items-center self-start rounded-full border border-[#D5CFC1] bg-[#FFFCF5] px-3 py-1 text-xs font-medium text-[#53594F] sm:self-auto">
          {statusPillText}
        </span>
      </div>

      {/* Evidence Verification & Coverage Summary */}
      {analysis && (
      <div className="grid gap-4 lg:grid-cols-2">
          {/* Evidence Verification Panel */}
          <section
            aria-labelledby="evidence-verification-heading"
            className="brief-surface rounded-2xl p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4 w-4 text-[#B8C5A2]" />
                <h3
                  id="evidence-verification-heading"
                  className="text-sm font-semibold text-[#22251F]"
                >
                  Evidence Verification
                </h3>
              </div>

              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  analysis.verification.requiresHumanReview
                    ? "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]"
                    : "border-[#A9B996] bg-[#E5EBDD] text-[#42553A]"
                }`}
              >
                {analysis.verification.requiresHumanReview
                  ? "Human Review Required"
                  : "All Quotes Verified"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/80 p-3">
                <p className="text-[11px] font-medium text-[#53594F]">
                  Verified Findings
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[#22251F]">
                  {analysis.verification.verifiedCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/80 p-3">
                <p className="text-[11px] font-medium text-[#53594F]">
                  Needs Human Review
                </p>
                <p
                  className={`mt-1 text-xl font-semibold tabular-nums ${
                    analysis.verification.unverifiedCount > 0
                      ? "text-[#77391F]"
                      : "text-[#22251F]"
                  }`}
                >
                  {analysis.verification.unverifiedCount}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#53594F]">
              AI classifications are cross-checked against the submitted request.
              Only findings backed by exact verbatim quotes appear as confirmed or
              unclear.
            </p>
            <p className="mt-1.5 text-[11px] text-[#53594F]/75">
              Model: {analysis.meta.model}
              {analyzedRequest
                ? ` • Source length: ${analyzedRequest.length.toLocaleString()} chars`
                : ""}
            </p>
          </section>

          {/* Coverage Summary Panel */}
          <section
            aria-labelledby="coverage-summary-heading"
            className="brief-surface rounded-2xl p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QuoteIcon className="h-4 w-4 text-[#D66A3A]" />
                <h3
                  id="coverage-summary-heading"
                  className="text-sm font-semibold text-[#22251F]"
                >
                  Coverage Summary
                </h3>
              </div>

              {coverage ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isCoverageComplete
                      ? "border-[#A9B996] bg-[#E5EBDD] text-[#42553A]"
                      : "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]"
                  }`}
                >
                  {isCoverageComplete
                    ? "Complete Coverage"
                    : "Incomplete Coverage"}
                </span>
              ) : (
                <span className="rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#53594F]">
                  Unavailable
                </span>
              )}
            </div>

            {coverage ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/80 p-3">
                    <p className="text-[11px] font-medium text-[#53594F]">
                      Total Clauses
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[#22251F]">
                      {coverage.totalClauses}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/80 p-3">
                    <p className="text-[11px] font-medium text-[#53594F]">
                      Covered
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[#53664A]">
                      {coverage.coveredClauses}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/80 p-3">
                    <p className="text-[11px] font-medium text-[#53594F]">
                      Uncovered
                    </p>
                    <p
                      className={`mt-1 text-lg font-semibold tabular-nums ${
                        coverage.uncoveredClauses.length > 0
                          ? "text-[#77391F]"
                          : "text-[#22251F]"
                      }`}
                    >
                      {coverage.uncoveredClauses.length}
                    </p>
                  </div>
                </div>

                {!isCoverageComplete ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#D99B78] bg-[#F5E5D9] p-3.5 text-xs text-[#77391F]"
                  >
                    <p className="font-semibold text-[#77391F]">
                      Incomplete coverage detected — review these uncovered
                      request clauses:
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#77391F]/90">
                      {coverage.uncoveredClauses.map((clause) => (
                        <li key={clause}>{clause}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs text-[#53594F]">
                    All identified clauses in the client request are represented
                    by extracted findings.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-4 text-xs text-[#53594F]">
                Coverage diagnostics were not returned for this response.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Requirement Classifications */}
      <div
        className="grid gap-4 lg:grid-cols-3"
        data-tour={analysis ? "requirement-categories" : undefined}
      >
        {/* Confirmed Requirements */}
        <section
          aria-labelledby="confirmed-requirements-heading"
          data-tour="confirmed-requirements"
          className="brief-surface flex flex-col rounded-2xl p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <CheckCircleIcon className="h-4 w-4 text-[#53664A]" />
              </span>
              <h3
                id="confirmed-requirements-heading"
                className="text-sm font-semibold text-[#22251F]"
              >
                Confirmed Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-[#A9B996] bg-[#E5EBDD] px-2.5 py-0.5 text-[11px] font-medium text-[#42553A]">
              {analysis ? `${analysis.confirmed.length} Confirmed` : "Confirmed"}
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {analysis ? (
              analysis.confirmed.length > 0 ? (
                analysis.confirmed.map((item, index) => (
                  <QuotedRequirementCard
                    key={item.id}
                    item={item}
                    accent="confirmed"
                    evidenceTourTarget={index === 0}
                  />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                  <p className="text-xs leading-relaxed text-[#53594F]">
                    No verified confirmed requirements were extracted from this
                    request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                <p className="text-xs leading-relaxed text-[#53594F]">
                  Explicitly stated deliverables backed by exact source quotes
                  will be listed here after analysis.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Unclear Requirements */}
        <section
          aria-labelledby="unclear-requirements-heading"
          data-tour={analysis ? "unclear-requirements" : undefined}
          className="brief-surface flex flex-col rounded-2xl p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <HelpCircleIcon className="h-4 w-4 text-[#77391F]" />
              </span>
              <h3
                id="unclear-requirements-heading"
                className="text-sm font-semibold text-[#22251F]"
              >
                Unclear Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-0.5 text-[11px] font-medium text-[#77391F]">
              {analysis ? `${analysis.unclear.length} Unclear` : "Unclear"}
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {analysis ? (
              analysis.unclear.length > 0 ? (
                analysis.unclear.map((item) => (
                  <QuotedRequirementCard
                    key={item.id}
                    item={item}
                    accent="unclear"
                  />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                  <p className="text-xs leading-relaxed text-[#53594F]">
                    No verified unclear requirements were extracted from this
                    request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                <p className="text-xs leading-relaxed text-[#53594F]">
                  Vague phrases, subjective goals, and conditional or future
                  requests will appear here.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Missing Requirements */}
        <section
          aria-labelledby="missing-requirements-heading"
          data-tour={analysis ? "missing-requirements" : undefined}
          className="brief-surface flex flex-col rounded-2xl p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <AlertCircleIcon className="h-4 w-4 text-[#8F3D35]" />
              </span>
              <h3
                id="missing-requirements-heading"
                className="text-sm font-semibold text-[#22251F]"
              >
                Missing Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-[#CB8B7C] bg-[#F3DFD7] px-2.5 py-0.5 text-[11px] font-medium text-[#8F3D35]">
              {analysis ? `${analysis.missing.length} Missing` : "Missing"}
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {analysis ? (
              analysis.missing.length > 0 ? (
                analysis.missing.map((item) => (
                  <MissingRequirementCard key={item.id} item={item} />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                  <p className="text-xs leading-relaxed text-[#53594F]">
                    No missing requirement gaps were reported for this request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                <p className="text-xs leading-relaxed text-[#53594F]">
                  Essential technical, timeline, or operational details absent
                  from the request will appear here.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Needs Human Review */}
      <section
        aria-labelledby="needs-review-heading"
        className={`rounded-2xl border p-5 ${
          analysis && analysis.needsReview.length > 0
            ? "border-[#D99B78] bg-[#F5E5D9]"
            : "brief-surface"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircleIcon
              className={`h-4 w-4 ${
                analysis && analysis.needsReview.length > 0
                  ? "text-[#77391F]"
                  : "text-[#53594F]"
              }`}
            />
            <h3
              id="needs-review-heading"
              className="text-sm font-semibold text-[#22251F]"
            >
              Needs Human Review
            </h3>
          </div>

          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              analysis && analysis.needsReview.length > 0
                ? "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]"
                : "border-[#D5CFC1] bg-[#F3EFE6] text-[#53594F]"
            }`}
          >
            {analysis
              ? `${analysis.needsReview.length} Flagged`
              : "Verification Gate"}
          </span>
        </div>

        <div className="mt-4">
          {analysis ? (
            analysis.needsReview.length > 0 ? (
              <div className="space-y-3">
                {analysis.needsReview.map((item) => (
                  <UnverifiedReviewCard key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
                <p className="text-xs leading-relaxed text-[#53594F]">
                  No unverified findings. Every confirmed and unclear requirement
                  matched an exact quote from the original request.
                </p>
              </div>
            )
          ) : (
            <div className="rounded-xl border border-dashed border-[#D5CFC1] bg-[#F3EFE6]/50 p-4">
              <p className="text-xs leading-relaxed text-[#53594F]">
                Any AI-classified item missing a verbatim source quote will be
                isolated here for human review rather than marked as verified.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Clarification Questions */}
      <ClarificationQuestionsSection
        analysis={analysis}
        questionsData={questionsData}
        isGenerating={isGeneratingQuestions}
        questionsError={questionsError}
        onGenerateQuestions={onGenerateQuestions}
        resolutions={resolutions}
        answerDrafts={answerDrafts}
        resolvingQuestionIds={resolvingQuestionIds}
        answerErrors={answerErrors}
        answersDisabled={answersDisabled}
        onAnswerDraftChange={onAnswerDraftChange}
        onSubmitAnswer={onSubmitAnswer}
      />

      {/* Editable Project Brief */}
      <ProjectBriefSection
        analysis={analysis}
        hasGeneratedQuestions={Boolean(questionsData)}
        generatedBrief={generatedBrief}
        editedBrief={editedBrief}
        hasUserEditedBrief={hasUserEditedBrief}
        briefModel={briefModel}
        isGenerating={isGeneratingBrief}
        briefError={briefError}
        pendingRegenerateConfirm={pendingRegenerateBriefConfirm}
        onGenerateBrief={onGenerateBrief}
        onConfirmRegenerate={onConfirmRegenerateBrief}
        onCancelRegenerate={onCancelRegenerateBrief}
        onUpdateBrief={onUpdateBrief}
        onRestoreGenerated={onRestoreGeneratedBrief}
        resolutionsAreStale={resolutionsAreStale}
      />
    </section>
  );
}
