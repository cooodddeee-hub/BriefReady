import { useMemo, useState } from "react";
import {
  PROJECT_TYPE_OPTIONS,
  assessProjectReadiness,
  collectReadinessFindings,
  type AnalyzeResponse,
  type DecisionReviewStatus,
  type MultiSourceAnalyzeResponse,
  type ProjectType,
  type QuestionsResponse,
} from "@briefready/shared";
import { AlertCircleIcon, CheckCircleIcon, ClipboardListIcon, HelpCircleIcon } from "./Icons";

interface ProjectReadinessSectionProps {
  analysis: AnalyzeResponse | null;
  multiSourceAnalysis: MultiSourceAnalyzeResponse | null;
  questionsData: QuestionsResponse | null;
  isGeneratingQuestions: boolean;
  onGenerateQuestions: () => void;
  onNavigateToQuestions: (questionId?: string) => void;
  onNavigateToFinding: (findingId: string, sourceId: string | null) => void;
}

type EvidenceMode = "single" | "multi";

const EVIDENCE_LABELS = {
  evidence_identified: "Evidence identified",
  partially_specified: "Partially specified",
  needs_clarification: "Needs clarification",
  not_identified: "Not identified in submitted sources",
} as const;

const REVIEW_LABELS: Record<DecisionReviewStatus, string> = {
  pending_review: "Pending review",
  confirmed_sufficiently_specified: "Confirmed sufficiently specified",
  confirmed_partially_specified: "Confirmed partially specified",
  needs_clarification: "Needs clarification",
  not_applicable: "Not applicable",
};

function evidenceStatusDescription(status: string): string {
  switch (status) {
    case "verified":
      return "Exact quote matched the original request. The finding's interpretation still needs human review.";
    case "context_matched":
      return "The returned quote matches the supplied source context. Semantic correctness is not verified.";
    case "partial_context":
      return "The quote is an exact substring within this source context. Semantic correctness is not verified.";
    case "unverified":
      return "The AI returned this quote, but it was not verified against the source. It is not supporting evidence.";
    default:
      return "No source quote was provided for this finding.";
  }
}

function findRelatedQuestion(
  decision: { matchTerms: string[] },
  findingIds: ReadonlySet<string>,
  questions: QuestionsResponse["questions"],
) {
  const directlyRelated = questions.find(
    (question) => question.relatedRequirementId && findingIds.has(question.relatedRequirementId),
  );
  if (directlyRelated) return directlyRelated;
  const terms = decision.matchTerms.map((term) => term.toLocaleLowerCase());
  return questions.find((question) => {
    const questionText = question.question.normalize("NFKC").toLocaleLowerCase();
    return terms.some((term) => questionText.includes(term));
  });
}

