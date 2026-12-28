import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MultiSourceInput } from "../src/components/MultiSourceInput.js";
import { MultiSourceResults } from "../src/components/MultiSourceResults.js";
import { LiveWorkspace } from "../src/components/LiveWorkspace.js";
import {
  addSourceDraft,
  createSourceDraft,
  isLatestRequest,
  removeSourceDraft,
  SOURCE_INPUT_LIMITS,
  validateSourceDrafts,
} from "../src/lib/multiSourceDrafts.js";

const validResult = {
  sources: [
    { sourceId: "source-1", label: "Client email", extractionStatus: "findings_extracted" },
    { sourceId: "source-2", label: "Meeting notes", extractionStatus: "findings_extracted" },
  ],
  findings: [
    { id: "f1", sourceId: "source-1", title: "Payment support", description: "Payment support requested.", priority: "high", proposedClassification: "confirmed", evidence: "Support payments", evidenceContext: "Support payments.", evidenceStatus: "context_matched", evidenceIssue: null, requiresHumanReview: true },
    { id: "f2", sourceId: "source-2", title: "Payment exclusion", description: "Payment support excluded.", priority: "high", proposedClassification: "unclear", evidence: "No payment support", evidenceContext: "No payment support in phase one.", evidenceStatus: "partial_context", evidenceIssue: null, requiresHumanReview: true },
  ],
  clauses: [
    { sourceId: "source-1", clauseId: "source-1-clause-1", originalText: "Support payments.", originalContext: "Support payments.", proposedClassification: "requirement", findingIds: ["f1"], requiresHumanReview: true },
    { sourceId: "source-2", clauseId: "source-2-clause-1", originalText: "No payment support in phase one.", originalContext: "No payment support in phase one.", proposedClassification: "ambiguous", findingIds: ["f2"], requiresHumanReview: true },
  ],
  relationships: [{ kind: "conflict", findingIds: ["f1", "f2"], explanation: "The statements may differ.", requiresHumanReview: true }],
  sourceCoverage: [
    { sourceId: "source-1", totalClauses: 1, classifiedClauses: 1, requirementProposals: 1, ambiguousProposals: 0, notRequirementProposals: 0, clausesWithFindings: 1, uncoveredClauseIds: [], requiresHumanReview: true },
    { sourceId: "source-2", totalClauses: 1, classifiedClauses: 1, requirementProposals: 0, ambiguousProposals: 1, notRequirementProposals: 0, clausesWithFindings: 1, uncoveredClauseIds: [], requiresHumanReview: true },
  ],
  verification: { contextMatchedCount: 1, partialContextCount: 1, unverifiedCount: 0, requiresHumanReview: true },
  meta: { model: "test-model", analyzedAt: "2026-12-10T00:00:00.000Z" },
} as const;

describe("multi-source input drafts", () => {
  it("makes multi-source analysis visible as a distinct Live Workspace capability", () => {
    const html = renderToStaticMarkup(createElement(LiveWorkspace));
    assert.match(html, /Analyze Multiple Sources/);
    assert.match(html, /Bring together client emails, meeting notes and project documents/);
    assert.match(html, /2–4 text sources/);
    assert.match(html, /possible conflicts/);
    assert.match(html, /Preserve<\/span> source attribution and evidence/);
    assert.match(html, /BriefReady does not choose which source is correct/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /Add project sources/);
    assert.doesNotMatch(html, /Add 2–4 text sources/);
    assert.match(html, /class="br-workspace-scroll-root space-y-10"/);
    assert.match(html, /data-workspace-reveal="left"/);
    assert.match(html, /data-workspace-reveal="right"/);
    assert.match(html, /data-workspace-reveal="center"/);
  });

  it("starts with two sources, allows a maximum of four, and prevents removing below two", () => {
    let sources = [createSourceDraft("Email", "Text"), createSourceDraft("Notes", "Text")];
    sources = addSourceDraft(sources);
    sources = addSourceDraft(sources);
    assert.equal(sources.length, 4);
    assert.equal(addSourceDraft(sources).length, 4);
    sources = removeSourceDraft(sources, sources[0]!.draftId);
    sources = removeSourceDraft(sources, sources[0]!.draftId);
    assert.equal(sources.length, 2);
    assert.equal(removeSourceDraft(sources, sources[0]!.draftId).length, 2);
  });

  it("uses shared label, per-source, source-count, and aggregate limits without truncation", () => {
    const valid = [createSourceDraft("A", "🙂".repeat(10000)), createSourceDraft("B", "x")];
    assert.equal(validateSourceDrafts(valid).parsed.success, true);
    assert.equal(validateSourceDrafts(valid).sourceTextLengths[0], 10000);
    assert.equal(validateSourceDrafts([createSourceDraft("A", "🙂".repeat(10001)), createSourceDraft("B", "x")]).parsed.success, false);
    assert.equal(validateSourceDrafts([createSourceDraft(" ", "text"), createSourceDraft("B", "text")]).parsed.success, false);
    assert.equal(validateSourceDrafts([createSourceDraft("A", "x".repeat(10000)), createSourceDraft("B", "y".repeat(10001))]).parsed.success, false);
    assert.equal(SOURCE_INPUT_LIMITS.maxAggregateTextLength, 20000);
    assert.equal(validateSourceDrafts([createSourceDraft("🙂".repeat(100), "text"), createSourceDraft("B", "text")]).parsed.success, true);
    assert.equal(validateSourceDrafts([createSourceDraft("🙂".repeat(101), "text"), createSourceDraft("B", "text")]).parsed.success, false);
  });

  it("renders editable source labels/text, counts, add/remove controls and no-truncation guidance", () => {
    const sources = [createSourceDraft("Client email", "Please support payments."), createSourceDraft("Meeting notes", "Payment choice TBD.")];
    const html = renderToStaticMarkup(createElement(MultiSourceInput, {
      sources,
      onSourcesChange: () => {},
      onAnalyze: () => {},
      isLoading: false,
      error: null,
      isStale: false,
    }));
    assert.match(html, /Client email/);
    assert.match(html, /Please support payments/);
    assert.match(html, /Meeting notes/);
    assert.match(html, /Add 2–4 text sources/);
    assert.match(html, /Analyze sources/);
    assert.match(html, /Add source/);
    assert.match(html, /No content is truncated/);
  });
});

