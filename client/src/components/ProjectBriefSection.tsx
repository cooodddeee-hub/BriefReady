import { useState } from "react";
import {
  ProjectBriefSchema,
  type AnalyzeResponse,
  type BriefItemStatus,
  type BriefMilestone,
  type BriefSectionItem,
  type BriefUnresolvedDecision,
  type ProjectBrief,
} from "@briefready/shared";
import {
  ApiClientError,
  exportProjectBriefDocx,
  exportProjectBriefPdf,
} from "../lib/api";
import { formatBriefAsText } from "../lib/briefFormatter";
import {
  AlertCircleIcon,
  CheckIcon,
  ClipboardListIcon,
  CopyIcon,
  DownloadIcon,
  LoaderIcon,
  PlusIcon,
  RefreshIcon,
  RotateCcwIcon,
  SparklesIcon,
  TrashIcon,
} from "./Icons";
import type { AnalysisErrorState } from "./RequestInputCard";

interface ProjectBriefSectionProps {
  analysis: AnalyzeResponse | null;
  hasGeneratedQuestions: boolean;
  generatedBrief: ProjectBrief | null;
  editedBrief: ProjectBrief | null;
  hasUserEditedBrief: boolean;
  briefModel: string | null;
  isGenerating: boolean;
  briefError: AnalysisErrorState | null;
  pendingRegenerateConfirm: boolean;
  isExportingPdfOverride?: boolean;
  pdfErrorOverride?: string | null;
  isExportingDocxOverride?: boolean;
  docxErrorOverride?: string | null;
  copyErrorOverride?: string | null;
  onGenerateBrief: () => void;
  onConfirmRegenerate: () => void;
  onCancelRegenerate: () => void;
  onUpdateBrief: (nextBrief: ProjectBrief) => void;
  onRestoreGenerated: () => void;
}

const STATUS_BADGE_CONFIG: Record<
  BriefItemStatus,
  { label: string; className: string }
> = {
  confirmed: {
    label: "Confirmed",
    className: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
  },
  proposed: {
    label: "Proposed",
    className: "border-[#7657F6]/40 bg-[#7657F6]/18 text-[#D8CFFF]",
  },
  to_be_confirmed: {
    label: "To Be Confirmed",
    className: "border-amber-400/35 bg-amber-500/15 text-amber-200",
  },
};

