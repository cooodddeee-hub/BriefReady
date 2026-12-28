import type { MultiSourceAnalyzeResponse, MultiSourceFinding } from "@briefready/shared";

interface MultiSourceResultsProps {
  result: MultiSourceAnalyzeResponse;
  isStale: boolean;
}

function FindingCard({ finding }: { finding: MultiSourceFinding }) {
  const statusLabel = {
    context_matched: "Text context matched",
    partial_context: "Partial text context matched",
    unverified: "Evidence unverified",
    not_applicable: "No quotation expected",
  }[finding.evidenceStatus];
  const classificationLabel = finding.proposedClassification;

  return (
    <article id={`multi-finding-${finding.id}`} tabIndex={-1} className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-4 shadow-[0_3px_8px_rgba(34,37,31,0.06)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[#22251F]">{finding.title}</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#53594F]">{finding.description}</p>
        </div>
        <span className="rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2.5 py-1 text-[11px] font-semibold capitalize text-[#4C5148]">{finding.priority} priority</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-1 text-[11px] font-semibold text-[#77391F]">AI proposal: {classificationLabel}</span>
        <span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-1 text-[11px] font-semibold text-[#77391F]">Human review required</span>
        <span className="rounded-full border border-[#D5CFC1] bg-[#F7F3EA] px-2.5 py-1 text-[11px] font-medium text-[#53594F]">{statusLabel}</span>
      </div>
      {finding.evidence !== null ? (
        <div className="mt-3 space-y-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#666B61]">Exact evidence returned</p>
            <blockquote className="mt-1 border-l-2 border-[#53664A] bg-[#F7F3EA] px-3 py-2 text-xs italic leading-relaxed text-[#363B33]">“{finding.evidence}”</blockquote>
          </div>
          {finding.evidenceContext && finding.evidenceContext !== finding.evidence && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#666B61]">Source context returned</p>
              <blockquote className="mt-1 border-l-2 border-[#D5CFC1] bg-[#F7F3EA] px-3 py-2 text-xs leading-relaxed text-[#363B33]">“{finding.evidenceContext}”</blockquote>
            </div>
          )}
        </div>
      ) : <p className="mt-3 rounded-lg border border-dashed border-[#D5CFC1] px-3 py-2 text-xs text-[#53594F]">No source quotation was returned for this finding.</p>}
      {finding.evidenceIssue && <p className="mt-2 text-xs font-medium text-[#8F3D35]">Evidence issue: {finding.evidenceIssue.replaceAll("_", " ")}</p>}
    </article>
  );
}

const relationshipKindLabel = {
  conflict: "conflict",
  consistent: "consistent",
  needs_review: "requires review",
} as const;

export function MultiSourceResults({ result, isStale }: MultiSourceResultsProps) {
  const findingById = new Map(result.findings.map((finding) => [finding.id, finding]));
  return (
    <section aria-labelledby="multi-source-results-heading" className="space-y-5" aria-live="polite">
      {isStale && <p role="status" className="rounded-xl border border-[#D99B78] bg-[#F5E5D9] px-4 py-3 text-sm text-[#77391F]">The source inputs changed after this analysis. These results describe the previous source text.</p>}
      <div className="brief-surface rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#53664A]">Multi-source analysis</p>
            <h2 id="multi-source-results-heading" className="br-editorial-heading mt-1 text-xl text-[#22251F] sm:text-2xl">Findings stay connected to their sources</h2>
          </div>
          <span className="inline-flex self-start rounded-full border border-[#D99B78] bg-[#F5E5D9] px-3 py-1 text-xs font-semibold text-[#77391F]">Human review required for every finding</span>
        </div>
        <p className="mt-3 rounded-xl border border-[#D5CFC1] bg-[#F7F3EA] px-4 py-3 text-xs leading-relaxed text-[#4C5148]">“Text context matched” means the returned text span matched the submitted source. It does not verify that an AI interpretation or classification is semantically correct. Review each finding against its original source.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-3"><p className="text-xs text-[#666B61]">Context matched</p><p className="mt-1 text-lg font-semibold text-[#22251F]">{result.verification.contextMatchedCount}</p></div>
          <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-3"><p className="text-xs text-[#666B61]">Partial context</p><p className="mt-1 text-lg font-semibold text-[#22251F]">{result.verification.partialContextCount}</p></div>
          <div className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-3"><p className="text-xs text-[#666B61]">Unverified</p><p className="mt-1 text-lg font-semibold text-[#8F3D35]">{result.verification.unverifiedCount}</p></div>
        </div>
      </div>

      <div className="space-y-4">
        {result.sources.map((source) => {
          const findings = result.findings.filter((finding) => finding.sourceId === source.sourceId);
          const clauses = result.clauses.filter((clause) => clause.sourceId === source.sourceId);
          const coverage = result.sourceCoverage.find((item) => item.sourceId === source.sourceId);
          return (
            <section key={source.sourceId} aria-labelledby={`source-heading-${source.sourceId}`} className="brief-surface rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5CFC1] pb-3">
                <div><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666B61]">{source.sourceId}</p><h3 id={`source-heading-${source.sourceId}`} className="mt-0.5 text-base font-semibold text-[#22251F]">{source.label}</h3></div>
                <span className="rounded-full border border-[#D5CFC1] bg-[#F7F3EA] px-2.5 py-1 text-xs text-[#53594F]">{findings.length} {findings.length === 1 ? "finding" : "findings"}</span>
              </div>
              {source.extractionStatus === "no_findings_returned" && <p role="status" className="mt-4 rounded-xl border border-[#D99B78] bg-[#F5E5D9] px-4 py-3 text-sm leading-relaxed text-[#77391F]">No requirements were extracted from this source. This does not establish that none are present. Review the original source before proceeding.</p>}
              {clauses.length > 0 && <div className="mt-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[#666B61]">Candidate clauses · AI proposals · human review required</h4>
                {clauses.map((clause) => <article key={clause.clauseId} className="rounded-xl border border-[#D5CFC1] bg-[#F7F3EA] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#D5CFC1] bg-[#FFFCF5] px-2 py-0.5 text-[10px] font-medium text-[#666B61]">{clause.clauseId}</span>
                    <span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-1 text-[11px] font-semibold text-[#77391F]">AI proposal: {clause.proposedClassification.replaceAll("_", " ")}</span>
                    <span className="text-[11px] font-semibold text-[#77391F]">Human review required</span>
                  </div>
                  <blockquote className="mt-2 border-l-2 border-[#53664A] pl-3 text-xs leading-relaxed text-[#363B33]">“{clause.originalText}”</blockquote>
                  {clause.originalContext !== clause.originalText && <p className="mt-2 text-[11px] leading-relaxed text-[#666B61]">Sentence context: “{clause.originalContext}”</p>}
                  <p className="mt-2 text-[11px] text-[#666B61]">{clause.findingIds.length} associated {clause.findingIds.length === 1 ? "finding" : "findings"}</p>
                </article>)}
              </div>}
              {findings.length > 0 && <div className="mt-4 grid gap-3 xl:grid-cols-2">{findings.map((finding) => <FindingCard key={finding.id} finding={finding} />)}</div>}
              {coverage && <div className="mt-4 rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-3 text-xs leading-relaxed text-[#53594F]">
                <p><strong>Clause review summary:</strong> {coverage.classifiedClauses} of {coverage.totalClauses} candidates received AI classifications; {coverage.clausesWithFindings} have findings; {coverage.notRequirementProposals} were proposed as not requirements. These are proposals, not human-verified results or a claim of semantic completeness.</p>
                {coverage.uncoveredClauseIds.length > 0 && <p className="mt-2 text-[#8F3D35]">Requirement/ambiguous proposals without source-verified finding evidence: {coverage.uncoveredClauseIds.join(", ")}</p>}
              </div>}
            </section>
          );
        })}
      </div>

      <section data-tour="cross-source-relationships" aria-labelledby="relationship-suggestions-heading" className="brief-surface rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#53664A]">Compare across sources</p><h3 id="relationship-suggestions-heading" className="mt-1 text-lg font-semibold text-[#22251F]">Relationship suggestions</h3></div>
          <span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-3 py-1 text-xs font-semibold text-[#77391F]">Suggestions only · human review required</span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#53594F]">BriefReady does not select a winning source, resolve conflicts, or merge these findings. Compare the original statements and decide what needs clarification.</p>
        {result.relationships.length === 0 ? <p className="mt-4 rounded-xl border border-dashed border-[#D5CFC1] bg-[#FFFCF5] px-4 py-3 text-sm text-[#53594F]">No relationships were suggested. This does not establish that the sources contain no conflicts.</p> : (
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {result.relationships.map((relationship, index) => {
              const left = findingById.get(relationship.findingIds[0]);
              const right = findingById.get(relationship.findingIds[1]);
              const leftSource = result.sources.find((source) => source.sourceId === left?.sourceId);
              const rightSource = result.sources.find((source) => source.sourceId === right?.sourceId);
              return <li key={`${relationship.findingIds.join(":")}-${index}`} className="rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-4">
                <div className="flex flex-wrap gap-2"><span className="rounded-full border border-[#D5CFC1] bg-[#F3EFE6] px-2.5 py-1 text-xs font-semibold capitalize">AI suggestion: possible {relationshipKindLabel[relationship.kind]}</span><span className="rounded-full border border-[#D99B78] bg-[#F5E5D9] px-2.5 py-1 text-xs font-semibold text-[#77391F]">Human review required</span></div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-[#F7F3EA] p-2.5 text-xs text-[#363B33]"><span className="font-semibold">{leftSource?.label ?? "Source"}:</span> {left?.title ?? relationship.findingIds[0]}</p><p className="rounded-lg bg-[#F7F3EA] p-2.5 text-xs text-[#363B33]"><span className="font-semibold">{rightSource?.label ?? "Source"}:</span> {right?.title ?? relationship.findingIds[1]}</p></div>
                <p className="mt-3 text-sm leading-relaxed text-[#4C5148]">{relationship.explanation}</p>
              </li>;
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
