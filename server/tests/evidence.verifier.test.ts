import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { verifyAnalysisRequirements } from "../src/ai/evidence.verifier.js";

const SAMPLE_REQUEST =
  "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP. Add all important features like a menu page, contact info, and maybe online ordering if that's easy.";

const TEST_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

describe("verifyAnalysisRequirements", () => {
  it("accepts valid confirmed and unclear requirements with exact evidence and missing requirements with null evidence", () => {
    const result = verifyAnalysisRequirements(
      {
        confirmed: [
          {
            id: "conf-1",
            title: "Menu page",
            description: "Website must include a menu page.",
            priority: "high",
            evidence: "a menu page",
          },
          {
            id: "conf-2",
            title: "Contact information",
            description: "Website must include restaurant contact details.",
            priority: "high",
            evidence: "contact info",
          },
        ],
        unclear: [
          {
            id: "uncl-1",
            title: "Modern and simple design",
            description: "Visual style expectations are subjective.",
            priority: "medium",
            evidence: "modern website for my restaurant. Keep it simple",
          },
          {
            id: "uncl-2",
            title: "Urgent timeline",
            description: "ASAP does not specify a calendar deadline.",
            priority: "high",
            evidence: "ready ASAP",
          },
        ],
        missing: [
          {
            id: "miss-1",
            title: "Target launch date",
            description: "Exact delivery deadline is not stated.",
            priority: "high",
            evidence: null,
          },
        ],
      },
      SAMPLE_REQUEST,
      TEST_MODEL,
    );

    assert.equal(result.confirmed.length, 2);
    assert.equal(result.confirmed[0]?.verified, true);
    assert.equal(result.confirmed[0]?.evidence, "a menu page");

    assert.equal(result.unclear.length, 2);
    assert.equal(result.unclear[0]?.verified, true);
    assert.equal(result.unclear[1]?.evidence, "ready ASAP");

    assert.equal(result.missing.length, 1);
    assert.equal(result.missing[0]?.evidence, null);

    assert.equal(result.needsReview.length, 0);
    assert.deepEqual(result.verification, {
      verifiedCount: 4,
      unverifiedCount: 0,
      requiresHumanReview: false,
    });
  });

  it("flags confirmed requirements with an incorrect evidence quote and removes them from confirmed", () => {
    const result = verifyAnalysisRequirements(
      {
        confirmed: [
          {
            id: "conf-1",
            title: "Menu page",
            description: "Include a menu page.",
            priority: "high",
            evidence: "a menu page",
          },
          {
            id: "conf-bad",
            title: "POS integration",
            description: "Integrate with Square POS.",
            priority: "medium",
            evidence: "must integrate with Square POS",
          },
        ],
        unclear: [],
        missing: [],
      },
      SAMPLE_REQUEST,
      TEST_MODEL,
    );

    assert.equal(result.confirmed.length, 1);
    assert.equal(result.confirmed[0]?.id, "conf-1");

    assert.equal(result.needsReview.length, 1);
    assert.deepEqual(result.needsReview[0], {
      id: "conf-bad",
      title: "POS integration",
      description: "Integrate with Square POS.",
      priority: "medium",
      evidence: "must integrate with Square POS",
      originalClassification: "confirmed",
      verified: false,
      verificationIssue: "quote_not_found",
    });

    assert.deepEqual(result.verification, {
      verifiedCount: 1,
      unverifiedCount: 1,
      requiresHumanReview: true,
    });
  });

  it("flags confirmed and unclear requirements without evidence and never fabricates quotes", () => {
    const result = verifyAnalysisRequirements(
      {
        confirmed: [
          {
            id: "conf-null",
            title: "Mobile responsive",
            description: "Must work on mobile.",
            priority: "high",
            evidence: null,
          },
        ],
        unclear: [
          {
            id: "uncl-blank",
            title: "Online ordering",
            description: "Conditional feature.",
            priority: "medium",
            evidence: "   ",
          },
        ],
        missing: [],
      },
      SAMPLE_REQUEST,
      TEST_MODEL,
    );

    assert.equal(result.confirmed.length, 0);
    assert.equal(result.unclear.length, 0);
    assert.equal(result.needsReview.length, 2);

    assert.equal(result.needsReview[0]?.originalClassification, "confirmed");
    assert.equal(result.needsReview[0]?.verificationIssue, "missing_evidence");
    assert.equal(result.needsReview[0]?.evidence, null);

    assert.equal(result.needsReview[1]?.originalClassification, "unclear");
    assert.equal(result.needsReview[1]?.verificationIssue, "missing_evidence");
    assert.equal(result.needsReview[1]?.verified, false);
    assert.equal(result.verification.requiresHumanReview, true);
  });

  it("enforces null evidence on missing requirements even if AI returns a quote", () => {
    const result = verifyAnalysisRequirements(
      {
        confirmed: [],
        unclear: [],
        missing: [
          {
            id: "miss-1",
            title: "Budget constraints",
            description: "No project budget was mentioned.",
            priority: "medium",
            evidence: "some fabricated quote",
          },
        ],
      },
      SAMPLE_REQUEST,
      TEST_MODEL,
    );

    assert.equal(result.missing.length, 1);
    assert.equal(result.missing[0]?.evidence, null);
  });
});