export function BriefStatusBadge({ status }: { status: BriefItemStatus }) {
  const cfg = STATUS_BADGE_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

interface EditableSectionListProps {
  title: string;
  items: BriefSectionItem[];
  addLabel: string;
  defaultNewStatus: BriefItemStatus;
  allowStatusChange?: boolean;
  onChange: (nextItems: BriefSectionItem[]) => void;
}

function EditableSectionList({
  title,
  items,
  addLabel,
  defaultNewStatus,
  allowStatusChange = true,
  onChange,
}: EditableSectionListProps) {
  function handleTextChange(index: number, text: string) {
    onChange(
      items.map((item, idx) => (idx === index ? { ...item, text } : item)),
    );
  }

  function handleStatusChange(index: number, status: BriefItemStatus) {
    onChange(
      items.map((item, idx) => (idx === index ? { ...item, status } : item)),
    );
  }

  function handleRemove(index: number) {
    onChange(items.filter((_, idx) => idx !== index));
  }

  function handleAdd() {
    const nextId = `custom-${Date.now()}-${items.length + 1}`;
    onChange([
      ...items,
      {
        id: nextId,
        text: "New item",
        status: defaultNewStatus,
        relatedRequirementId: null,
        evidence: null,
      },
    ]);
  }

  const headingId = `brief-section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <div role="group" aria-labelledby={headingId} className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4
          id={headingId}
          className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]"
        >
          {title}
        </h4>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111A30] px-2.5 py-1 text-[11px] font-medium text-[#F5F7FF] transition hover:border-[#27C6D9]/45 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
        >
          <PlusIcon className="h-3 w-3 text-[#27C6D9]" />
          <span>{addLabel}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-white/15 bg-[#0B1020]/50 px-3 py-2.5 text-xs text-[#A6B1C9]">
          No items listed in this section.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="rounded-xl border border-white/12 bg-[#0E162B]/90 p-3 space-y-2"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => handleTextChange(index, e.target.value)}
                  aria-label={`${title} item ${index + 1}`}
                  className="flex-1 rounded-lg border border-white/15 bg-[#0B1020] px-3 py-1.5 text-xs text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none focus:ring-2 focus:ring-[#7657F6]/25"
                />

                <div className="flex items-center gap-2 shrink-0">
                  {allowStatusChange ? (
                    <select
                      value={item.status}
                      onChange={(e) =>
                        handleStatusChange(
                          index,
                          e.target.value as BriefItemStatus,
                        )
                      }
                      aria-label={`${title} item ${index + 1} status`}
                      className="rounded-lg border border-white/15 bg-[#0B1020] px-2 py-1.5 text-[11px] font-medium text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none"
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="proposed">Proposed</option>
                      <option value="to_be_confirmed">To Be Confirmed</option>
                    </select>
                  ) : (
                    <BriefStatusBadge status={item.status} />
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    aria-label={`Remove ${title} item ${index + 1}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#111A30] text-[#A6B1C9] transition hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(item.evidence || item.relatedRequirementId) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A6B1C9]">
                  <BriefStatusBadge status={item.status} />
                  {item.relatedRequirementId && (
                    <span className="rounded border border-white/12 bg-[#151F38] px-1.5 py-0.5 text-[#A6B1C9]">
                      Ref: {item.relatedRequirementId}
                    </span>
                  )}
                  {item.evidence && (
                    <span className="italic text-[#D8E1FA]">
                      Evidence: &ldquo;{item.evidence}&rdquo;
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProjectBriefSection({
  analysis,
  hasGeneratedQuestions,
  generatedBrief,
  editedBrief,
  hasUserEditedBrief,
  briefModel,
  isGenerating,
  briefError,
  pendingRegenerateConfirm,
  isExportingPdfOverride = false,
  pdfErrorOverride = null,
  isExportingDocxOverride = false,
  docxErrorOverride = null,
  copyErrorOverride = null,
  onGenerateBrief,
  onConfirmRegenerate,
  onCancelRegenerate,
  onUpdateBrief,
  onRestoreGenerated,
}: ProjectBriefSectionProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(
    null,
  );
  const [exportError, setExportError] = useState<string | null>(null);

  const exportingPdf = exportingFormat === "pdf" || isExportingPdfOverride;
  const exportingDocx = exportingFormat === "docx" || isExportingDocxOverride;
  const isExportingAny = exportingPdf || exportingDocx;
  const activeCopyError = copyError ?? copyErrorOverride;
  const activeExportError =
    exportError ?? pdfErrorOverride ?? docxErrorOverride;

  const briefValidation = editedBrief
    ? ProjectBriefSchema.safeParse(editedBrief)
    : null;
  const validationWarning =
    briefValidation && !briefValidation.success
      ? (briefValidation.error.issues[0]?.message ??
        "Some brief fields cannot be empty.")
      : null;

  async function handleCopyBrief() {
    if (!editedBrief) {
      return;
    }

    const formatted = formatBriefAsText(editedBrief);

    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(formatted);
      setCopyError(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError(
        "Unable to copy the brief to your clipboard. Check browser clipboard permissions or select and copy the text manually.",
      );
    }
  }

  async function handleExportBrief(format: "pdf" | "docx") {
    if (!editedBrief || isExportingAny) {
      return;
    }

    setExportError(null);
    setExportingFormat(format);

    try {
      const { blob, filename } =
        format === "pdf"
          ? await exportProjectBriefPdf(editedBrief)
          : await exportProjectBriefDocx(editedBrief);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setExportError(error.message);
      } else {
        setExportError(
          `An unexpected error occurred while exporting the ${format.toUpperCase()}.`,
        );
      }
    } finally {
      setExportingFormat(null);
    }
  }

  function updateMilestone(
    index: number,
    patch: Partial<BriefMilestone>,
  ) {
    if (!editedBrief) return;
    onUpdateBrief({
      ...editedBrief,
      timelineAndMilestones: editedBrief.timelineAndMilestones.map((m, idx) =>
        idx === index ? { ...m, ...patch } : m,
      ),
    });
  }

  function addMilestone() {
    if (!editedBrief) return;
    onUpdateBrief({
      ...editedBrief,
      timelineAndMilestones: [
        ...editedBrief.timelineAndMilestones,
        {
          id: `ms-${Date.now()}-${editedBrief.timelineAndMilestones.length + 1}`,
          title: "New Milestone",
          targetTiming: "To Be Confirmed",
          status: "to_be_confirmed",
          relatedRequirementId: null,
          evidence: null,
        },
      ],
    });
  }

  function removeMilestone(index: number) {
    if (!editedBrief) return;
    onUpdateBrief({
      ...editedBrief,
      timelineAndMilestones: editedBrief.timelineAndMilestones.filter(
        (_, idx) => idx !== index,
      ),
    });
  }

  function updateUnresolvedDecision(
    index: number,
    patch: Partial<BriefUnresolvedDecision>,
  ) {
    if (!editedBrief) return;
    onUpdateBrief({
      ...editedBrief,
      unresolvedDecisions: editedBrief.unresolvedDecisions.map((d, idx) =>
        idx === index ? { ...d, ...patch } : d,
      ),
    });
  }

  return (
    <section
      aria-labelledby="project-brief-heading"
      className="brief-surface flex flex-col rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <ClipboardListIcon className="h-4 w-4 text-[#27C6D9]" />
            <h3
              id="project-brief-heading"
              className="text-sm font-semibold text-[#F5F7FF]"
            >
              Editable Project Brief
            </h3>
          </div>

          <span className="rounded-full border border-white/15 bg-[#111A30] px-2.5 py-0.5 text-[11px] font-medium text-[#A6B1C9]">
            {editedBrief
              ? hasUserEditedBrief
                ? "Edited"
                : "Generated"
              : analysis
                ? hasGeneratedQuestions
                  ? "Ready to Generate"
                  : "Analysis Ready"
                : "Awaiting Analysis"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editedBrief && (
            <>
              <button
                type="button"
                onClick={onRestoreGenerated}
                disabled={!hasUserEditedBrief || !generatedBrief || isGenerating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111A30] px-3 py-2 text-xs font-medium text-[#A6B1C9] transition hover:border-white/25 hover:bg-white/10 hover:text-[#F5F7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <RotateCcwIcon className="h-3.5 w-3.5" />
                <span>Restore Generated</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleCopyBrief();
                }}
                disabled={isGenerating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#111A30] px-3 py-2 text-xs font-semibold text-[#F5F7FF] transition hover:border-white/25 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {copied ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3.5 w-3.5 text-[#A6B1C9]" />
                    <span>Copy Brief</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleExportBrief("pdf");
                }}
                disabled={isExportingAny || isGenerating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27C6D9]/35 bg-[#27C6D9]/12 px-3 py-2 text-xs font-semibold text-[#98ECF5] transition hover:border-[#27C6D9]/60 hover:bg-[#27C6D9]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {exportingPdf ? (
                  <>
                    <LoaderIcon className="h-3.5 w-3.5 animate-spin" />
                    <span>Exporting PDF...</span>
                  </>
                ) : (
                  <>
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>Export PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleExportBrief("docx");
                }}
                disabled={isExportingAny || isGenerating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#7657F6]/40 bg-[#7657F6]/15 px-3 py-2 text-xs font-semibold text-[#D8CFFF] transition hover:border-[#7657F6]/65 hover:bg-[#7657F6]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {exportingDocx ? (
                  <>
                    <LoaderIcon className="h-3.5 w-3.5 animate-spin" />
                    <span>Exporting DOCX...</span>
                  </>
                ) : (
                  <>
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>Export DOCX</span>
                  </>
                )}
              </button>
            </>
          )}

          {analysis && (
            <button
              type="button"
              onClick={onGenerateBrief}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7657F6] to-[#5648DF] px-4 py-2 text-xs font-semibold text-[#F5F7FF] shadow-md shadow-[#7657F6]/25 ring-1 ring-white/15 transition hover:from-[#8366FA] hover:to-[#6557E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <LoaderIcon className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating Project Brief...</span>
                </>
              ) : (
                <>
                  <SparklesIcon className="h-3.5 w-3.5" />
                  <span>
                    {editedBrief
                      ? "Regenerate Project Brief"
                      : "Generate Project Brief"}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {pendingRegenerateConfirm && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            You have unsaved edits to this brief. Regenerating will replace your
            current changes.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancelRegenerate}
              className="rounded-lg border border-amber-300/40 bg-[#111A30] px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-500/20 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmRegenerate}
              className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500 cursor-pointer"
            >
              Confirm Regenerate
            </button>
          </div>
        </div>
      )}

      {isGenerating && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center gap-3 rounded-xl border border-[#7657F6]/35 bg-[#7657F6]/15 px-4 py-3 text-xs text-[#E1DCFF]"
        >
          <LoaderIcon className="h-4 w-4 shrink-0 text-[#27C6D9] animate-spin" />
          <span>
            Generating grounded project brief from verified requirements and
            unresolved decisions...
          </span>
        </div>
      )}

      {briefError && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{briefError.message}</span>
          </div>

          {briefError.retryable && (
            <button
              type="button"
              onClick={onGenerateBrief}
              disabled={isGenerating}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer sm:self-auto"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {activeCopyError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-100"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{activeCopyError}</span>
        </div>
      )}

      {activeExportError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-100"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{activeExportError}</span>
        </div>
      )}

      <div className="mt-4">
        {!analysis ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#0B1020]/50 p-4">
            <p className="text-xs leading-relaxed text-[#A6B1C9]">
              Complete requirement analysis (and clarification questions) first
              to generate an editable, evidence-backed Project Brief.
            </p>
          </div>
        ) : !editedBrief ? (
          !isGenerating && (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#0B1020]/50 p-4 space-y-1.5">
              <p className="text-xs font-medium text-[#F5F7FF]">
                No project brief generated yet
              </p>
              <p className="text-xs leading-relaxed text-[#A6B1C9]">
                {hasGeneratedQuestions
                  ? 'Click "Generate Project Brief" above to compile confirmed requirements, proposed deliverables, timeline, and unresolved decisions into an editable brief.'
                  : 'Generate clarification questions above if desired, or click "Generate Project Brief" to create a grounded project brief from the verified analysis.'}
              </p>
            </div>
          )
        ) : (
          <div className="space-y-6 rounded-xl border border-white/12 bg-[#0B1020]/70 p-4 sm:p-6">
            {validationWarning && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-400/35 bg-rose-500/12 px-3 py-2.5 text-xs text-rose-100"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{validationWarning}</span>
              </div>
            )}

            {/* Document Metadata & Title / Overview */}
            <div className="space-y-4 border-b border-white/10 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A6B1C9]">
                <span>
                  Generated: {editedBrief.generatedDate.slice(0, 10)}
                  {briefModel ? ` • Model: ${briefModel}` : ""}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <BriefStatusBadge status="confirmed" />
                  <BriefStatusBadge status="proposed" />
                  <BriefStatusBadge status="to_be_confirmed" />
                </div>
              </div>

              <div>
                <label
                  htmlFor="brief-project-title"
                  className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]"
                >
                  Project Title
                </label>
                <input
                  id="brief-project-title"
                  type="text"
                  value={editedBrief.projectTitle}
                  onChange={(e) =>
                    onUpdateBrief({
                      ...editedBrief,
                      projectTitle: e.target.value,
                    })
                  }
                  className="mt-1.5 block w-full rounded-lg border border-white/15 bg-[#0E162B] px-3.5 py-2.5 text-base font-semibold text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none focus:ring-2 focus:ring-[#7657F6]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="brief-project-overview"
                  className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]"
                >
                  Project Overview
                </label>
                <textarea
                  id="brief-project-overview"
                  rows={3}
                  value={editedBrief.projectOverview}
                  onChange={(e) =>
                    onUpdateBrief({
                      ...editedBrief,
                      projectOverview: e.target.value,
                    })
                  }
                  className="mt-1.5 block w-full resize-y rounded-lg border border-white/15 bg-[#0E162B] px-3.5 py-2.5 text-sm leading-relaxed text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none focus:ring-2 focus:ring-[#7657F6]/25"
                />
              </div>
            </div>

            <EditableSectionList
              title="Client Goals"
              items={editedBrief.clientGoals}
              addLabel="Add Goal"
              defaultNewStatus="proposed"
              onChange={(clientGoals) =>
                onUpdateBrief({ ...editedBrief, clientGoals })
              }
            />

            <EditableSectionList
              title="Confirmed Requirements"
              items={editedBrief.confirmedRequirements}
              addLabel="Add Confirmed Item"
              defaultNewStatus="confirmed"
              allowStatusChange={false}
              onChange={(confirmedRequirements) =>
                onUpdateBrief({ ...editedBrief, confirmedRequirements })
              }
            />

            <EditableSectionList
              title="Proposed Deliverables"
              items={editedBrief.proposedDeliverables}
              addLabel="Add Deliverable"
              defaultNewStatus="proposed"
              onChange={(proposedDeliverables) =>
                onUpdateBrief({ ...editedBrief, proposedDeliverables })
              }
            />

            <div className="grid gap-6 lg:grid-cols-2">
              <EditableSectionList
                title="Scope Included"
                items={editedBrief.scopeIncluded}
                addLabel="Add Included Scope"
                defaultNewStatus="proposed"
                onChange={(scopeIncluded) =>
                  onUpdateBrief({ ...editedBrief, scopeIncluded })
                }
              />

              <EditableSectionList
                title="Scope Excluded"
                items={editedBrief.scopeExcluded}
                addLabel="Add Exclusion"
                defaultNewStatus="to_be_confirmed"
                onChange={(scopeExcluded) =>
                  onUpdateBrief({ ...editedBrief, scopeExcluded })
                }
              />
            </div>

            {/* Timeline & Milestones */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]">
                  Timeline &amp; Milestones
                </h4>
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111A30] px-2.5 py-1 text-[11px] font-medium text-[#F5F7FF] transition hover:border-[#27C6D9]/45 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
                >
                  <PlusIcon className="h-3 w-3 text-[#27C6D9]" />
                  <span>Add Milestone</span>
                </button>
              </div>

              <div className="space-y-2">
                {editedBrief.timelineAndMilestones.map((milestone, index) => (
                  <div
                    key={milestone.id}
                    className="rounded-xl border border-white/12 bg-[#0E162B]/90 p-3 space-y-2"
                  >
                    <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto]">
                      <input
                        type="text"
                        value={milestone.title}
                        onChange={(e) =>
                          updateMilestone(index, { title: e.target.value })
                        }
                        aria-label={`Milestone ${index + 1} title`}
                        className="rounded-lg border border-white/15 bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={milestone.targetTiming}
                        onChange={(e) =>
                          updateMilestone(index, {
                            targetTiming: e.target.value,
                          })
                        }
                        aria-label={`Milestone ${index + 1} timing`}
                        className="rounded-lg border border-white/15 bg-[#0B1020] px-3 py-1.5 text-xs text-[#A6B1C9] focus:border-[#7657F6] focus:outline-none focus:text-[#F5F7FF]"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          value={milestone.status}
                          onChange={(e) =>
                            updateMilestone(index, {
                              status: e.target.value as BriefItemStatus,
                            })
                          }
                          aria-label={`Milestone ${index + 1} status`}
                          className="rounded-lg border border-white/15 bg-[#0B1020] px-2 py-1.5 text-[11px] font-medium text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="proposed">Proposed</option>
                          <option value="to_be_confirmed">
                            To Be Confirmed
                          </option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeMilestone(index)}
                          aria-label={`Remove milestone ${index + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#111A30] text-[#A6B1C9] transition hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A6B1C9]">
                      <BriefStatusBadge status={milestone.status} />
                      {milestone.evidence && (
                        <span className="italic text-[#D8E1FA]">
                          Evidence: &ldquo;{milestone.evidence}&rdquo;
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Budget */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="brief-budget-summary"
                  className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]"
                >
                  Budget
                </label>
                <BriefStatusBadge status={editedBrief.budget.status} />
              </div>
              <input
                id="brief-budget-summary"
                type="text"
                value={editedBrief.budget.summary}
                onChange={(e) =>
                  onUpdateBrief({
                    ...editedBrief,
                    budget: { ...editedBrief.budget, summary: e.target.value },
                  })
                }
                className="block w-full rounded-lg border border-white/15 bg-[#0E162B] px-3.5 py-2 text-xs text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none"
              />
              {editedBrief.budget.evidence && (
                <p className="text-[11px] italic text-[#D8E1FA]">
                  Evidence: &ldquo;{editedBrief.budget.evidence}&rdquo;
                </p>
              )}
            </div>

            <EditableSectionList
              title="Technical Requirements"
              items={editedBrief.technicalRequirements}
              addLabel="Add Technical Item"
              defaultNewStatus="proposed"
              onChange={(technicalRequirements) =>
                onUpdateBrief({ ...editedBrief, technicalRequirements })
              }
            />

            {/* Unresolved Decisions */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6B1C9]">
                Unresolved Decisions
              </h4>
              {editedBrief.unresolvedDecisions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/15 bg-[#0B1020]/50 px-3 py-2.5 text-xs text-[#A6B1C9]">
                  No unresolved decisions flagged.
                </p>
              ) : (
                <div className="space-y-2">
                  {editedBrief.unresolvedDecisions.map((decision, index) => (
                    <div
                      key={decision.id}
                      className="rounded-xl border border-amber-400/30 bg-amber-500/8 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={decision.topic}
                          onChange={(e) =>
                            updateUnresolvedDecision(index, {
                              topic: e.target.value,
                            })
                          }
                          aria-label={`Unresolved decision ${index + 1} topic`}
                          className="flex-1 rounded-lg border border-amber-400/30 bg-[#0B1020] px-3 py-1.5 text-xs font-semibold text-[#F5F7FF] focus:border-[#7657F6] focus:outline-none"
                        />
                        <BriefStatusBadge status="to_be_confirmed" />
                      </div>
                      <input
                        type="text"
                        value={decision.detail}
                        onChange={(e) =>
                          updateUnresolvedDecision(index, {
                            detail: e.target.value,
                          })
                        }
                        aria-label={`Unresolved decision ${index + 1} detail`}
                        className="block w-full rounded-lg border border-amber-400/30 bg-[#0B1020] px-3 py-1.5 text-xs text-[#E7ECFF] focus:border-[#7657F6] focus:outline-none"
                      />
                      {(decision.evidence || decision.relatedRequirementId) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A6B1C9]">
                          {decision.relatedRequirementId && (
                            <span className="rounded border border-amber-400/30 bg-[#151F38] px-1.5 py-0.5 text-amber-200">
                              Ref: {decision.relatedRequirementId}
                            </span>
                          )}
                          {decision.evidence && (
                            <span className="italic text-[#E7ECFF]">
                              Evidence: &ldquo;{decision.evidence}&rdquo;
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <EditableSectionList
              title="Acceptance Criteria"
              items={editedBrief.acceptanceCriteria}
              addLabel="Add Criterion"
              defaultNewStatus="proposed"
              onChange={(acceptanceCriteria) =>
                onUpdateBrief({ ...editedBrief, acceptanceCriteria })
              }
            />
          </div>
        )}
      </div>
    </section>
  );
}
