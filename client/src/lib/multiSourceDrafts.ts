import {
  MAX_AGGREGATE_SOURCE_TEXT_LENGTH,
  MAX_ANALYSIS_SOURCES,
  MAX_SOURCE_LABEL_LENGTH,
  MAX_SOURCE_TEXT_LENGTH,
  MultiSourceAnalyzeRequestSchema,
  type SourceInput,
} from "@briefready/shared";

export interface SourceDraft extends SourceInput {
  draftId: string;
}

let nextDraftId = 0;

export function createSourceDraft(label = "", text = ""): SourceDraft {
  nextDraftId += 1;
  return { draftId: `source-draft-${nextDraftId}`, label, text };
}

export function addSourceDraft(sources: SourceDraft[]): SourceDraft[] {
  if (sources.length >= MAX_ANALYSIS_SOURCES) return sources;
  return [...sources, createSourceDraft(`Source ${sources.length + 1}`)];
}

export function removeSourceDraft(
  sources: SourceDraft[],
  draftId: string,
): SourceDraft[] {
  if (sources.length <= 2) return sources;
  return sources.filter((source) => source.draftId !== draftId);
}

export function codePointLength(value: string): number {
  return Array.from(value).length;
}

export function validateSourceDrafts(sources: SourceDraft[]) {
  const parsed = MultiSourceAnalyzeRequestSchema.safeParse({
    sources: sources.map(({ label, text }) => ({ label, text })),
  });
  return {
    parsed,
    sourceCount: sources.length,
    aggregateTextLength: sources.reduce(
      (total, source) => total + codePointLength(source.text),
      0,
    ),
    sourceTextLengths: sources.map((source) => codePointLength(source.text)),
  };
}

export const SOURCE_INPUT_LIMITS = {
  maxSources: MAX_ANALYSIS_SOURCES,
  maxLabelLength: MAX_SOURCE_LABEL_LENGTH,
  maxTextLength: MAX_SOURCE_TEXT_LENGTH,
  maxAggregateTextLength: MAX_AGGREGATE_SOURCE_TEXT_LENGTH,
} as const;

export function isLatestRequest(requestId: number, latestRequestId: number) {
  return requestId === latestRequestId;
}
