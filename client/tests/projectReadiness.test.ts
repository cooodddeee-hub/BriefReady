import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PROJECT_TYPE_OPTIONS,
  assessProjectReadiness,
  collectReadinessFindings,
  getProjectDecisionMap,
  type DecisionReviewStatus,
  type ProjectType,
} from "@briefready/shared";

describe("project decision maps", () => {
  it("provides all six explicitly selectable project types with non-empty maps", () => {
    assert.deepEqual(PROJECT_TYPE_OPTIONS.map((option) => option.id), [
      "website",
      "ecommerce",
      "mobile_application",
      "api_backend",
      "general_software",
      "other",
    ]);
    for (const option of PROJECT_TYPE_OPTIONS) {
      const map = getProjectDecisionMap(option.id);
      assert.ok(map.length > 0);
      assert.equal(new Set(map.map((item) => item.id)).size, map.length);
    }
    assert.ok(getProjectDecisionMap("website").some((item) => item.title === "Responsive requirements"));
    assert.ok(getProjectDecisionMap("ecommerce").some((item) => item.title === "Payment methods"));
    assert.ok(getProjectDecisionMap("mobile_application").some((item) => item.title === "Target platforms"));
    assert.ok(getProjectDecisionMap("api_backend").some((item) => item.title === "Authentication"));
    assert.ok(getProjectDecisionMap("general_software").some((item) => item.title === "Acceptance criteria"));
  });
});
describe("project readiness assessment", () => {
  it("calculates full, half, and zero points and keeps unreviewed decisions in the denominator", () => {
    const type: ProjectType = "general_software";
    const map = getProjectDecisionMap(type);
    const reviews: Record<string, DecisionReviewStatus> = {
      objectives: "confirmed_sufficiently_specified",
      target_users: "confirmed_partially_specified",
      core_functionality: "needs_clarification",
      deliverables: "pending_review",
    };
    const result = assessProjectReadiness(type, [], reviews);
    assert.equal(result.pointsEarned, 1.5);
    assert.equal(result.applicableDecisionCount, map.length);
    assert.equal(result.score, Math.round((1.5 / map.length) * 100));
    assert.equal(result.pendingDecisionCount, map.length - 3);
    assert.equal(result.reviewedDecisionCount, 3);
    assert.equal(result.isProvisional, true);
  });

  it("excludes only explicit not-applicable decisions and returns an empty score denominator safely", () => {
    const map = getProjectDecisionMap("general_software");
    const allNotApplicable: Record<string, DecisionReviewStatus> = Object.fromEntries(map.map((item) => [item.id, "not_applicable"]));
    const result = assessProjectReadiness("general_software", [], allNotApplicable);
    assert.equal(result.score, null);
    assert.equal(result.applicableDecisionCount, 0);
    assert.equal(result.notApplicableDecisionCount, map.length);
    assert.equal(result.isProvisional, false);
  });

  it("does not let AI proposals count as human-confirmed decisions", () => {
    const findings = [{
      id: "finding-1",
      sourceId: "source-1",
      sourceLabel: "Client email",
      title: "Mobile-friendly website",
      description: "The website should work on mobile devices.",
      proposedClassification: "confirmed" as const,
      evidence: "The website should be mobile-friendly",
      evidenceContext: "The website should be mobile-friendly.",
      evidenceStatus: "partial_context" as const,
      relatedRelationshipKinds: [],
    }];
    const result = assessProjectReadiness("website", findings);
    const responsive = result.decisions.find((item) => item.decision.id === "responsive");
    assert.ok(responsive);
    assert.equal(responsive.evidenceAssessment, "evidence_identified");
    assert.equal(responsive.reviewStatus, "pending_review");
    assert.equal(responsive.requiresHumanReview, true);
    assert.equal(result.pointsEarned, 0);
  });

  it("surfaces unresolved multi-source conflicts as clarification-needed evidence while preserving source references", () => {
    const findings = [
      {
        id: "finding-1", sourceId: "source-1", sourceLabel: "Email", title: "Payment excluded",
        description: "Online payments must not be included.", proposedClassification: "confirmed" as const,
        evidence: "Online payments must not be included", evidenceContext: "Online payments must not be included.",
        evidenceStatus: "partial_context" as const, relatedRelationshipKinds: ["conflict" as const],
      },
      {
        id: "finding-2", sourceId: "source-2", sourceLabel: "Meeting notes", title: "Payment required",
        description: "Online payments are required.", proposedClassification: "confirmed" as const,
        evidence: "Online payments are required", evidenceContext: "Online payments are required.",
        evidenceStatus: "partial_context" as const, relatedRelationshipKinds: ["conflict" as const],
      },
    ];
    const result = assessProjectReadiness("ecommerce", findings);
    const payment = result.decisions.find((item) => item.decision.id === "payments");
    assert.ok(payment);
    assert.equal(payment.evidenceAssessment, "needs_clarification");
    assert.deepEqual(payment.evidenceReferences.map((item) => item.sourceLabel), ["Email", "Meeting notes"]);
    assert.deepEqual(payment.evidenceReferences.map((item) => item.sourceId), ["source-1", "source-2"]);
  });

  it("keeps unverified and missing findings visible without treating their quotes as valid evidence", () => {
    const findings = [{
      id: "finding-9", sourceId: "source-1", sourceLabel: "Client email", title: "Deployment",
      description: "Hosting and deployment details are missing.", proposedClassification: "unverified" as const,
      evidence: "made up hosting quote", evidenceContext: null, evidenceStatus: "unverified" as const,
      relatedRelationshipKinds: [],
    }];
    const result = assessProjectReadiness("website", findings);
    const hosting = result.decisions.find((item) => item.decision.id === "hosting");
    assert.ok(hosting);
    assert.equal(hosting.evidenceAssessment, "needs_clarification");
    assert.equal(hosting.evidenceReferences[0]?.evidence, "made up hosting quote");
    assert.equal(hosting.evidenceReferences[0]?.evidenceStatus, "unverified");
  });

  it("associates all five exact website page-title findings and preserves every source quote once", () => {
    const pages = ["Home", "Portfolio", "About", "Services", "Contact"].map((page) => ({
      id: `page-${page.toLocaleLowerCase()}`,
      sourceId: null,
      sourceLabel: "Original client request",
      title: page,
      description: `The ${page} page is required.`,
      proposedClassification: "confirmed" as const,
      evidence: `Include the ${page} page.`,
      evidenceContext: `Include the ${page} page.`,
      evidenceStatus: "verified" as const,
      relatedRelationshipKinds: [],
    }));
    const result = assessProjectReadiness("website", [...pages, pages[0]!]);
    const requiredPages = result.decisions.find((item) => item.decision.id === "pages");
    assert.ok(requiredPages);
    assert.deepEqual(requiredPages.evidenceReferences.map((item) => item.findingId), pages.map((item) => item.id));
    assert.deepEqual(requiredPages.evidenceReferences.map((item) => item.evidence), pages.map((item) => item.evidence));
    assert.ok(requiredPages.evidenceReferences.every((item) => item.sourceLabel === "Original client request" && item.sourceId === null));
    assert.equal(requiredPages.evidenceAssessment, "evidence_identified");
  });

  it("maps photography provision to Content and Assets without claiming all content is supplied", () => {
    const photoFinding = {
      id: "content-photos",
      sourceId: null,
      sourceLabel: "Original client request",
      title: "Photography assets provided by client",
      description: "The client will provide all photography assets.",
      proposedClassification: "confirmed" as const,
      evidence: "The client will provide all photography assets.",
      evidenceContext: "The client will provide all photography assets.",
      evidenceStatus: "verified" as const,
      relatedRelationshipKinds: [],
    };
    const result = assessProjectReadiness("website", [photoFinding]);
    const content = result.decisions.find((item) => item.decision.id === "content");
    assert.ok(content);
    assert.equal(content.evidenceReferences.length, 1);
    assert.equal(content.evidenceReferences[0]?.findingId, "content-photos");
    assert.equal(content.evidenceReferences[0]?.evidence, photoFinding.evidence);
    assert.equal(content.evidenceAssessment, "partially_specified");
  });

  it("maps a missing Analytics Integration finding to Integrations and keeps it in needs-clarification", () => {
    const result = assessProjectReadiness("website", [{
      id: "missing-analytics",
      sourceId: null,
      sourceLabel: "Original client request",
      title: "Analytics Integration",
      description: "No decision has been made about analytics integration.",
      proposedClassification: "missing",
      evidence: null,
      evidenceContext: null,
      evidenceStatus: "not_applicable",
      relatedRelationshipKinds: [],
    }]);
    const integrations = result.decisions.find((item) => item.decision.id === "integrations");
    assert.ok(integrations);
    assert.equal(integrations.evidenceAssessment, "needs_clarification");
    assert.equal(integrations.evidenceReferences.length, 1);
    assert.equal(integrations.evidenceReferences[0]?.findingId, "missing-analytics");
    assert.equal(integrations.evidenceReferences[0]?.proposedClassification, "missing");
    assert.equal(integrations.evidenceReferences[0]?.evidence, null);
    assert.equal(integrations.evidenceReferences[0]?.sourceLabel, "Original client request");
  });

  it("maps equivalent multi-source requirements separately with each source attribution intact", () => {
    const multi = {
      sources: [
        { sourceId: "source-1", label: "Client email", extractionStatus: "findings_extracted" },
        { sourceId: "source-2", label: "Meeting notes", extractionStatus: "findings_extracted" },
      ],
      findings: [
        { id: "source-one-photos", sourceId: "source-1", title: "Photography assets", description: "Client supplies photography assets.", priority: "high", proposedClassification: "confirmed", evidence: "Client supplies photography assets", evidenceContext: "Client supplies photography assets.", evidenceStatus: "partial_context", evidenceIssue: null, requiresHumanReview: true },
        { id: "source-two-analytics", sourceId: "source-2", title: "Analytics integration", description: "Analytics integration has not been decided.", priority: "medium", proposedClassification: "missing", evidence: null, evidenceContext: null, evidenceStatus: "not_applicable", evidenceIssue: null, requiresHumanReview: true },
      ],
      relationships: [],
    } as never;
    const result = assessProjectReadiness("website", collectReadinessFindings({ kind: "multi", analysis: multi }));
    const content = result.decisions.find((item) => item.decision.id === "content");
    const integrations = result.decisions.find((item) => item.decision.id === "integrations");
    assert.equal(content?.evidenceReferences[0]?.sourceId, "source-1");
    assert.equal(content?.evidenceReferences[0]?.sourceLabel, "Client email");
    assert.equal(content?.evidenceReferences[0]?.evidence, "Client supplies photography assets");
    assert.equal(content?.evidenceAssessment, "partially_specified");
    assert.equal(integrations?.evidenceAssessment, "needs_clarification");
    assert.equal(integrations?.evidenceReferences[0]?.sourceId, "source-2");
    assert.equal(integrations?.evidenceReferences[0]?.sourceLabel, "Meeting notes");
  });

  it("rejects unrelated keyword overlap and avoids duplicate evidence associations", () => {
    const unrelated = {
      id: "marketing-note",
      sourceId: null,
      sourceLabel: "Original client request",
      title: "Marketing note",
      description: "The portfolio review is scheduled for the project team.",
      proposedClassification: "confirmed" as const,
      evidence: "We will review the portfolio next week.",
      evidenceContext: "We will review the portfolio next week.",
      evidenceStatus: "verified" as const,
      relatedRelationshipKinds: [],
    };
    const result = assessProjectReadiness("website", [unrelated, unrelated]);
    const pages = result.decisions.find((item) => item.decision.id === "pages");
    assert.ok(pages);
    assert.equal(pages.evidenceAssessment, "not_identified");
    assert.equal(pages.evidenceReferences.length, 0);
  });

  it("maps single and multi-source findings without changing their source provenance", () => {
    const multi = {
      sources: [{ sourceId: "source-1", label: "Email", extractionStatus: "findings_extracted" }],
      findings: [{
        id: "finding-1", sourceId: "source-1", title: "Contact form", description: "A contact form is required.",
        priority: "high", proposedClassification: "confirmed", evidence: "contact form", evidenceContext: "Add a contact form",
        evidenceStatus: "partial_context", evidenceIssue: null, requiresHumanReview: true,
      }],
      relationships: [],
    } as never;
    const mapped = collectReadinessFindings({ kind: "multi", analysis: multi });
    assert.equal(mapped[0]?.sourceLabel, "Email");
    assert.equal(mapped[0]?.sourceId, "source-1");
    assert.equal(mapped[0]?.evidence, "contact form");

    const single = collectReadinessFindings({
      kind: "single",
      analysis: {
        confirmed: [{ id: "confirmed-1", title: "Contact form", description: "Form requested.", priority: "high", evidence: "Add a contact form", verified: true }],
        unclear: [], missing: [], needsReview: [],
        verification: { verifiedCount: 1, unverifiedCount: 0, requiresHumanReview: true },
        meta: { model: "test", analyzedAt: "2026-12-01T00:00:00.000Z" },
      },
    });
    assert.equal(single[0]?.sourceLabel, "Original client request");
    assert.equal(single[0]?.sourceId, null);
  });
});
