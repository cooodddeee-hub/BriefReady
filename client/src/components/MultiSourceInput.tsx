import type { MultiSourceAnalyzeRequest } from "@briefready/shared";
import {
  addSourceDraft,
  codePointLength,
  removeSourceDraft,
  SOURCE_INPUT_LIMITS,
  type SourceDraft,
  validateSourceDrafts,
} from "../lib/multiSourceDrafts";
import { ArrowRightIcon, LoaderIcon, PlusIcon, TrashIcon } from "./Icons";
import { PaperLoading } from "./PaperLoading";
import type { AnalysisErrorState } from "./RequestInputCard";

interface MultiSourceInputProps {
  sources: SourceDraft[];
  onSourcesChange: (sources: SourceDraft[]) => void;
  onAnalyze: (sources: MultiSourceAnalyzeRequest["sources"]) => void;
  isLoading: boolean;
  error: AnalysisErrorState | null;
  isStale: boolean;
}

export function MultiSourceInput({
  sources,
  onSourcesChange,
  onAnalyze,
  isLoading,
  error,
  isStale,
}: MultiSourceInputProps) {
  const validation = validateSourceDrafts(sources);
  const canAdd = sources.length < SOURCE_INPUT_LIMITS.maxSources;
  const parsedErrors = validation.parsed.success
    ? []
    : validation.parsed.error.issues;
  const sourceIssue = (index: number, field: "label" | "text") =>
    parsedErrors.find((issue) => issue.path[1] === index && issue.path[2] === field)?.message;

  function submit() {
    const result = validateSourceDrafts(sources).parsed;
    if (result.success) onAnalyze(result.data.sources);
  }

  return (
    <section
      aria-labelledby="multi-source-heading"
      className="brief-surface rounded-2xl p-5 sm:p-7"
      aria-busy={isLoading}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#53664A]">Compare project sources</p>
          <h2 id="multi-source-heading" className="br-editorial-heading mt-1 text-xl text-[#22251F] sm:text-2xl">Bring the project story together</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#53594F]">Add 2–4 emails, notes, or documents as separate text sources. BriefReady will keep each finding tied to its source and suggest possible relationships for your review.</p>
        </div>
        <button
          type="button"
          onClick={() => onSourcesChange(addSourceDraft(sources))}
          disabled={!canAdd}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-[#D5CFC1] bg-[#F3EFE6] px-3.5 py-2 text-sm font-semibold text-[#4C5148] hover:border-[#A54827]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-50"
        ><PlusIcon className="h-4 w-4" />Add source <span className="text-xs font-normal">({sources.length}/{SOURCE_INPUT_LIMITS.maxSources})</span></button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {sources.map((source, index) => {
          const labelError = sourceIssue(index, "label");
          const textError = sourceIssue(index, "text");
          const textLength = codePointLength(source.text);
          return (
            <article key={source.draftId} className="brief-card-3d min-w-0 rounded-xl border border-[#D5CFC1] bg-[#FFFCF5] p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#22251F]">Source {index + 1}</h3>
                <button
                  type="button"
                  onClick={() => onSourcesChange(removeSourceDraft(sources, source.draftId))}
                  disabled={sources.length <= 2}
                  aria-label={`Remove source ${index + 1}`}
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#D5CFC1] text-[#53594F] hover:border-[#A54827]/50 hover:text-[#77391F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-40"
                ><TrashIcon className="h-4 w-4" /></button>
              </div>
              <label htmlFor={`${source.draftId}-label`} className="mt-3 block text-xs font-semibold text-[#4C5148]">Source label</label>
              <input
                id={`${source.draftId}-label`}
                value={source.label}
                onChange={(event) => onSourcesChange(sources.map((item) => item.draftId === source.draftId ? { ...item, label: event.target.value } : item))}
                aria-invalid={Boolean(labelError)}
                aria-describedby={labelError ? `${source.draftId}-label-error` : `${source.draftId}-label-count`}
                className="br-input mt-1 block min-h-10 w-full rounded-lg px-3 py-2 text-sm focus:border-[#A54827] focus:outline-none focus:ring-2 focus:ring-[#A54827]/20"
                placeholder={`e.g. ${index === 0 ? "Client email" : "Discovery notes"}`}
              />
              <div className="mt-1 flex justify-between gap-2 text-[11px] text-[#666B61]">
                {labelError ? <span id={`${source.draftId}-label-error`} role="alert" className="text-[#8F3D35]">{labelError}</span> : <span id={`${source.draftId}-label-count`}>Labels identify the submitted source.</span>}
                <span className="shrink-0">{codePointLength(source.label)} / {SOURCE_INPUT_LIMITS.maxLabelLength}</span>
              </div>
              <label htmlFor={`${source.draftId}-text`} className="mt-4 block text-xs font-semibold text-[#4C5148]">Source text</label>
              <textarea
                id={`${source.draftId}-text`}
                rows={7}
                value={source.text}
                onChange={(event) => onSourcesChange(sources.map((item) => item.draftId === source.draftId ? { ...item, text: event.target.value } : item))}
                aria-invalid={Boolean(textError) || textLength > SOURCE_INPUT_LIMITS.maxTextLength}
                aria-describedby={textError ? `${source.draftId}-text-error` : `${source.draftId}-text-count`}
                className="br-input mt-1 block min-h-40 w-full resize-y rounded-lg px-3 py-3 text-sm leading-relaxed focus:border-[#A54827] focus:outline-none focus:ring-2 focus:ring-[#A54827]/20"
                placeholder="Paste this source's text here. Text remains separate from every other source."
              />
              <div className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-[#666B61]">
                {textError ? <span id={`${source.draftId}-text-error`} role="alert" className="text-[#8F3D35]">{textError}</span> : <span id={`${source.draftId}-text-count`}>No content is truncated.</span>}
                <span className={textLength > SOURCE_INPUT_LIMITS.maxTextLength ? "text-[#8F3D35]" : ""}>{textLength.toLocaleString()} / {SOURCE_INPUT_LIMITS.maxTextLength.toLocaleString()}</span>
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#D5CFC1] bg-[#F7F3EA] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className={`text-xs tabular-nums ${validation.aggregateTextLength > SOURCE_INPUT_LIMITS.maxAggregateTextLength ? "font-semibold text-[#8F3D35]" : "text-[#53594F]"}`}>
          Combined text: {validation.aggregateTextLength.toLocaleString()} / {SOURCE_INPUT_LIMITS.maxAggregateTextLength.toLocaleString()} characters (Unicode code points)
        </p>
        <button type="button" onClick={submit} disabled={isLoading || !validation.parsed.success} className="br-primary-button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] disabled:cursor-not-allowed disabled:opacity-50">
          {isLoading ? <><LoaderIcon className="h-4 w-4 motion-safe:animate-spin" />Analyzing sources…</> : <>Analyze sources <ArrowRightIcon className="h-4 w-4" /></>}
        </button>
      </div>

      {isLoading && <PaperLoading className="mt-4" title="Reviewing the submitted sources" detail="Waiting for source-bound findings and relationship suggestions from the analysis response." />}
      {error && <div role="alert" className="mt-4 rounded-xl border border-[#CB8B7C] bg-[#F3DFD7] px-4 py-3 text-sm text-[#8F3D35]">{error.message} Your source text is still here; you can retry when ready.</div>}
      {isStale && <p role="status" className="mt-4 rounded-xl border border-[#D99B78] bg-[#F5E5D9] px-4 py-3 text-sm text-[#77391F]">These sources have changed since this result was analyzed. Review or analyze again to refresh the results.</p>}
      {!validation.parsed.success && parsedErrors.some((issue) => issue.path.length === 1) && <p role="alert" className="mt-3 text-sm text-[#8F3D35]">{parsedErrors.find((issue) => issue.path.length === 1)?.message}</p>}
    </section>
  );
}
