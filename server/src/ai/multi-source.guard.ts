import {
  MAX_MULTI_SOURCE_FINDINGS,
  MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE,
  MultiSourceAnalyzeResponseSchema,
  type MultiSourceAnalyzeRequest,
  type MultiSourceAnalyzeResponse,
  type MultiSourceClauseResult,
  type MultiSourceFinding,
} from "@briefready/shared";
import type { AiRawMultiSourceRelationshipsOutput, AiRawMultiSourceSourceOutput } from "./ai.schema.js";
import type { SourceCandidateClause } from "./coverage.checker.js";
import { MAX_SOURCE_CANDIDATE_CLAUSES } from "./coverage.checker.js";
import { AiServiceError } from "./ai.types.js";

export interface SourceExtraction {
  /** Assigned by service code, never returned by the extraction model. */
  sourceId: string;
  /** Server-assigned candidate clauses and complete original sentence contexts. */
  clauses: SourceCandidateClause[];
  output: AiRawMultiSourceSourceOutput;
}

export type SourceClassificationIdIssue = "duplicate_clause_id" | "missing_clause_id" | "unknown_clause_id";

/** Checks parsed classification IDs against the server-owned candidate list. */
export function getSourceClassificationIdIssue(
  clauses: readonly SourceCandidateClause[],
  output: AiRawMultiSourceSourceOutput,
): SourceClassificationIdIssue | null {
  const expected = new Set(clauses.map((clause) => clause.clauseId));
  const seen = new Set<string>();
  for (const result of output.clauses) {
    if (!expected.has(result.clauseId)) return "unknown_clause_id";
    if (seen.has(result.clauseId)) return "duplicate_clause_id";
    seen.add(result.clauseId);
  }
  if (seen.size !== expected.size || [...expected].some((clauseId) => !seen.has(clauseId))) {
    return "missing_clause_id";
  }
  return null;
}

