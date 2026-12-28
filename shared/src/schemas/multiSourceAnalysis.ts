import { z } from "zod";
import { RequirementPrioritySchema } from "./analyze.js";

// Four inputs cap pairwise comparisons at six while preserving a useful cross-source MVP.
export const MAX_ANALYSIS_SOURCES = 4;
export const MAX_SOURCE_LABEL_LENGTH = 100;
// Zod string max uses Unicode code points. Reuse the established 10k per-source limit;
// cap combined code points at 20k because no model context-window setting exists in this app.
export const MAX_SOURCE_TEXT_LENGTH = 10_000;
export const MAX_AGGREGATE_SOURCE_TEXT_LENGTH = 20_000;
// Bound total returned findings across sources under the existing 2,048-token extraction output budget.
export const MAX_MULTI_SOURCE_FINDINGS = 32;
// A single source may use the full aggregate allowance; the server enforces the aggregate limit.
export const MAX_MULTI_SOURCE_FINDINGS_PER_SOURCE = MAX_MULTI_SOURCE_FINDINGS;
export const MAX_MULTI_SOURCE_RELATIONSHIPS = 64;

export const SourceInputSchema = z.object({
  label: z.string().trim().min(1).max(MAX_SOURCE_LABEL_LENGTH),
  // Preserve exact input bytes for evidence verification; whitespace is validated, not normalized.
  text: z.string().max(MAX_SOURCE_TEXT_LENGTH).refine((text) => text.trim().length > 0, "Source text is required."),
}).strict();
export type SourceInput = z.infer<typeof SourceInputSchema>;

export const MultiSourceAnalyzeRequestSchema = z.object({
  sources: z.array(SourceInputSchema).min(2).max(MAX_ANALYSIS_SOURCES),
}).strict().superRefine((input, context) => {
  const aggregateLength = input.sources.reduce((sum, source) => sum + Array.from(source.text).length, 0);
  if (aggregateLength > MAX_AGGREGATE_SOURCE_TEXT_LENGTH) {
    context.addIssue({ code: "custom", message: `Combined source text must be ${MAX_AGGREGATE_SOURCE_TEXT_LENGTH.toLocaleString()} characters or fewer.`, path: ["sources"] });
  }
});
export type MultiSourceAnalyzeRequest = z.infer<typeof MultiSourceAnalyzeRequestSchema>;

export const SourceExtractionStatusSchema = z.enum(["findings_extracted", "no_findings_returned"]);
export type SourceExtractionStatus = z.infer<typeof SourceExtractionStatusSchema>;

export const SourceCatalogEntrySchema = z.object({
  sourceId: z.string().regex(/^source-[1-4]$/),
  label: z.string().trim().min(1).max(MAX_SOURCE_LABEL_LENGTH),
  // Describes the extractor output only; it does not claim the source lacks requirements.
  extractionStatus: SourceExtractionStatusSchema,
}).strict();
export type SourceCatalogEntry = z.infer<typeof SourceCatalogEntrySchema>;