export function ProjectReadinessSection({
  analysis,
  multiSourceAnalysis,
  questionsData,
  isGeneratingQuestions,
  onGenerateQuestions,
  onNavigateToQuestions,
  onNavigateToFinding,
}: ProjectReadinessSectionProps) {
  const [projectType, setProjectType] = useState<ProjectType | "">("");
  const [preferredEvidenceMode, setPreferredEvidenceMode] = useState<EvidenceMode>("single");
  const [reviewState, setReviewState] = useState<Record<string, DecisionReviewStatus>>({});
  const hasSingle = Boolean(analysis);
  const hasMulti = Boolean(multiSourceAnalysis);
  const mode: EvidenceMode = preferredEvidenceMode === "multi" && hasMulti
    ? "multi"
    : hasSingle
      ? "single"
      : "multi";
  const activeAnalysis = mode === "multi" ? multiSourceAnalysis : analysis;
  const contextKey = activeAnalysis ? `${mode}:${activeAnalysis.meta.analyzedAt}` : "no-analysis";
  const reviewKey = projectType ? `${contextKey}:${projectType}` : "";
  const findings = useMemo(() => {
    if (!activeAnalysis) return [];
    return mode === "multi"
      ? collectReadinessFindings({ kind: "multi", analysis: activeAnalysis as MultiSourceAnalyzeResponse })
      : collectReadinessFindings({ kind: "single", analysis: activeAnalysis as AnalyzeResponse });
  }, [activeAnalysis, mode]);
  const reviewsForProject = useMemo(() => {
    if (!projectType || !reviewKey) return {};
    const prefix = `${reviewKey}:`;
    return Object.fromEntries(
      Object.entries(reviewState)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [key.slice(prefix.length), value]),
    );
  }, [projectType, reviewKey, reviewState]);
  const summary = projectType
    ? assessProjectReadiness(projectType, findings, reviewsForProject)
    : null;

  function updateReview(decisionId: string, nextStatus: DecisionReviewStatus) {
    if (!reviewKey) return;
    setReviewState((current) => ({ ...current, [`${reviewKey}:${decisionId}`]: nextStatus }));
  }

  const systemCounts = summary ? {
    evidence_identified: summary.decisions.filter((item) => item.evidenceAssessment === "evidence_identified").length,
    partially_specified: summary.decisions.filter((item) => item.evidenceAssessment === "partially_specified").length,
    needs_clarification: summary.decisions.filter((item) => item.evidenceAssessment === "needs_clarification").length,
    not_identified: summary.decisions.filter((item) => item.evidenceAssessment === "not_identified").length,
  } : null;

  const priorityDecisions = summary?.decisions
    .filter((item) => item.reviewStatus === "pending_review" || item.reviewStatus === "needs_clarification" || item.evidenceAssessment === "needs_clarification" || item.evidenceAssessment === "not_identified")
    .sort((left, right) => {
      const rank = (item: typeof left) => {
        if (item.reviewStatus === "needs_clarification" || item.evidenceAssessment === "needs_clarification") return 0;
        if (item.evidenceAssessment === "not_identified") return item.decision.priority === "high" ? 1 : item.decision.priority === "medium" ? 2 : 3;
        return item.decision.priority === "high" ? 2 : item.decision.priority === "medium" ? 3 : 4;
      };
      return rank(left) - rank(right);
    })
    .slice(0, 5) ?? [];

  return (
    <section
      id="project-readiness"
      data-tour="project-readiness"
      aria-labelledby="project-readiness-heading"
      className="brief-surface scroll-mt-24 space-y-5 rounded-2xl p-5 sm:p-6"
    >
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D66A3A]/25 bg-[#F5E5D9] text-[#A54827]">
            <ClipboardListIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8A4B31]">Project planning review</p>
            <h2 id="project-readiness-heading" className="br-editorial-heading mt-1 text-2xl text-[#22251F] sm:text-3xl">Project Readiness</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[#53594F]">
              Review important project decisions and see what still needs a conversation. This score measures reviewed specification coverage; it does not predict project success.
            </p>
          </div>
        </div>
        <label className="grid w-full gap-1.5 text-sm font-semibold text-[#22251F] sm:max-w-xs">
          Project type <span className="font-normal text-[#53594F]">Choose explicitly; BriefReady will not infer it.</span>
          <select
            aria-label="Project type"
            value={projectType}
            onChange={(event) => setProjectType(event.target.value as ProjectType | "")}
            className="min-h-11 w-full rounded-xl border border-[#C9BCA9] bg-[#FFFCF5] px-3 text-sm text-[#22251F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
          >
            <option value="">Select a project type…</option>
            {PROJECT_TYPE_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
      </header>

      <p className="rounded-lg border border-[#D5CFC1] bg-[#FFFCF5]/70 px-3 py-2 text-xs leading-relaxed text-[#53594F]">
        Readiness review selections are held in this browser session and may not survive a refresh. They do not change your original analysis or clarification answers.
      </p>

      {hasSingle && hasMulti && (
        <fieldset className="flex flex-wrap gap-2 border-t border-[#D5CFC1] pt-4">
          <legend className="mb-2 text-xs font-semibold text-[#53594F]">Evidence source for this readiness view</legend>
          {(["single", "multi"] as const).map((value) => (
            <label key={value} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#A54827] ${mode === value ? "border-[#A54827] bg-[#F5E5D9] text-[#77391F]" : "border-[#D5CFC1] bg-[#FFFCF5] text-[#53594F]"}`}>
              <input type="radio" name="readiness-evidence-mode" checked={mode === value} onChange={() => setPreferredEvidenceMode(value)} />
              {value === "single" ? "Single request" : "Multiple sources"}
            </label>
          ))}
        </fieldset>
      )}

      {!projectType ? (
        <div className="rounded-xl border border-dashed border-[#C9BCA9] bg-[#FFFCF5]/70 p-4 text-sm leading-relaxed text-[#53594F]">
          Select a project type to load a relevant decision map. Existing analysis and clarification answers are not changed by this selection.
        </div>
      ) : !summary ? (
        <div className="rounded-xl border border-dashed border-[#C9BCA9] bg-[#FFFCF5]/70 p-4 text-sm leading-relaxed text-[#53594F]">
          Run a single-request or multi-source analysis to compare its findings with the {PROJECT_TYPE_OPTIONS.find((option) => option.id === projectType)?.label} decision map. No decisions are assumed before analysis.
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#C9BCA9] bg-[#FFFCF5] p-4 sm:col-span-2 xl:col-span-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#53594F]">Readiness score</p>
              <p className="mt-1 text-4xl font-semibold tabular-nums text-[#22251F]">{summary.score === null ? "—" : `${summary.score}%`}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#53594F]">
                {summary.isProvisional ? "Provisional — pending decisions count as zero points." : "Review states are complete for the current decision map."}
              </p>
            </div>
            <SummaryCard label="Human-reviewed" value={`${summary.reviewedDecisionCount} / ${summary.decisions.length - summary.notApplicableDecisionCount}`} detail="decision areas" />
            <SummaryCard label="Outstanding" value={String(summary.pendingDecisionCount + summary.decisions.filter((item) => item.reviewStatus === "needs_clarification").length)} detail="pending or needing clarification" />
            <SummaryCard label="Not applicable" value={String(summary.notApplicableDecisionCount)} detail="explicitly excluded from denominator" />
          </div>

          <div className="rounded-xl border border-[#D5CFC1] bg-[#F3EFE6]/70 p-4">
            <p className="text-sm font-semibold text-[#22251F]">How the score is calculated</p>
            <p className="mt-1 text-sm leading-relaxed text-[#53594F]">
              (1 point for each human-confirmed sufficiently specified decision + 0.5 for each human-confirmed partially specified decision) ÷ applicable decision areas × 100, rounded to the nearest whole percent. Pending, clarification-needed, and not-identified areas earn zero. Only an explicit “Not applicable” review leaves the denominator.
            </p>
            <p className="mt-2 text-xs font-medium text-[#77391F]">
              {summary.score === null ? "All decision areas are explicitly not applicable; there is no score denominator." : `${summary.pointsEarned} points ÷ ${summary.applicableDecisionCount} applicable areas = ${summary.score}%.`}
            </p>
          </div>

          <section aria-labelledby="readiness-evidence-summary" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="readiness-evidence-summary" className="text-base font-semibold text-[#22251F]">Decision coverage from analysis</h3>
              <span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-3 py-1 text-xs font-semibold text-[#77391F]">Candidate mapping · human review required</span>
            </div>
            <p className="text-xs leading-relaxed text-[#53594F]">Decision maps use conservative term matching against finding labels, descriptions, and returned quotes. A match is only a candidate association—not proof that the requirement is semantically correct or complete. No matched finding means “not identified in submitted sources,” not proof that the client has no such requirement.</p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries(systemCounts ?? {}).map(([key, value]) => (
                <div key={key} className="rounded-lg border border-[#D5CFC1] bg-[#FFFCF5] px-3 py-2">
                  <p className="text-xs text-[#53594F]">{EVIDENCE_LABELS[key as keyof typeof EVIDENCE_LABELS]}</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#22251F]">{value}</p>
                </div>
              ))}
            </div>
          </section>

          {priorityDecisions.length > 0 && (
            <section aria-labelledby="readiness-priority-heading" className="rounded-xl border border-[#D99B78] bg-[#F5E5D9]/55 p-4">
              <h3 id="readiness-priority-heading" className="flex items-center gap-2 text-base font-semibold text-[#77391F]"><AlertCircleIcon className="h-4 w-4" />Clarify or review next</h3>
              <ul className="mt-3 grid gap-2 md:grid-cols-2">
                {priorityDecisions.map((item) => {
                  const findingIds = new Set(item.evidenceReferences.map((reference) => reference.findingId));
                  const relatedQuestion = findRelatedQuestion(item.decision, findingIds, questionsData?.questions ?? []);
                  const reason = item.evidenceAssessment === "needs_clarification"
                    ? "Analysis contains a missing, unverified, or conflicting proposal. Review it with a person."
                    : item.evidenceAssessment === "not_identified"
                      ? "No related finding was located. This is not proof that the decision is absent."
                      : item.evidenceAssessment === "partially_specified"
                        ? "A finding was proposed as unclear; check what detail is still needed."
                        : "This decision is still pending human review.";
                  return (
                    <li key={item.decision.id} className="rounded-lg border border-[#D99B78]/60 bg-[#FFFCF5] p-3">
                      <p className="text-sm font-semibold text-[#22251F]">{item.decision.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#53594F]">{reason}</p>
                      {questionsData ? (
                        <button type="button" onClick={() => onNavigateToQuestions(relatedQuestion?.id)} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#8A3F24] underline decoration-[#D66A3A]/60 underline-offset-2 hover:text-[#612B19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]">
                          <HelpCircleIcon className="h-3.5 w-3.5" />{relatedQuestion ? "Open related clarification" : "Review clarification questions"}
                        </button>
                      ) : activeAnalysis && mode === "single" ? (
                        <button type="button" onClick={onGenerateQuestions} disabled={isGeneratingQuestions} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#8A3F24] underline decoration-[#D66A3A]/60 underline-offset-2 hover:text-[#612B19] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:opacity-60">
                          <HelpCircleIcon className="h-3.5 w-3.5" />{isGeneratingQuestions ? "Generating questions…" : "Generate clarification questions"}
                        </button>
                      ) : mode === "multi" && !questionsData ? (
                        <p className="mt-2 text-xs leading-relaxed text-[#77391F]">Question generation is available from the single-request analysis flow. This multi-source decision remains visible for manual review.</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-labelledby="decision-checklist-heading" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#D5CFC1] pb-3">
              <div>
                <h3 id="decision-checklist-heading" className="text-base font-semibold text-[#22251F]">{PROJECT_TYPE_OPTIONS.find((option) => option.id === projectType)?.label} decisions</h3>
                <p className="mt-1 text-xs text-[#53594F]">System evidence and your review choice are shown separately. All review selections are held in this browser session only.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#53664A]"><CheckCircleIcon className="h-4 w-4" />{summary.reviewedDecisionCount} reviewed</span>
            </div>

            <div className="grid gap-3 xl:grid-cols-2">
              {summary.decisions.map((item) => {
                return (
                  <article key={item.decision.id} aria-labelledby={`readiness-${item.decision.id}-heading`} className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5]/90 p-4 shadow-[0_2px_8px_rgba(34,37,31,0.035)]">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 id={`readiness-${item.decision.id}-heading`} className="text-sm font-semibold text-[#22251F]">{item.decision.title}</h4>
                          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${item.decision.priority === "high" ? "border-[#D99B78] bg-[#F5E5D9] text-[#77391F]" : "border-[#D5CFC1] bg-[#F3EFE6] text-[#53594F]"}`}>{item.decision.priority} priority</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#53594F]">{item.decision.description}</p>
                      </div>
                      <label className="grid shrink-0 gap-1 text-xs font-semibold text-[#22251F] sm:w-64">
                        Human review
                        <select value={item.reviewStatus} onChange={(event) => updateReview(item.decision.id, event.target.value as DecisionReviewStatus)} aria-label={`Human review for ${item.decision.title}`} className="min-h-10 w-full rounded-lg border border-[#C9BCA9] bg-white px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]">
                          <option value="pending_review">Pending review</option>
                          <option value="confirmed_sufficiently_specified">Confirmed sufficiently specified</option>
                          <option value="confirmed_partially_specified">Confirmed partially specified</option>
                          <option value="needs_clarification">Needs clarification</option>
                          <option value="not_applicable">Not applicable (explicit decision)</option>
                        </select>
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2.5 py-1 text-xs font-medium text-[#3F463B]">System: {EVIDENCE_LABELS[item.evidenceAssessment]}</span>
                      <span className="inline-flex items-center rounded-full border border-[#D5CFC1] bg-white px-2.5 py-1 text-xs font-medium text-[#3F463B]">Review: {REVIEW_LABELS[item.reviewStatus]}</span>
                    </div>
                    {item.evidenceReferences.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {item.evidenceReferences.map((reference) => (
                          <div key={`${reference.sourceId ?? "single"}:${reference.findingId}`} className="rounded-lg border border-[#D5CFC1] bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[#22251F]">{reference.findingTitle}</p>
                              <span className="rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2 py-0.5 text-[10px] font-semibold text-[#53594F]">AI proposal: {reference.proposedClassification}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#53594F]">Source: {reference.sourceLabel}{reference.sourceId ? ` · ${reference.sourceId}` : ""} · Finding: {reference.findingId}</p>
                            <button type="button" onClick={() => onNavigateToFinding(reference.findingId, reference.sourceId)} className="mt-1 inline-flex min-h-8 items-center rounded-md px-1 text-[11px] font-semibold text-[#8A3F24] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]">View finding in analysis</button>
                            {reference.evidence ? (
                              <blockquote className={`mt-2 border-l-2 px-3 py-2 text-xs leading-relaxed ${reference.evidenceStatus === "unverified" ? "border-[#CB8B7C] bg-[#F3DFD7] text-[#77391F]" : "border-[#B8C5A2] bg-[#F3EFE6] text-[#3F463B]"}`}>
                                “{reference.evidence}”
                              </blockquote>
                            ) : <p className="mt-2 rounded-lg bg-[#F3EFE6] px-3 py-2 text-xs text-[#53594F]">No supporting source quote supplied.</p>}
                            <p className="mt-1 text-[11px] leading-relaxed text-[#53594F]">{evidenceStatusDescription(reference.evidenceStatus)}</p>
                            {reference.evidenceContext && reference.evidenceContext !== reference.evidence && (
                              <details className="mt-2 text-xs">
                                <summary className="min-h-8 cursor-pointer font-semibold text-[#8A3F24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]">View original source context</summary>
                                <blockquote className="mt-1 whitespace-pre-wrap border-l-2 border-[#C9BCA9] bg-[#F3EFE6]/70 px-3 py-2 leading-relaxed text-[#53594F]">{reference.evidenceContext}</blockquote>
                              </details>
                            )}
                            {reference.relatedRelationshipKinds.some((kind) => kind === "conflict" || kind === "needs_review") && (
                              <p className="mt-2 rounded-md border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-1.5 text-[11px] font-medium text-[#77391F]">A cross-source conflict or review suggestion is linked to this finding. No source has been selected as correct.</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 rounded-lg border border-dashed border-[#D5CFC1] bg-white/70 p-3 text-xs leading-relaxed text-[#53594F]">No finding was conservatively matched to this decision-map area. The original analysis is unchanged, and this does not establish that the information is absent. You may still record a human review after checking the original request or sources; that decision will not add or alter evidence.</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </section>
  );
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-[#C9BCA9] bg-[#FFFCF5] p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#53594F]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-[#22251F]">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#53594F]">{detail}</p>
    </div>
  );
}
