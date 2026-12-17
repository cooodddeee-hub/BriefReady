import type {
  AnalysisCoverageSummary,
  AnalyzeResponse,
} from "@briefready/shared";

const STOPWORDS = new Set([
  "i",
  "we",
  "you",
  "they",
  "a",
  "an",
  "the",
  "to",
  "for",
  "of",
  "in",
  "on",
  "at",
  "by",
  "my",
  "our",
  "it",
  "its",
  "is",
  "are",
  "be",
  "if",
  "that",
  "this",
  "also",
  "as",
  "or",
  "with",
  "will",
  "can",
  "could",
  "would",
  "should",
]);

function tokenizeMeaningful(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/**
 * Splits an informal client request into meaningful requirement clauses
 * along sentence boundaries and compound conjunctions.
 */
export function extractRequestClauses(originalRequest: string): string[] {
  const sentences = originalRequest
    .split(/[.!?\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];

  for (const sentence of sentences) {
    const parts = sentence
      .split(/\s*,\s*|\s+\band\b\s+/i)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of parts) {
      if (tokenizeMeaningful(part).length >= 2) {
        clauses.push(part);
      }
    }
  }

  return clauses;
}

export interface SourceCandidateClause {
  /** Stable within a source snapshot; source identity is supplied by the server. */
  clauseId: string;
  /** Exact source substring used as the candidate clause. */
  text: string;
  /** Complete original sentence retained to preserve qualifications and negation. */
  context: string;
}

// The source input is bounded to 10,000 characters and extraction has a 2,048
// token output budget. Refuse pathological clause counts rather than ask the
// model for a response that cannot be validated as complete.
export const MAX_SOURCE_CANDIDATE_CLAUSES = 100;
const MULTI_SOURCE_LIST_MARKER = /^\s*(?:[-*+•‣▪◦‐‑‒–—]|\(\d+\)|\d+[.)])\s+/u;

/** Identifies clause candidates for multi-source analysis without changing legacy coverage splitting. */
export function extractSourceCandidateClauses(
  sourceText: string,
  sourceId: string,
): SourceCandidateClause[] {
  const lines = sourceText.split(/(?<=\n)/u);
  const blocks: Array<{ start: number; end: number }> = [];
  let offset = 0;
  let pendingStart: number | undefined;
  let pendingEnd = 0;
  let pendingText = "";

  const flush = () => {
    if (pendingStart !== undefined && pendingText.trim()) blocks.push({ start: pendingStart, end: pendingEnd });
    pendingStart = undefined;
    pendingText = "";
  };

  for (const lineWithNewline of lines) {
    const line = lineWithNewline.replace(/\n$/u, "");
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset += lineWithNewline.length;
    if (!line.trim()) {
      flush();
      continue;
    }
    const isListItem = MULTI_SOURCE_LIST_MARKER.test(line);
    const startsContinuation = /^\s*(?:and\b|or\b|but\b|if\b|unless\b|when\b|provided\b|only if\b|except\b|which\b|that\b|because\b|so that\b|before\b|after\b)/iu.test(line);
    const joinsPrevious = pendingStart !== undefined && !isListItem && startsContinuation;
    if (!joinsPrevious) flush();
    if (pendingStart === undefined) pendingStart = lineStart;
    pendingEnd = lineEnd;
    pendingText += `${pendingText ? "\n" : ""}${line}`;
  }
  flush();

  const candidates: Array<Omit<SourceCandidateClause, "clauseId">> = [];
  for (const block of blocks) {
    const blockText = sourceText.slice(block.start, block.end);
    const sentenceSpans = mergeConditionSpans(blockText, block.start, splitAtSentenceBoundaries(blockText, block.start));
    for (const sentenceSpan of sentenceSpans) {
      const context = sourceText.slice(sentenceSpan.start, sentenceSpan.end).trim();
      if (!context) continue;
      const parts = safeRequirementParts(context);
      for (const part of parts) {
        candidates.push({ text: part, context });
      }
    }
  }

  return candidates.map((candidate, index) => ({
    ...candidate,
    clauseId: `${sourceId}-clause-${index + 1}`,
  }));
}