export const MultiSourceFindingClassificationSchema = z.enum(["confirmed", "unclear", "missing"]);
export const MultiSourceEvidenceStatusSchema = z.enum(["context_matched", "partial_context", "unverified", "not_applicable"]);
export const MultiSourceEvidenceIssueSchema = z.enum(["missing_evidence", "quote_not_found", "quote_not_in_clause", "context_not_found", "quote_outside_context", "incomplete_context"]);
export const MultiSourceFindingSchema = z.object({
  id: z.string().trim().min(1).max(100),
  sourceId: z.string().regex(/^source-[1-4]$/),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(2000),
  priority: RequirementPrioritySchema,
  proposedClassification: MultiSourceFindingClassificationSchema,
  evidence: z.string().nullable(),
  evidenceContext: z.string().nullable(),
  evidenceStatus: MultiSourceEvidenceStatusSchema,
  evidenceIssue: MultiSourceEvidenceIssueSchema.nullable(),
  // The model's semantic classification is never deterministically verified by quote matching.
  requiresHumanReview: z.literal(true),
}).strict().superRefine((finding, context) => {
  if (finding.proposedClassification === "missing" && (finding.evidence !== null || finding.evidenceContext !== null || finding.evidenceStatus !== "not_applicable" || finding.evidenceIssue !== null)) {
    context.addIssue({ code: "custom", message: "Missing findings cannot carry evidence.", path: ["evidence"] });
  }
  if (finding.proposedClassification !== "missing" && finding.evidenceStatus === "not_applicable") {
    context.addIssue({ code: "custom", message: "Quoted findings require evidence verification status.", path: ["evidenceStatus"] });
  }
  if ((finding.evidenceStatus === "context_matched" || finding.evidenceStatus === "partial_context" || finding.evidenceStatus === "not_applicable") && finding.evidenceIssue !== null) {
    context.addIssue({ code: "custom", message: "Matched evidence cannot have a verification issue.", path: ["evidenceIssue"] });
  }
  if (finding.evidenceStatus === "unverified" && finding.evidenceIssue === null) {
    context.addIssue({ code: "custom", message: "Unverified evidence requires a reason.", path: ["verificationIssue"] });
  }
  if ((finding.evidenceStatus === "context_matched" || finding.evidenceStatus === "partial_context") && (!finding.evidence || !finding.evidenceContext)) {
    context.addIssue({ code: "custom", message: "Context-matched evidence requires both the original quote and context.", path: ["evidenceContext"] });
  }
  if (finding.evidenceStatus === "context_matched" && finding.evidence !== finding.evidenceContext) {
    context.addIssue({ code: "custom", message: "Context-matched evidence must include the complete context span.", path: ["evidence"] });
  }
  if (finding.evidenceStatus === "partial_context" && finding.evidence === finding.evidenceContext) {
    context.addIssue({ code: "custom", message: "Partial-context status requires an excerpt shorter than its context.", path: ["evidence"] });
  }
});
export type MultiSourceFinding = z.infer<typeof MultiSourceFindingSchema>;

export const MultiSourceClauseClassificationSchema = z.enum(["requirement", "not_requirement", "ambiguous"]);
export const MultiSourceClauseResultSchema = z.object({
  sourceId: z.string().regex(/^source-[1-4]$/),
  clauseId: z.string().trim().min(1).max(100),
  originalText: z.string().min(1).max(MAX_SOURCE_TEXT_LENGTH),
  originalContext: z.string().min(1).max(MAX_SOURCE_TEXT_LENGTH),
  proposedClassification: MultiSourceClauseClassificationSchema,
  findingIds: z.array(z.string().trim().min(1).max(100)).max(MAX_MULTI_SOURCE_FINDINGS),
  requiresHumanReview: z.literal(true),
}).strict();
export type MultiSourceClauseResult = z.infer<typeof MultiSourceClauseResultSchema>;

export const MultiSourceRelationshipSchema = z.object({
  kind: z.enum(["consistent", "conflict", "needs_review"]),
  findingIds: z.array(z.string().trim().min(1).max(100)).length(2),
  explanation: z.string().trim().min(1).max(1000),
  requiresHumanReview: z.literal(true),
}).strict();
export type MultiSourceRelationship = z.infer<typeof MultiSourceRelationshipSchema>;

export const SourceCoverageSchema = z.object({
  sourceId: z.string().regex(/^source-[1-4]$/),
  totalClauses: z.number().int().nonnegative(),
  classifiedClauses: z.number().int().nonnegative(),
  requirementProposals: z.number().int().nonnegative(),
  ambiguousProposals: z.number().int().nonnegative(),
  notRequirementProposals: z.number().int().nonnegative(),
  clausesWithFindings: z.number().int().nonnegative(),
  uncoveredClauseIds: z.array(z.string().max(100)).max(100),
  requiresHumanReview: z.literal(true),
}).strict();