describe("multi-source result presentation", () => {
  it("groups findings under their returned source and labels proposals, evidence, and review status", () => {
    const html = renderToStaticMarkup(createElement(MultiSourceResults, { result: validResult as never, isStale: false }));
    const emailIndex = html.indexOf("Client email");
    const paymentIndex = html.indexOf("Payment support");
    const notesIndex = html.indexOf("Meeting notes");
    const exclusionIndex = html.indexOf("Payment exclusion");
    assert.ok(emailIndex >= 0 && paymentIndex > emailIndex && notesIndex > paymentIndex && exclusionIndex > notesIndex);
    assert.match(html, /AI proposal: confirmed/);
    assert.match(html, /Human review required/);
    assert.match(html, /Exact evidence returned/);
    assert.match(html, /Source context returned/);
    assert.match(html, /does not verify that an AI interpretation or classification is semantically correct/);
  });

  it("presents relationship suggestions and coverage without choosing a source or claiming semantic verification", () => {
    const html = renderToStaticMarkup(createElement(MultiSourceResults, { result: validResult as never, isStale: true }));
    assert.match(html, /Relationship suggestions/);
    assert.match(html, /AI suggestion: possible conflict/);
    assert.match(html, /Suggestions only · human review required/);
    assert.match(html, /does not select a winning source, resolve conflicts, or merge/);
    assert.match(html, /Clause review summary/);
    assert.match(html, /not human-verified results or a claim of semantic completeness/);
    assert.match(html, /AI proposal: requirement/);
    assert.match(html, /source inputs changed/);
  });

  it("labels needs-review relationship suggestions in plain language", () => {
    const reviewResult = {
      ...validResult,
      relationships: [{ kind: "needs_review", findingIds: ["f1", "f2"], explanation: "Their scope may differ.", requiresHumanReview: true }],
    };
    const html = renderToStaticMarkup(createElement(MultiSourceResults, { result: reviewResult as never, isStale: false }));
    assert.match(html, /AI suggestion: possible requires review/);
    assert.match(html, /Human review required/);
    assert.doesNotMatch(html, /needs_review/);
  });

  it("shows the caution warning when no findings were returned and does not imply the source had none", () => {
    const emptyResult = {
      ...validResult,
      sources: validResult.sources.map((source) => ({ ...source, extractionStatus: "no_findings_returned" as const })),
      findings: [],
      relationships: [],
      clauses: validResult.clauses.map((clause) => ({ ...clause, proposedClassification: "not_requirement" as const, findingIds: [] })),
      sourceCoverage: validResult.sourceCoverage.map((coverage) => ({ ...coverage, requirementProposals: 0, ambiguousProposals: 0, notRequirementProposals: 1, clausesWithFindings: 0, uncoveredClauseIds: [], requiresHumanReview: true as const })),
      verification: { contextMatchedCount: 0, partialContextCount: 0, unverifiedCount: 0, requiresHumanReview: true as const },
    };
    const html = renderToStaticMarkup(createElement(MultiSourceResults, { result: emptyResult as never, isStale: false }));
    assert.equal((html.match(/No requirements were extracted from this source\./g) ?? []).length, 2);
    assert.equal((html.match(/This does not establish that none are present\. Review the original source before proceeding\./g) ?? []).length, 2);
    assert.match(html, /1 of 1 candidates received AI classifications/);
    assert.doesNotMatch(html, /No requirements are present/);
  });

  it("keeps request freshness comparison guarded by the latest request identity", () => {
    assert.equal(isLatestRequest(3, 3), true);
    assert.equal(isLatestRequest(2, 3), false);
  });
});
