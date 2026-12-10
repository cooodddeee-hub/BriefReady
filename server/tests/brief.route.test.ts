import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { AnalyzeResponse, BriefGenerateResponse, ClarificationQuestion, QuestionResolutionRecord } from "@briefready/shared";
import {
  normalizeAndVerifyProjectBrief,
  normalizeMilestoneTargetTiming,
  normalizeProjectTitle,
} from "../src/ai/brief.guard.js";
import { createCloudflareAiService } from "../src/ai/cloudflare.service.js";
import { createApp } from "../src/app.js";

const RESTAURANT_REQUEST =
  "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP. Add a menu page and contact information. Maybe online ordering if that is easy. We also need table booking eventually.";

const SAMPLE_ANALYSIS: AnalyzeResponse = {
  confirmed: [
    {
      id: "conf-1",
      title: "Menu Page",
      description: "Website must include a menu page.",
      priority: "high",
      evidence: "Add a menu page",
      verified: true,
    },
    {
      id: "conf-2",
      title: "Contact Information",
      description: "Website must include restaurant contact information.",
      priority: "high",
      evidence: "contact information",
      verified: true,
    },
  ],
  unclear: [
    {
      id: "uncl-1",
      title: "ASAP Timeline",
      description: "Target launch date is undefined.",
      priority: "high",
      evidence: "ready ASAP",
      verified: true,
    },
    {
      id: "uncl-2",
      title: "Online Ordering",
      description: "Conditional feature if easy.",
      priority: "low",
      evidence: "Maybe online ordering if that is easy",
      verified: true,
    },
    {
      id: "uncl-3",
      title: "Table Booking",
      description: "Future-phase requirement without timeline.",
      priority: "low",
      evidence: "We also need table booking eventually",
      verified: true,
    },
  ],
  missing: [
    {
      id: "miss-1",
      title: "Target Launch Date",
      description: "No concrete launch date provided.",
      priority: "high",
      evidence: null,
    },
  ],
  needsReview: [],
  verification: {
    verifiedCount: 5,
    unverifiedCount: 0,
    requiresHumanReview: false,
  },
  coverage: {
    totalClauses: 6,
    coveredClauses: 6,
    uncoveredClauses: [],
    completeCoverage: true,
  },
  meta: {
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    analyzedAt: "2026-12-05T17:00:00.000Z",
  },
};

function makeService(fetchFn?: typeof fetch, timeoutMs = 500) {
  return createCloudflareAiService({
    config: {
      accountId: "test-account-id",
      apiToken: "test-secret-token",
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      timeoutMs,
      maxTokens: 2800,
      retryDelayMs: 0,
    },
    fetchFn,
  });
}

function makeRawBriefPayload(overrides: Record<string, unknown> = {}) {
  return {
    projectTitle: "Restaurant Website MVP",
    projectOverview:
      "A clean website for the restaurant featuring a menu page and contact information, with conditional and future features flagged for confirmation.",
    clientGoals: [
      {
        id: "goal-1",
        text: "Present the restaurant menu and contact information online.",
        status: "confirmed",
        relatedRequirementId: "conf-1",
        evidence: "Add a menu page",
      },
    ],
    confirmedRequirements: [
      {
        id: "cr-1",
        text: "Dedicated menu page for restaurant offerings.",
        status: "confirmed",
        relatedRequirementId: "conf-1",
        evidence: "Add a menu page",
      },
      {
        id: "cr-2",
        text: "Contact information page or section.",
        status: "confirmed",
        relatedRequirementId: "conf-2",
        evidence: "contact information",
      },
    ],
    proposedDeliverables: [
      {
        id: "del-1",
        text: "Responsive restaurant website with Menu and Contact pages.",
        status: "proposed",
        relatedRequirementId: "none",
        evidence: "none",
      },
    ],
    scopeIncluded: [
      {
        id: "inc-1",
        text: "Menu page implementation.",
        status: "confirmed",
        relatedRequirementId: "conf-1",
        evidence: "Add a menu page",
      },
    ],
    scopeExcluded: [],
    timelineAndMilestones: [
      {
        id: "ms-1",
        title: "Phase 1 Website Launch",
        targetTiming: "To Be Confirmed",
        status: "to_be_confirmed",
        relatedRequirementId: "miss-1",
        evidence: "none",
      },
    ],
    budget: {
      mentionedInRequest: false,
      summary: "To Be Confirmed",
      status: "to_be_confirmed",
      evidence: "none",
    },
    technicalRequirements: [
      {
        id: "tech-1",
        text: "Mobile-friendly responsive layout.",
        status: "proposed",
        relatedRequirementId: "none",
        evidence: "none",
      },
    ],
    unresolvedDecisions: [
      {
        id: "ud-1",
        topic: "Online Ordering Inclusion",
        detail: "Confirm whether online ordering belongs in Phase 1.",
        relatedRequirementId: "uncl-2",
        evidence: "Maybe online ordering if that is easy",
      },
    ],
    acceptanceCriteria: [
      {
        id: "ac-1",
        text: "Menu page and contact details render cleanly on desktop and mobile.",
        status: "proposed",
        relatedRequirementId: "conf-1",
        evidence: "Add a menu page",
      },
    ],
    ...overrides,
  };
}