export const MultiSourceAnalyzeResponseSchema = z.object({
  sources: z.array(SourceCatalogEntrySchema).min(2).max(MAX_ANALYSIS_SOURCES),
  clauses: z.array(MultiSourceClauseResultSchema).max(MAX_ANALYSIS_SOURCES * 100),
  findings: z.array(MultiSourceFindingSchema).max(MAX_MULTI_SOURCE_FINDINGS),
  relationships: z.array(MultiSourceRelationshipSchema).max(MAX_MULTI_SOURCE_RELATIONSHIPS),
  sourceCoverage: z.array(SourceCoverageSchema).max(MAX_ANALYSIS_SOURCES),
  verification: z.object({
    contextMatchedCount: z.number().int().nonnegative(),
    partialContextCount: z.number().int().nonnegative(),
    unverifiedCount: z.number().int().nonnegative(),
    requiresHumanReview: z.literal(true),
  }).strict(),
  meta: z.object({ model: z.string().min(1), analyzedAt: z.iso.datetime() }).strict(),
}).strict().superRefine((response, context) => {
  const sourceIds = response.sources.map((source) => source.sourceId);
  if (new Set(sourceIds).size !== sourceIds.length) {
    context.addIssue({ code: "custom", message: "Source IDs must be unique.", path: ["sources"] });
  }
  const findingIds = response.findings.map((finding) => finding.id);
  if (new Set(findingIds).size !== findingIds.length) {
    context.addIssue({ code: "custom", message: "Finding IDs must be unique.", path: ["findings"] });
  }
  const sourceIdSet = new Set(sourceIds);
  const findingById = new Map(response.findings.map((finding) => [finding.id, finding]));
  const clauseIds = response.clauses.map((clause) => clause.clauseId);
  if (new Set(clauseIds).size !== clauseIds.length) {
    context.addIssue({ code: "custom", message: "Clause IDs must be unique.", path: ["clauses"] });
  }
  const findingClauseOwners = new Map<string, string>();
  response.clauses.forEach((clause, index) => {
    if (!sourceIdSet.has(clause.sourceId)) {
      context.addIssue({ code: "custom", message: "Clause references an unknown source.", path: ["clauses", index, "sourceId"] });
    }
    if (!clause.clauseId.startsWith(`${clause.sourceId}-clause-`)) {
      context.addIssue({ code: "custom", message: "Clause ID must match its server-assigned source.", path: ["clauses", index, "clauseId"] });
    }
    if (clause.findingIds.some((id) => !findingById.has(id))) {
      context.addIssue({ code: "custom", message: "Clause references an unknown finding.", path: ["clauses", index, "findingIds"] });
    }
    if (clause.findingIds.some((id) => findingById.get(id)?.sourceId !== clause.sourceId)) {
      context.addIssue({ code: "custom", message: "Clause findings must belong to the same source.", path: ["clauses", index, "findingIds"] });
    }
    clause.findingIds.forEach((id) => {
      if (findingClauseOwners.has(id)) {
        context.addIssue({ code: "custom", message: "A finding can belong to only one candidate clause.", path: ["clauses", index, "findingIds"] });
      }
      findingClauseOwners.set(id, clause.clauseId);
    });
    if (clause.proposedClassification === "not_requirement" && clause.findingIds.length > 0) {
      context.addIssue({ code: "custom", message: "Proposed non-requirements cannot be linked to findings.", path: ["clauses", index, "findingIds"] });
    }
    if (clause.proposedClassification !== "not_requirement" && clause.findingIds.length === 0) {
      context.addIssue({ code: "custom", message: "Requirement and ambiguous proposals must retain findings.", path: ["clauses", index, "findingIds"] });
    }
  });
  response.findings.forEach((finding, index) => {
    const linkedClauses = response.clauses.filter((clause) => clause.findingIds.includes(finding.id));
    if (linkedClauses.length === 0 || linkedClauses.some((clause) => clause.sourceId !== finding.sourceId)) {
      context.addIssue({ code: "custom", message: "Finding must be linked to a clause from the same source.", path: ["findings", index, "sourceId"] });
    }
    if (linkedClauses.some((clause) => finding.evidenceContext !== clause.originalContext)) {
      context.addIssue({ code: "custom", message: "Finding context must match its server-assigned clause context.", path: ["findings", index, "evidenceContext"] });
    }
    if (finding.evidenceStatus !== "unverified" && finding.evidence !== null && linkedClauses.some((clause) => !clause.originalText.includes(finding.evidence!))) {
      context.addIssue({ code: "custom", message: "Verified finding evidence must belong to its assigned candidate clause.", path: ["findings", index, "evidence"] });
    }
  });
  response.sources.forEach((source, index) => {
    const hasFindings = response.findings.some((finding) => finding.sourceId === source.sourceId);
    const expectedStatus = hasFindings ? "findings_extracted" : "no_findings_returned";
    if (source.extractionStatus !== expectedStatus) {
      context.addIssue({ code: "custom", message: "Source extraction status must match the returned findings.", path: ["sources", index, "extractionStatus"] });
    }
  });
  response.findings.forEach((finding, index) => {
    if (!sourceIdSet.has(finding.sourceId)) {
      context.addIssue({ code: "custom", message: "Finding references an unknown source.", path: ["findings", index, "sourceId"] });
    }
  });
  const relationshipKeys = new Set<string>();
  const pairKinds = new Map<string, string>();
  response.relationships.forEach((relationship, index) => {
    const uniqueIds = new Set(relationship.findingIds);
    const related = relationship.findingIds.map((id) => findingById.get(id));
    if (uniqueIds.size !== relationship.findingIds.length || related.some((finding) => !finding)) {
      context.addIssue({ code: "custom", message: "Relationship references must identify existing findings exactly once.", path: ["relationships", index, "findingIds"] });
      return;
    }
    if (new Set(related.map((finding) => finding!.sourceId)).size < 2) {
      context.addIssue({ code: "custom", message: "Relationships must compare findings from distinct sources.", path: ["relationships", index, "findingIds"] });
    }
    const sortedIds = [...relationship.findingIds].sort();
    const key = sortedIds.join(",");
    if (relationshipKeys.has(key)) {
      context.addIssue({ code: "custom", message: "Duplicate or contradictory relationships are not allowed.", path: ["relationships", index] });
    }
    relationshipKeys.add(key);
    const pairKey = `${sortedIds[0]}:${sortedIds[1]}`;
    const previousKind = pairKinds.get(pairKey);
    if (previousKind && previousKind !== relationship.kind) {
      context.addIssue({ code: "custom", message: "The same finding pair cannot be both consistent and conflicting.", path: ["relationships", index, "kind"] });
    }
    pairKinds.set(pairKey, relationship.kind);
  });
  const coverageIds = response.sourceCoverage.map((coverage) => coverage.sourceId);
  if (new Set(coverageIds).size !== coverageIds.length || coverageIds.length !== sourceIds.length || sourceIds.some((id) => !coverageIds.includes(id))) {
    context.addIssue({ code: "custom", message: "Coverage must contain exactly one entry for each source.", path: ["sourceCoverage"] });
  }
  response.sources.forEach((source, index) => {
    const coverage = response.sourceCoverage.find((item) => item.sourceId === source.sourceId);
    const sourceClauses = response.clauses.filter((clause) => clause.sourceId === source.sourceId);
    if (coverage && (coverage.totalClauses !== sourceClauses.length || coverage.classifiedClauses !== sourceClauses.length)) {
      context.addIssue({ code: "custom", message: "Every candidate clause must be represented in the source summary.", path: ["sourceCoverage", index] });
    }
    if (coverage && coverage.requiresHumanReview !== true) {
      context.addIssue({ code: "custom", message: "Clause classifications always require human review.", path: ["sourceCoverage", index, "requiresHumanReview"] });
    }
    if (coverage && coverage.clausesWithFindings !== sourceClauses.filter((clause) => clause.findingIds.length > 0).length) {
      context.addIssue({ code: "custom", message: "Finding counts must match clause links.", path: ["sourceCoverage", index, "clausesWithFindings"] });
    }
    if (coverage && (
      coverage.requirementProposals !== sourceClauses.filter((clause) => clause.proposedClassification === "requirement").length ||
      coverage.ambiguousProposals !== sourceClauses.filter((clause) => clause.proposedClassification === "ambiguous").length ||
      coverage.notRequirementProposals !== sourceClauses.filter((clause) => clause.proposedClassification === "not_requirement").length
    )) {
      context.addIssue({ code: "custom", message: "Classification counts must match the visible clause proposals.", path: ["sourceCoverage", index] });
    }
    const expectedWithoutEvidence = sourceClauses
      .filter((clause) => clause.proposedClassification !== "not_requirement")
      .filter((clause) => !clause.findingIds.some((id) => {
        const status = findingById.get(id)?.evidenceStatus;
        return status === "context_matched" || status === "partial_context";
      }))
      .map((clause) => clause.clauseId).sort();
    if (coverage && JSON.stringify([...coverage.uncoveredClauseIds].sort()) !== JSON.stringify(expectedWithoutEvidence)) {
      context.addIssue({ code: "custom", message: "Uncovered clause IDs must match source-verified evidence.", path: ["sourceCoverage", index, "uncoveredClauseIds"] });
    }
    if (source.extractionStatus === "no_findings_returned" && sourceClauses.some((clause) => clause.findingIds.length > 0)) {
      context.addIssue({ code: "custom", message: "Source status must reflect its clause finding links.", path: ["sources", index, "extractionStatus"] });
    }
  });
});
export type MultiSourceAnalyzeResponse = z.infer<typeof MultiSourceAnalyzeResponseSchema>;