const MULTI_SOURCE_CONDITION = /\b(if|unless|when|provided that|only if|except when|subject to|depending on|although|even if|in case)\b/iu;
const MULTI_SOURCE_NEGATION = /\b(no|not|never|without|exclude|excluding|except|prohibit(?:ed)?|don't|doesn't|mustn't|cannot|can't)\b/iu;
const INDEPENDENT_STATEMENT_START = /^(?:(?:users?|admins?|customers?|clients?|the\s+\p{L}+|we|i|system)\s+(?:must|should|can|will|needs?|has to|have to)|(?:add|include|exclude|create|provide|support|allow|enable|display|show|export|build|implement|integrate|send|track|upload|manage|offer|accept|require|ensure|make|use|deliver|remove|browse|register|book|search|view|pay|do not|don't|must not)\b)/iu;

function splitAtSentenceBoundaries(text: string, absoluteStart: number): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  for (const item of segmenter.segment(text)) {
    const leading = item.segment.length - item.segment.trimStart().length;
    const trailing = item.segment.length - item.segment.trimEnd().length;
    const start = item.index + leading;
    const end = item.index + item.segment.length - trailing;
    if (end > start) spans.push({ start: absoluteStart + start, end: absoluteStart + end });
  }
  return spans;
}

function mergeConditionSpans(text: string, absoluteStart: number, spans: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  const merged: Array<{ start: number; end: number }> = [];
  for (const span of spans) {
    const previous = merged.at(-1);
    if (!previous) {
      merged.push(span);
      continue;
    }
    const previousText = text.slice(previous.start - absoluteStart, previous.end - absoluteStart).trim();
    const nextText = text.slice(span.start - absoluteStart, span.end - absoluteStart).trim();
    if (isTitleAbbreviationFragment(previousText) || isNumberedListFragment(previousText) || isConditionOnlyFragment(previousText) || isConditionOnlyFragment(nextText)) {
      previous.end = span.end;
    } else {
      merged.push(span);
    }
  }
  return merged;
}

function isNumberedListFragment(text: string): boolean {
  return /^\(?\d+[.)]$/u.test(text.trim());
}

function isTitleAbbreviationFragment(text: string): boolean {
  return /^(?:Dr|Mr|Mrs|Ms|Prof|Rev|Hon|St)\.$/iu.test(text.trim());
}

function isConditionOnlyFragment(text: string): boolean {
  const value = text.trim().replace(/^[“"'([{\s]+|[”"')\]}\s.!?。！？؟]+$/gu, "");
  if (/^(?:this|that|it)\s+(?:applies|is|will|can|must|should|may)\b.*\b(?:if|unless|when|provided that|only if|except when|subject to|depending on)\b/iu.test(value)) return true;
  const startsCondition = /^(?:if|unless|when|provided that|only if|except when|subject to|depending on)\b/iu.test(value);
  if (!startsCondition) return false;
  const comma = value.indexOf(",");
  return comma < 0 || !INDEPENDENT_STATEMENT_START.test(value.slice(comma + 1).trim());
}

function safeRequirementParts(context: string): string[] {
  // Keep full sentence context, but do not split syntax whose scope could be
  // reversed or detached by a boundary. The model can still emit multiple findings.
  if (MULTI_SOURCE_CONDITION.test(context) || MULTI_SOURCE_NEGATION.test(context)) return [context];
  const hasListMarker = MULTI_SOURCE_LIST_MARKER.test(context);
  let body = context;
  let marker = "";
  if (hasListMarker) {
    const match = context.match(MULTI_SOURCE_LIST_MARKER);
    marker = match?.[0] ?? "";
    body = context.slice(marker.length);
  }
  // Semicolons only split when no condition/negation in the full context can
  // govern either side; those cases were retained above.
  const semicolonParts = body.split(/\s*[;；؛]\s*/u).filter(Boolean);
  const parts = semicolonParts.flatMap((semicolonPart) => {
    const coordinatedFeatures = splitCoordinatedFeatures(semicolonPart);
    if (coordinatedFeatures) return coordinatedFeatures;
    const independentParts = semicolonPart.split(/(?<!\d),\s*(?!\d)|\s+\band\b\s+/iu);
    if (independentParts.length < 2) return [semicolonPart.trim()];
    const meaningful = independentParts.every((part) => countUnicodeWords(part) >= 2) &&
      independentParts.slice(1).every((part) => INDEPENDENT_STATEMENT_START.test(part.trim()));
    return meaningful ? independentParts.map((part) => part.trim()) : [semicolonPart.trim()];
  });
  return parts.map((part, index) => `${index === 0 ? marker : ""}${part}`).filter((part) => countUnicodeWords(part) > 0);
}

const SHARED_PREDICATE = /^(?:(?:we|i|users?|customers?|admins?|clients?|the\s+\p{L}+|this\s+platform|the\s+platform)\s+(?:need|needs|want|wants|require|requires|must|should|can|will|shall|have to|need to|want to|must have|should have|must support|should support)\s+|(?:need|add|include|provide|support|create|build|offer|implement|display|show|export|manage|require|deliver)\s+)/iu;

function splitCoordinatedFeatures(text: string): string[] | null {
  // Alternatives and explicitly coordinated grammar are retained as one
  // candidate; only determiner-led noun lists under a clear shared predicate
  // become feature-level spans.
  if (/\b(?:or|either|whether|and\/or)\b/iu.test(text)) return null;
  const prefix = text.match(SHARED_PREDICATE)?.[0];
  if (!prefix) return null;
  const restWithPunctuation = text.slice(prefix.length);
  const trailingPunctuation = restWithPunctuation.match(/[.!?。｡．！？؟]+$/u)?.[0] ?? "";
  const body = trailingPunctuation
    ? restWithPunctuation.slice(0, -trailingPunctuation.length)
    : restWithPunctuation;
  const items = body.split(/\s*,\s*|\s+and\s+/iu).map((item) => item.trim()).filter(Boolean);
  if (items.length < 2 || !items.every((item) => /^(?:a|an|the)\s+\p{L}/iu.test(item))) return null;
  const output: string[] = [];
  let searchFrom = prefix.length;
  for (let index = 0; index < items.length; index++) {
    const item = items[index]!;
    const start = text.indexOf(item, searchFrom);
    if (start < 0) return null;
    const end = start + item.length;
    const hasFinalPunctuation = index === items.length - 1 && trailingPunctuation && text.slice(end).trim() === trailingPunctuation;
    output.push(text.slice(start, hasFinalPunctuation ? end + trailingPunctuation.length : end));
    searchFrom = end;
  }
  return output;
}

function countUnicodeWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
}

function isClauseCovered(
  clause: string,
  evidenceQuotesLower: string[],
  evidenceTokenSet: Set<string>,
): boolean {
  const clauseLower = clause.toLowerCase();

  for (const quote of evidenceQuotesLower) {
    if (clauseLower.includes(quote) || quote.includes(clauseLower)) {
      return true;
    }
  }

  const clauseTokens = tokenizeMeaningful(clause);
  if (clauseTokens.length === 0) {
    return true;
  }

  let matched = 0;
  for (const token of clauseTokens) {
    if (evidenceTokenSet.has(token)) {
      matched++;
    }
  }

  return matched / clauseTokens.length >= 0.5;
}

/**
 * Checks whether every meaningful clause in the original request is represented
 * by at least one cited evidence quote in the verified analysis output.
 */
export function checkRequirementCoverage(
  originalRequest: string,
  analysis: Pick<AnalyzeResponse, "confirmed" | "unclear" | "needsReview">,
): AnalysisCoverageSummary {
  const clauses = extractRequestClauses(originalRequest);
  const evidenceQuotes = [
    ...analysis.confirmed.map((item) => item.evidence),
    ...analysis.unclear.map((item) => item.evidence),
    ...analysis.needsReview
      .map((item) => item.evidence)
      .filter((ev): ev is string => typeof ev === "string" && ev.length > 0),
  ];

  const evidenceQuotesLower = evidenceQuotes.map((q) => q.toLowerCase());
  const evidenceTokenSet = new Set<string>();
  for (const quote of evidenceQuotes) {
    for (const token of tokenizeMeaningful(quote)) {
      evidenceTokenSet.add(token);
    }
  }

  const uncoveredClauses: string[] = [];
  for (const clause of clauses) {
    if (!isClauseCovered(clause, evidenceQuotesLower, evidenceTokenSet)) {
      uncoveredClauses.push(clause);
    }
  }

  const totalClauses = clauses.length;
  const coveredClauses = totalClauses - uncoveredClauses.length;

  return {
    totalClauses,
    coveredClauses,
    uncoveredClauses,
    completeCoverage: uncoveredClauses.length === 0,
  };
}
