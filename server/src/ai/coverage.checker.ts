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