describe("Project Brief grounding guard (normalizeAndVerifyProjectBrief)", () => {
  const questionContext = (records: QuestionResolutionRecord[]): ClarificationQuestion[] => records.map((record) => ({
    id: record.questionId,
    question: record.questionText,
    relatedRequirementId: record.relatedRequirementId,
    category: "scope",
    priority: "medium",
    whyItMatters: "This affects project scope.",
    suggestedOptions: null,
  }));

  it("keeps multiple answers for one requirement separate from original evidence and leaves the source analysis unchanged", () => {
    const sourceAnalysis = structuredClone(SAMPLE_ANALYSIS);
    const records: QuestionResolutionRecord[] = ["q-ordering", "q-payment"].map((questionId, index) => ({
      questionId,
      questionText: index === 0 ? "Include ordering?" : "Which payment provider?",
      relatedRequirementId: "uncl-2",
      answer: index === 0 ? "Include it." : "Use Stripe.",
      answerStatus: "answered",
      resolutionStatus: "resolved",
      disposition: "include",
      interpretation: index === 0 ? "Ordering is included." : "Stripe is selected.",
      followUpQuestion: null,
      source: "user_answer",
      updatedAt: "2026-12-10T00:00:00.000Z",
    }));
    const result = normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      sourceAnalysis,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      records,
      questionContext(records),
    );
    assert.deepEqual(result.brief.userProvidedAnswers, records);
    assert.equal(result.brief.unresolvedDecisions.some((item) => item.relatedRequirementId === "uncl-2"), false);
    assert.equal(result.brief.confirmedRequirements.some((item) => item.evidence === "Use Stripe."), false);
    assert.deepEqual(sourceAnalysis, SAMPLE_ANALYSIS);
  });

  it("keeps a requirement unresolved when related answers are not all resolved", () => {
    const records: QuestionResolutionRecord[] = [
      { questionId: "q-include", questionText: "Include?", relatedRequirementId: "uncl-2", answer: "Include.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include", interpretation: "Include it.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z" },
      { questionId: "q-timing", questionText: "When?", relatedRequirementId: "uncl-2", answer: "Maybe later.", answerStatus: "answered", resolutionStatus: "partially_resolved", disposition: "defer", interpretation: "Timing is still unclear.", followUpQuestion: "Which phase?", source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z" },
    ];
    const result = normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      records,
      questionContext(records),
    );
    assert.ok(result.brief.unresolvedDecisions.some((item) => item.relatedRequirementId === "uncl-2" && item.status === "to_be_confirmed"));
  });

  it("keeps a requirement unresolved when associated answers have conflicting dispositions", () => {
    const records: QuestionResolutionRecord[] = [
      { questionId: "q-include", questionText: "Include ordering?", relatedRequirementId: "uncl-2", answer: "Include it.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include", interpretation: "Include it.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z" },
      { questionId: "q-defer", questionText: "Which phase?", relatedRequirementId: "uncl-2", answer: "Defer it.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "defer", interpretation: "Defer it.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z" },
    ];
    const result = normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      records,
      questionContext(records),
    );
    assert.ok(result.brief.unresolvedDecisions.some((item) => item.relatedRequirementId === "uncl-2"));
  });

  it("keeps a requirement unresolved when one of multiple associated questions has no answer record", () => {
    const answered: QuestionResolutionRecord = {
      questionId: "q-scope", questionText: "Should ordering be included?", relatedRequirementId: "uncl-2",
      answer: "Include it.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include",
      interpretation: "Include ordering.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
    };
    const questions = [
      ...questionContext([answered]),
      { id: "q-payment", question: "Which payment provider?", relatedRequirementId: "uncl-2", category: "technical" as const, priority: "high" as const, whyItMatters: "Payment integration depends on this.", suggestedOptions: null },
    ];
    const result = normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      [answered],
      questions,
    );
    assert.ok(result.brief.unresolvedDecisions.some((item) => item.relatedRequirementId === "uncl-2"));
    assert.throws(() => normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      [answered],
    ), /question context is required/i);
  });

  it("rejects answer records that do not match supplied question identity or requirement reference", () => {
    const record: QuestionResolutionRecord = {
      questionId: "q-scope", questionText: "Should ordering be included?", relatedRequirementId: "uncl-2",
      answer: "Include it.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include",
      interpretation: "Include ordering.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
    };
    assert.throws(() => normalizeAndVerifyProjectBrief(
      makeRawBriefPayload() as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      [record],
      [{ ...questionContext([record])[0]!, relatedRequirementId: "uncl-1" }],
    ), /answer must match/i);
  });

  it("downgrades unclear/missing items mistakenly marked confirmed and enforces To Be Confirmed on fabricated budget", () => {
    const result = normalizeAndVerifyProjectBrief(
      {
        projectTitle: "Restaurant Website",
        projectOverview: "Overview",
        clientGoals: [],
        confirmedRequirements: [
          {
            id: "bad-conf",
            text: "Launch within 2 weeks",
            status: "confirmed",
            relatedRequirementId: "uncl-1",
            evidence: "fabricated quote not in request",
          },
        ],
        proposedDeliverables: [
          {
            id: "del-future",
            text: "Table booking system eventually",
            status: "confirmed",
            relatedRequirementId: "uncl-3",
            evidence: "We also need table booking eventually",
          },
        ],
        scopeIncluded: [
          {
            id: "inc-future",
            text: "Table booking module later in Phase 2",
            status: "confirmed",
            relatedRequirementId: "uncl-3",
            evidence: "We also need table booking eventually",
          },
        ],
        scopeExcluded: [],
        timelineAndMilestones: [
          {
            id: "ms-1",
            title: "Launch",
            targetTiming: "ASAP",
            status: "confirmed",
            relatedRequirementId: "uncl-1",
            evidence: "ready ASAP",
          },
        ],
        budget: {
          mentionedInRequest: true,
          summary: "$5,000 fixed fee",
          status: "confirmed",
          evidence: "$5,000",
        },
        technicalRequirements: [],
        unresolvedDecisions: [],
        acceptanceCriteria: [],
      },
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    );

    const { brief } = result;

    // Confirmed requirements must only contain verified confirmed items (conf-1, conf-2)
    assert.equal(brief.confirmedRequirements.length, 2);
    assert.ok(
      brief.confirmedRequirements.every(
        (c) =>
          c.status === "confirmed" &&
          c.evidence !== null &&
          RESTAURANT_REQUEST.includes(c.evidence),
      ),
    );

    // Future feature must be removed from proposedDeliverables & scopeIncluded and moved to scopeExcluded as to_be_confirmed
    assert.equal(brief.proposedDeliverables.length, 0);
    assert.equal(brief.scopeIncluded.length, 0);
    assert.ok(
      brief.scopeExcluded.some(
        (item) =>
          item.status === "to_be_confirmed" &&
          item.relatedRequirementId === "uncl-3",
      ),
    );

    // Vague ASAP milestone must be marked to_be_confirmed
    assert.equal(brief.timelineAndMilestones[0]?.status, "to_be_confirmed");
    assert.match(
      brief.timelineAndMilestones[0]?.targetTiming ?? "",
      /To Be Confirmed/i,
    );

    // Hallucinated budget must be blocked deterministically
    assert.equal(brief.budget.mentionedInRequest, false);
    assert.equal(brief.budget.status, "to_be_confirmed");
    assert.equal(brief.budget.evidence, null);
    assert.match(brief.budget.summary, /To Be Confirmed/i);

    // All unclear & missing items must be surfaced in unresolvedDecisions
    assert.ok(brief.unresolvedDecisions.length >= 3);
    assert.ok(
      brief.unresolvedDecisions.every((d) => d.status === "to_be_confirmed"),
    );
  });
});

