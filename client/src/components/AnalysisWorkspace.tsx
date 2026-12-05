import type {
  AnalyzeResponse,
  ConfirmedRequirement,
  MissingRequirement,
  ProjectBrief,
  QuestionsResponse,
  UnclearRequirement,
  UnverifiedRequirement,
} from "@briefready/shared";
import { ClarificationQuestionsSection } from "./ClarificationQuestionsSection";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  HelpCircleIcon,
  LoaderIcon,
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
}

function QuotedRequirementCard({
  item,
  accent,
}: {
  item: ConfirmedRequirement | UnclearRequirement;
  accent: "confirmed" | "unclear";
}) {
  const cardBorder =
    accent === "confirmed" ? "border-emerald-200/80" : "border-amber-200/80";
  const quoteBorder =
    accent === "confirmed" ? "border-emerald-300" : "border-amber-300";

  return (
    <article
      className={`rounded-xl border ${cardBorder} bg-slate-50/60 p-4 space-y-2.5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
        <PriorityBadge priority={item.priority} />
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        {item.description}
      </p>

      <blockquote
        className={`border-l-2 ${quoteBorder} bg-white px-3 py-2 text-xs italic text-slate-700 rounded-r-lg`}
      >
        &ldquo;{item.evidence}&rdquo;
      </blockquote>

      <div className="flex items-center justify-between pt-0.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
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
    <article className="rounded-xl border border-rose-200/80 bg-slate-50/60 p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
        <PriorityBadge priority={item.priority} />
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        {item.description}
      </p>

      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
        Evidence: None (absent from original request)
      </div>

      <div className="pt-0.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700">
          <AlertCircleIcon className="h-3.5 w-3.5 text-rose-600" />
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
    <article className="rounded-xl border border-amber-300 bg-white p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
          <p className="text-[11px] font-medium text-slate-500">
            AI proposed classification:{" "}
            <span className="uppercase">{item.originalClassification}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={item.priority} />
          <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
            Unverified — Needs Review
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        {item.description}
      </p>

      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
        {item.evidence ? (
          <p className="italic">Returned quote: &ldquo;{item.evidence}&rdquo;</p>
        ) : (
          <p>Returned quote: None provided</p>
        )}
        <p className="mt-1 font-medium text-amber-900">{reasonText}</p>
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
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="analysis-workspace-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Analysis Workspace
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            AI-extracted requirements verified deterministically against the
            original client request.
          </p>
        </div>

        <span className="inline-flex items-center self-start rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 sm:self-auto">
          {statusPillText}
        </span>
      </div>

      {isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-4 text-sm text-indigo-950"
        >
          <LoaderIcon className="h-5 w-5 shrink-0 text-indigo-600 animate-spin" />
          <div>
            <p className="font-semibold">
              Analyzing client request and verifying evidence quotes...
            </p>
            <p className="mt-0.5 text-xs text-indigo-800">
              Checking confirmed, unclear, and missing requirements against the
              exact source text.
            </p>
          </div>
        </div>
      )}

      {/* Evidence Verification & Coverage Summary */}
      {analysis && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Evidence Verification Panel */}
          <section
            aria-labelledby="evidence-verification-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4 w-4 text-indigo-600" />
                <h3
                  id="evidence-verification-heading"
                  className="text-sm font-semibold text-slate-900"
                >
                  Evidence Verification
                </h3>
              </div>

              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  analysis.verification.requiresHumanReview
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                {analysis.verification.requiresHumanReview
                  ? "Human Review Required"
                  : "All Quotes Verified"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  Verified Findings
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                  {analysis.verification.verifiedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  Needs Human Review
                </p>
                <p
                  className={`mt-1 text-xl font-semibold tabular-nums ${
                    analysis.verification.unverifiedCount > 0
                      ? "text-amber-700"
                      : "text-slate-900"
                  }`}
                >
                  {analysis.verification.unverifiedCount}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              AI classifications are cross-checked against the submitted request.
              Only findings backed by exact verbatim quotes appear as confirmed or
              unclear.
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Model: {analysis.meta.model}
              {analyzedRequest
                ? ` • Source length: ${analyzedRequest.length.toLocaleString()} chars`
                : ""}
            </p>
          </section>

          {/* Coverage Summary Panel */}
          <section
            aria-labelledby="coverage-summary-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QuoteIcon className="h-4 w-4 text-indigo-600" />
                <h3
                  id="coverage-summary-heading"
                  className="text-sm font-semibold text-slate-900"
                >
                  Coverage Summary
                </h3>
              </div>

              {coverage ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isCoverageComplete
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {isCoverageComplete
                    ? "Complete Coverage"
                    : "Incomplete Coverage"}
                </span>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  Unavailable
                </span>
              )}
            </div>

            {coverage ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Total Clauses
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                      {coverage.totalClauses}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Covered
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">
                      {coverage.coveredClauses}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Uncovered
                    </p>
                    <p
                      className={`mt-1 text-lg font-semibold tabular-nums ${
                        coverage.uncoveredClauses.length > 0
                          ? "text-amber-700"
                          : "text-slate-900"
                      }`}
                    >
                      {coverage.uncoveredClauses.length}
                    </p>
                  </div>
                </div>

                {!isCoverageComplete ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
                  >
                    <p className="font-semibold text-amber-900">
                      Incomplete coverage detected — review these uncovered
                      request clauses:
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-amber-900">
                      {coverage.uncoveredClauses.map((clause) => (
                        <li key={clause}>{clause}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    All identified clauses in the client request are represented
                    by extracted findings.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Coverage diagnostics were not returned for this response.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Requirement Classifications */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Confirmed Requirements */}
        <section
          aria-labelledby="confirmed-requirements-heading"
          className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
              </span>
              <h3
                id="confirmed-requirements-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Confirmed Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              {analysis ? `${analysis.confirmed.length} Confirmed` : "Confirmed"}
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {analysis ? (
              analysis.confirmed.length > 0 ? (
                analysis.confirmed.map((item) => (
                  <QuotedRequirementCard
                    key={item.id}
                    item={item}
                    accent="confirmed"
                  />
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs leading-relaxed text-slate-500">
                    No verified confirmed requirements were extracted from this
                    request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs leading-relaxed text-slate-500">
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
          className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <HelpCircleIcon className="h-4 w-4 text-amber-600" />
              </span>
              <h3
                id="unclear-requirements-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Unclear Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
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
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs leading-relaxed text-slate-500">
                    No verified unclear requirements were extracted from this
                    request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs leading-relaxed text-slate-500">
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
          className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">
                <AlertCircleIcon className="h-4 w-4 text-rose-600" />
              </span>
              <h3
                id="missing-requirements-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Missing Requirements
              </h3>
            </div>
            <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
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
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs leading-relaxed text-slate-500">
                    No missing requirement gaps were reported for this request.
                  </p>
                </div>
              )
            ) : (
              <div className="flex h-full items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs leading-relaxed text-slate-500">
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
            ? "border-amber-300 bg-amber-50/60"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircleIcon
              className={`h-4 w-4 ${
                analysis && analysis.needsReview.length > 0
                  ? "text-amber-700"
                  : "text-slate-500"
              }`}
            />
            <h3
              id="needs-review-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Needs Human Review
            </h3>
          </div>

          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              analysis && analysis.needsReview.length > 0
                ? "border-amber-300 bg-amber-100 text-amber-900"
                : "border-slate-200 bg-slate-50 text-slate-600"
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
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs leading-relaxed text-slate-600">
                  No unverified findings. Every confirmed and unclear requirement
                  matched an exact quote from the original request.
                </p>
              </div>
            )
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs leading-relaxed text-slate-500">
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
      />
    </section>
  );
}