/** Verifies source-local quote/context spans and attaches server-owned source/finding IDs. */
export function guardMultiSourceAnalysis(
  input: MultiSourceAnalyzeRequest,
  extractions: SourceExtraction[],
  rawRelationships: AiRawMultiSourceRelationshipsOutput,
  model: string,
): MultiSourceAnalyzeResponse {
  const sources = input.sources.map((source, index) => ({
    sourceId: `source-${index + 1}`,
    label: source.label,
    text: source.text,
    extractionStatus: extractions[index]?.output.clauses.some((result) => result.findings.length > 0)
      ? "findings_extracted" as const
      : "no_findings_returned" as const,
  }));
  if (extractions.length !== sources.length || extractions.some((entry, index) => entry.sourceId !== sources[index]?.sourceId)) {
    throw invalidAiOutput("Source extraction results did not match the submitted source set.");
  }

  let findingIndex = 0;
  const clauseResults: MultiSourceClauseResult[] = [];
  const findings: MultiSourceFinding[] = extractions.flatMap((extraction) => {
    const source = sources.find((item) => item.sourceId === extraction.sourceId);
    if (!source) throw invalidAiOutput("Source extraction referenced an unknown source.");
    validateClauseClassifications(extraction);
    const clausesById = new Map(extraction.clauses.map((clause) => [clause.clauseId, clause]));
    const sourceFindings = extraction.output.clauses.flatMap((classification) => {
      const candidate = clausesById.get(classification.clauseId);
      if (!candidate) throw invalidAiOutput("Source extraction referenced an unknown clause.");
      if (classification.classification === "not_requirement" && classification.findings.length > 0) {
        throw invalidAiOutput("A non-requirement clause cannot produce findings.");
      }
      if (classification.classification !== "not_requirement" && classification.findings.length === 0) {
        throw invalidAiOutput("A requirement or ambiguous clause must be retained for review.");
      }
      const clauseFindings = classification.findings.map((rawFinding) => {
        findingIndex += 1;
        if (findingIndex > MAX_MULTI_SOURCE_FINDINGS) throw invalidAiOutput("AI returned too many findings.");
        const id = `finding-${findingIndex}`;
        const evidence = rawFinding.evidence ?? null;
        const context = candidate.context;
        let evidenceStatus: MultiSourceFinding["evidenceStatus"] = "unverified";
        let evidenceIssue: MultiSourceFinding["evidenceIssue"] = "missing_evidence";
        if (evidence && !source.text.includes(evidence)) {
          evidenceIssue = "quote_not_found";
        } else if (evidence && !candidate.text.includes(evidence)) {
          evidenceIssue = "quote_not_in_clause";
        } else if (evidence && context && !source.text.includes(context)) {
          evidenceIssue = "context_not_found";
        } else if (evidence && context && !context.includes(evidence)) {
          evidenceIssue = "quote_outside_context";
        } else if (evidence && context && !isCompleteSentenceContext(source.text, context)) {
          evidenceIssue = "incomplete_context";
        } else if (evidence && context) {
          evidenceStatus = evidence === context ? "context_matched" : "partial_context";
          evidenceIssue = null;
        }

        return {
          id,
          sourceId: source.sourceId,
          title: rawFinding.title,
          description: rawFinding.description,
          priority: rawFinding.priority,
          proposedClassification: classification.classification === "ambiguous" ? "unclear" : rawFinding.proposedClassification,
          // Preserve the model's quote exactly; only empty/whitespace-only values become null.
          evidence,
          evidenceContext: context,
          evidenceStatus,
          evidenceIssue,
          // Semantic support and classification remain AI proposals even when the source span matches.
          requiresHumanReview: true as const,
        };
      });
      clauseResults.push({
        sourceId: source.sourceId,
        clauseId: candidate.clauseId,
        originalText: candidate.text,
        originalContext: candidate.context,
        proposedClassification: classification.classification,
        findingIds: clauseFindings.map((finding) => finding.id),
        requiresHumanReview: true,
      });
      return clauseFindings;
    });
    if (sourceFindings.length > MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE) {
      throw invalidAiOutput("AI returned too many findings for one source.");
    }
    return sourceFindings;
  });

  const findingById = new Map(findings.map((finding) => [finding.id, finding]));
  const seenRelations = new Set<string>();
  const relationships = rawRelationships.relationships.map((relationship) => {
    if (relationship.findingIds.length !== 2 || new Set(relationship.findingIds).size !== 2) {
      throw invalidAiOutput("AI relationship must reference two distinct findings.");
    }
    const related = relationship.findingIds.map((id) => findingById.get(id));
    if (related.some((finding) => !finding)) throw invalidAiOutput("AI returned an unknown finding reference.");
    const actual = related as MultiSourceFinding[];
    if (new Set(actual.map((finding) => finding.sourceId)).size !== 2) {
      throw invalidAiOutput("AI relationships must compare findings from distinct sources.");
    }
    const key = [...relationship.findingIds].sort().join(":");
    if (seenRelations.has(key)) throw invalidAiOutput("AI returned duplicate or contradictory relationships for the same finding pair.");
    seenRelations.add(key);
    return { ...relationship, requiresHumanReview: true as const };
  });

  const sourceCoverage = sources.map((source) => {
    const sourceClauses = clauseResults.filter((clause) => clause.sourceId === source.sourceId);
    const findingByIdForCoverage = new Map(findings.map((finding) => [finding.id, finding]));
    const uncoveredClauseIds = sourceClauses
      .filter((clause) => clause.proposedClassification !== "not_requirement")
      .filter((clause) => !clause.findingIds.some((id) => {
        const status = findingByIdForCoverage.get(id)?.evidenceStatus;
        return status === "context_matched" || status === "partial_context";
      }))
      .map((clause) => clause.clauseId);
    const requirementProposals = sourceClauses.filter((clause) => clause.proposedClassification === "requirement").length;
    const ambiguousProposals = sourceClauses.filter((clause) => clause.proposedClassification === "ambiguous").length;
    const notRequirementProposals = sourceClauses.filter((clause) => clause.proposedClassification === "not_requirement").length;
    return {
      sourceId: source.sourceId,
      totalClauses: sourceClauses.length,
      classifiedClauses: sourceClauses.length,
      requirementProposals,
      ambiguousProposals,
      notRequirementProposals,
      clausesWithFindings: sourceClauses.filter((clause) => clause.findingIds.length > 0).length,
      uncoveredClauseIds,
      requiresHumanReview: true as const,
    };
  });

  const contextMatchedCount = findings.filter((finding) => finding.evidenceStatus === "context_matched").length;
  const partialContextCount = findings.filter((finding) => finding.evidenceStatus === "partial_context").length;
  const unverifiedCount = findings.filter((finding) => finding.evidenceStatus === "unverified").length;
  return MultiSourceAnalyzeResponseSchema.parse({
    sources: sources.map(({ sourceId, label, extractionStatus }) => ({ sourceId, label, extractionStatus })),
    clauses: clauseResults,
    findings,
    relationships,
    sourceCoverage,
    verification: { contextMatchedCount, partialContextCount, unverifiedCount, requiresHumanReview: true },
    meta: { model, analyzedAt: new Date().toISOString() },
  });
}

function isCompleteSentenceContext(sourceText: string, context: string): boolean {
  // Context boundaries are generated by the server splitter. Confirm only its
  // exact source presence here; do not reinterpret Unicode punctuation.
  return sourceText.includes(context);
}

function invalidAiOutput(message: string): AiServiceError {
  return new AiServiceError({ code: "AI_INVALID_RESPONSE", statusCode: 502, message });
}

function validateClauseClassifications(extraction: SourceExtraction): void {
  if (extraction.clauses.length > MAX_SOURCE_CANDIDATE_CLAUSES) {
    throw invalidAiOutput("Source contains too many clauses for complete analysis.");
  }
  const issue = getSourceClassificationIdIssue(extraction.clauses, extraction.output);
  if (issue === "unknown_clause_id") throw invalidAiOutput("AI returned an unknown source clause ID.");
  if (issue === "duplicate_clause_id") throw invalidAiOutput("AI returned a duplicate source clause ID.");
  if (issue === "missing_clause_id") throw invalidAiOutput("AI did not classify every source clause.");
}