describe("POST /api/brief", () => {
  const servers: Array<{ close: (cb: () => void) => void }> = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise<void>((resolve) => {
            server.close(() => resolve());
          }),
      ),
    );
  });

  function startTestServer(aiService: ReturnType<typeof createCloudflareAiService>) {
    const app = createApp({ aiService });
    const server = app.listen(0);
    servers.push(server);
    const address = server.address() as AddressInfo;
    return `http://127.0.0.1:${address.port}`;
  }

  it("returns 200 with a grounded, validated Project Brief preserving evidence traceability", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: { response: JSON.stringify(makeRawBriefPayload()) },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: RESTAURANT_REQUEST,
        analysis: SAMPLE_ANALYSIS,
      }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as BriefGenerateResponse;
    assert.equal(body.brief.projectTitle, "Restaurant Website MVP");
    assert.equal(body.brief.confirmedRequirements.length, 2);
    assert.equal(
      body.brief.confirmedRequirements[0]?.evidence,
      "Add a menu page",
    );
    assert.equal(body.brief.budget.status, "to_be_confirmed");
    assert.equal(body.brief.scopeExcluded[0]?.status, "to_be_confirmed");
    assert.equal(body.meta.model, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  });

  it("returns 400 for invalid request or invalid analysis payload", async () => {
    const baseUrl = startTestServer(makeService());

    const badRequestRes = await fetch(`${baseUrl}/api/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "   ", analysis: SAMPLE_ANALYSIS }),
    });
    assert.equal(badRequestRes.status, 400);

    const badAnalysisRes = await fetch(`${baseUrl}/api/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: RESTAURANT_REQUEST,
        analysis: { confirmed: [] },
      }),
    });
    assert.equal(badAnalysisRes.status, 400);
  });

  it("returns 502 when AI returns malformed or schema-invalid brief output", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: { response: "{invalid" },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: RESTAURANT_REQUEST,
        analysis: SAMPLE_ANALYSIS,
      }),
    });

    assert.equal(res.status, 502);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "AI_INVALID_RESPONSE");
  });

  it("returns 502 on Cloudflare provider failure after 1 retry", async () => {
    let calls = 0;
    const aiService = makeService(async () => {
      calls++;
      return new Response("Provider down", { status: 503 });
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/brief`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request: RESTAURANT_REQUEST,
        analysis: SAMPLE_ANALYSIS,
      }),
    });

    assert.equal(calls, 2);
    assert.equal(res.status, 502);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "AI_PROVIDER_ERROR");
  });
});

describe("Project title normalization", () => {
  it("strips stray leading punctuation while preserving meaningful internal punctuation", () => {
    assert.equal(
      normalizeProjectTitle(":Online Learning Platform"),
      "Online Learning Platform",
    );
    assert.equal(
      normalizeProjectTitle("- Restaurant Website"),
      "Restaurant Website",
    );
    assert.equal(normalizeProjectTitle(". Project Portal"), "Project Portal");
    assert.equal(
      normalizeProjectTitle("  • — : AI-Powered E-Commerce & B2B Portal: Phase 1 (v2.0)"),
      "AI-Powered E-Commerce & B2B Portal: Phase 1 (v2.0)",
    );
    assert.equal(
      normalizeProjectTitle("3D Printing & CAD Portal"),
      "3D Printing & CAD Portal",
    );
    assert.equal(normalizeProjectTitle("::: --- ..."), "Untitled Project Brief");
  });

  it("normalizes AI-generated project titles inside normalizeAndVerifyProjectBrief", () => {
    const raw = makeRawBriefPayload({
      projectTitle: ":Online Learning Platform: Phase 1 (MVP)",
    });

    const normalized = normalizeAndVerifyProjectBrief(
      raw as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    );

    assert.equal(
      normalized.brief.projectTitle,
      "Online Learning Platform: Phase 1 (MVP)",
    );
  });

  it("prevents unclear quotes without relatedRequirementId from being elevated into confirmedRequirements", () => {
    const raw = makeRawBriefPayload({
      confirmedRequirements: [
        {
          id: "cr-1",
          text: "Dedicated menu page for restaurant offerings.",
          status: "confirmed",
          relatedRequirementId: "conf-1",
          evidence: "Add a menu page",
        },
        {
          id: "cr-sneaky",
          text: "Include online ordering.",
          status: "confirmed",
          relatedRequirementId: null,
          evidence: "Maybe online ordering if that is easy",
        },
      ],
    });

    const normalized = normalizeAndVerifyProjectBrief(
      raw as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    );

    assert.equal(
      normalized.brief.confirmedRequirements.some((r) => r.id === "cr-sneaky"),
      false,
    );
  });

  it("normalizes snake_case milestone timing values into 'To Be Confirmed' while preserving legitimate timings", () => {
    assert.equal(normalizeMilestoneTargetTiming("to_be_confirmed"), "To Be Confirmed");
    assert.equal(normalizeMilestoneTargetTiming("TO_BE_CONFIRMED"), "To Be Confirmed");
    assert.equal(normalizeMilestoneTargetTiming("to-be-confirmed"), "To Be Confirmed");
    assert.equal(
      normalizeMilestoneTargetTiming("to_be_confirmed (To Be Confirmed)"),
      "To Be Confirmed",
    );
    assert.equal(
      normalizeMilestoneTargetTiming("Sprint 2 (to_be_confirmed)"),
      "Sprint 2 (To Be Confirmed)",
    );
    assert.equal(normalizeMilestoneTargetTiming("Weeks 1-2"), "Weeks 1-2");
    assert.equal(
      normalizeMilestoneTargetTiming("2 weeks after kickoff"),
      "2 weeks after kickoff",
    );

    const raw = makeRawBriefPayload({
      timelineAndMilestones: [
        {
          id: "ms-tbc",
          title: "Discovery & Scope Lock",
          targetTiming: "to_be_confirmed",
          status: "to_be_confirmed",
          relatedRequirementId: "miss-1",
          evidence: "none",
        },
        {
          id: "ms-valid",
          title: "Menu & Contact Page Build",
          targetTiming: "Weeks 1-2",
          status: "proposed",
          relatedRequirementId: "conf-1",
          evidence: "Add a menu page",
        },
      ],
    });

    const normalized = normalizeAndVerifyProjectBrief(
      raw as Parameters<typeof normalizeAndVerifyProjectBrief>[0],
      RESTAURANT_REQUEST,
      SAMPLE_ANALYSIS,
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    );

    assert.equal(
      normalized.brief.timelineAndMilestones[0]?.targetTiming,
      "To Be Confirmed",
    );
    assert.equal(
      normalized.brief.timelineAndMilestones[1]?.targetTiming,
      "Weeks 1-2",
    );
  });
});
