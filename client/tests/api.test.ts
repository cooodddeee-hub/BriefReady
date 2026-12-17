import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  AnalyzeResponse,
  BriefGenerateResponse,
  QuestionsResponse,
} from "@briefready/shared";
import {
  ApiClientError,
  analyzeClientRequest,
  analyzeMultipleSources,
  exportProjectBriefDocx,
  exportProjectBriefPdf,
  generateClarificationQuestions,
  generateEditableProjectBrief,
} from "../src/lib/api.js";

const VALID_MULTI_SOURCE_RESPONSE = {
  sources: [
    { sourceId: "source-1", label: "Client email", extractionStatus: "findings_extracted" },
    { sourceId: "source-2", label: "Meeting notes", extractionStatus: "no_findings_returned" },
  ],
  findings: [
    {
      id: "finding-1", sourceId: "source-1", title: "Payment support", description: "Payment support was requested.", priority: "high",
      proposedClassification: "confirmed", evidence: "Support payments", evidenceContext: "Support payments", evidenceStatus: "context_matched", evidenceIssue: null, requiresHumanReview: true,
    },
  ],
  clauses: [
    { sourceId: "source-1", clauseId: "source-1-clause-1", originalText: "Support payments", originalContext: "Support payments", proposedClassification: "requirement", findingIds: ["finding-1"], requiresHumanReview: true },
  ],
  relationships: [],
  sourceCoverage: [
    { sourceId: "source-1", totalClauses: 1, classifiedClauses: 1, requirementProposals: 1, ambiguousProposals: 0, notRequirementProposals: 0, clausesWithFindings: 1, uncoveredClauseIds: [], requiresHumanReview: true },
    { sourceId: "source-2", totalClauses: 0, classifiedClauses: 0, requirementProposals: 0, ambiguousProposals: 0, notRequirementProposals: 0, clausesWithFindings: 0, uncoveredClauseIds: [], requiresHumanReview: true },
  ],
  verification: { contextMatchedCount: 1, partialContextCount: 0, unverifiedCount: 0, requiresHumanReview: true },
  meta: { model: "test-model", analyzedAt: "2026-12-10T00:00:00.000Z" },
};

const VALID_RESPONSE: AnalyzeResponse = {
  confirmed: [
    {
      id: "conf-1",
      title: "Menu Page",
      description: "Include a menu page.",
      priority: "high",
      evidence: "Add a menu page",
      verified: true,
    },
  ],
  unclear: [
    {
      id: "uncl-1",
      title: "Modern Design",
      description: "Design style is subjective.",
      priority: "medium",
      evidence: "modern website",
      verified: true,
    },
  ],
  missing: [
    {
      id: "miss-1",
      title: "Launch Date",
      description: "No concrete launch date provided.",
      priority: "high",
      evidence: null,
    },
  ],
  needsReview: [],
  verification: {
    verifiedCount: 2,
    unverifiedCount: 0,
    requiresHumanReview: false,
  },
  coverage: {
    totalClauses: 2,
    coveredClauses: 2,
    uncoveredClauses: [],
    completeCoverage: true,
  },
  meta: {
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    analyzedAt: "2026-12-05T16:00:00.000Z",
  },
};

describe("analyzeClientRequest", () => {
  it("submits trimmed request to POST /api/analyze and validates response with Zod", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const result = await analyzeClientRequest(
      "  Build a modern website and Add a menu page  ",
      async (input, init) => {
        capturedUrl = String(input);
        capturedInit = init;
        return new Response(JSON.stringify(VALID_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    );

    assert.equal(capturedUrl, "/api/analyze");
    assert.equal(capturedInit?.method, "POST");
    assert.deepEqual(
      JSON.parse(String(capturedInit?.body)),
      { request: "Build a modern website and Add a menu page" },
    );
    assert.deepEqual(result, VALID_RESPONSE);
  });

  it("calls fetch without binding a non-global `this` receiver (avoids browser Illegal invocation)", async () => {
    const receiverCheckingFetch = async function (
      this: unknown,
    ): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      return new Response(JSON.stringify(VALID_RESPONSE), { status: 200 });
    } as typeof fetch;

    const result = await analyzeClientRequest(
      "Build a modern website and Add a menu page",
      receiverCheckingFetch,
    );
    assert.deepEqual(result, VALID_RESPONSE);
  });

  it("rejects empty or over-limit requests before making a network call", async () => {
    let called = false;

    await assert.rejects(
      () =>
        analyzeClientRequest("   ", async () => {
          called = true;
          throw new Error("Should not call fetch");
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "CLIENT_VALIDATION_ERROR");
        assert.equal(err.retryable, false);
        return true;
      },
    );

    assert.equal(called, false);
  });

  it("handles network failures with a retryable NETWORK_ERROR", async () => {
    await assert.rejects(
      () =>
        analyzeClientRequest("Valid client request", async () => {
          throw new TypeError("Failed to fetch");
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "NETWORK_ERROR");
        assert.equal(err.retryable, true);
        return true;
      },
    );
  });

  it("surfaces backend validation errors (400) cleanly", async () => {
    await assert.rejects(
      () =>
        analyzeClientRequest("Valid request text", async () =>
          new Response(
            JSON.stringify({
              error: "Invalid request payload.",
              details: { request: ["Client request is required."] },
            }),
            { status: 400 },
          ),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 400);
        assert.equal(err.message, "Client request is required.");
        assert.equal(err.retryable, false);
        return true;
      },
    );
  });

  it("surfaces AI provider errors (502/503/504) as retryable", async () => {
    await assert.rejects(
      () =>
        analyzeClientRequest("Valid request text", async () =>
          new Response(
            JSON.stringify({
              error: "Cloudflare Workers AI request timed out.",
              code: "AI_TIMEOUT",
            }),
            { status: 504 },
          ),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 504);
        assert.equal(err.code, "AI_TIMEOUT");
        assert.equal(err.retryable, true);
        return true;
      },
    );
  });

  it("rejects invalid API JSON or schema-mismatched payloads", async () => {
    await assert.rejects(
      () =>
        analyzeClientRequest("Valid request text", async () =>
          new Response("not-json", { status: 200 }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        assert.equal(err.retryable, true);
        return true;
      },
    );

    await assert.rejects(
      () =>
        analyzeClientRequest("Valid request text", async () =>
          new Response(JSON.stringify({ confirmed: [] }), { status: 200 }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        return true;
      },
    );
  });
});

describe("analyzeMultipleSources", () => {
  it("posts source inputs to the multi-source route and validates the response", async () => {
    let capturedUrl = "";
    let capturedBody: unknown;
    const result = await analyzeMultipleSources(
      [
        { label: " Client email ", text: "Support payments." },
        { label: "Meeting notes", text: "Discussed payment options." },
      ],
      async (input, init) => {
        capturedUrl = String(input);
        capturedBody = JSON.parse(String(init?.body));
        return new Response(JSON.stringify(VALID_MULTI_SOURCE_RESPONSE), { status: 200 });
      },
    );
    assert.equal(capturedUrl, "/api/analyze/sources");
    assert.deepEqual(capturedBody, {
      sources: [
        { label: "Client email", text: "Support payments." },
        { label: "Meeting notes", text: "Discussed payment options." },
      ],
    });
    assert.deepEqual(result, VALID_MULTI_SOURCE_RESPONSE);
  });

  it("rejects invalid source input before the network call", async () => {
    let called = false;
    await assert.rejects(
      () => analyzeMultipleSources([{ label: "Only one", text: "Some text" }] as never, async () => {
        called = true;
        throw new Error("Should not call fetch");
      }),
      (error: unknown) => error instanceof ApiClientError && error.code === "CLIENT_VALIDATION_ERROR",
    );
    assert.equal(called, false);
  });

  it("fails safely for malformed JSON and schema-mismatched successful responses", async () => {
    for (const body of ["not-json", JSON.stringify({ ...VALID_MULTI_SOURCE_RESPONSE, findings: [{ id: "bad" }] })]) {
      await assert.rejects(
        () => analyzeMultipleSources([
          { label: "One", text: "Some source text" },
          { label: "Two", text: "Other source text" },
        ], async () => new Response(body, { status: 200 })),
        (error: unknown) => error instanceof ApiClientError && error.code === "INVALID_API_RESPONSE",
      );
    }
  });

  it("surfaces rate limits as retryable and preserves the input draft at the caller", async () => {
    await assert.rejects(
      () => analyzeMultipleSources([
        { label: "One", text: "Some source text" },
        { label: "Two", text: "Other source text" },
      ], async () => new Response(JSON.stringify({ error: "Too many requests" }), { status: 429 })),
      (error: unknown) => error instanceof ApiClientError && error.status === 429 && error.retryable,
    );
  });
});

describe("generateClarificationQuestions", () => {
  const VALID_QUESTIONS: QuestionsResponse = {
    questions: [
      {
        id: "q-1",
        question: "What is the exact target launch date?",
        relatedRequirementId: "miss-1",
        category: "timeline",
        priority: "high",
        whyItMatters: "Establishes schedule and delivery scope.",
        suggestedOptions: null,
      },
    ],
    meta: {
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      generatedAt: "2026-12-05T16:15:00.000Z",
      totalQuestions: 1,
    },
  };

  it("submits request and analysis to POST /api/questions and validates response", async () => {
    let capturedUrl = "";
    const result = await generateClarificationQuestions(
      "Build a modern website and Add a menu page",
      VALID_RESPONSE,
      async (input) => {
        capturedUrl = String(input);
        return new Response(JSON.stringify(VALID_QUESTIONS), { status: 200 });
      },
    );

    assert.equal(capturedUrl, "/api/questions");
    assert.deepEqual(result, VALID_QUESTIONS);
  });

  it("rejects invalid question responses and surfaces provider errors", async () => {
    await assert.rejects(
      () =>
        generateClarificationQuestions(
          "Valid request",
          VALID_RESPONSE,
          async () =>
            new Response(
              JSON.stringify({ error: "AI unavailable", code: "AI_PROVIDER_ERROR" }),
              { status: 502 },
            ),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 502);
        assert.equal(err.retryable, true);
        return true;
      },
    );

    await assert.rejects(
      () =>
        generateClarificationQuestions(
          "Valid request",
          VALID_RESPONSE,
          async () =>
            new Response(JSON.stringify({ questions: [{ id: "bad" }] }), {
              status: 200,
            }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        return true;
      },
    );
  });
});

describe("generateEditableProjectBrief", () => {
  const VALID_BRIEF_RESPONSE: BriefGenerateResponse = {
    brief: {
      projectTitle: "Restaurant Website MVP",
      projectOverview: "Website with menu and contact pages.",
      clientGoals: [],
      confirmedRequirements: [
        {
          id: "conf-1",
          text: "Menu Page",
          status: "confirmed",
          relatedRequirementId: "conf-1",
          evidence: "Add a menu page",
        },
      ],
      proposedDeliverables: [
        {
          id: "del-1",
          text: "Responsive Menu Page",
          status: "proposed",
          relatedRequirementId: "conf-1",
          evidence: "Add a menu page",
        },
      ],
      scopeIncluded: [],
      scopeExcluded: [
        {
          id: "excl-1",
          text: "To Be Confirmed",
          status: "to_be_confirmed",
          relatedRequirementId: null,
          evidence: null,
        },
      ],
      timelineAndMilestones: [
        {
          id: "ms-1",
          title: "Launch",
          targetTiming: "To Be Confirmed",
          status: "to_be_confirmed",
          relatedRequirementId: null,
          evidence: null,
        },
      ],
      budget: {
        mentionedInRequest: false,
        summary: "To Be Confirmed",
        status: "to_be_confirmed",
        evidence: null,
      },
      technicalRequirements: [],
      unresolvedDecisions: [],
      acceptanceCriteria: [],
      generatedDate: "2026-12-05T17:00:00.000Z",
    },
    meta: {
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      generatedAt: "2026-12-05T17:00:00.000Z",
    },
  };

  it("submits request and analysis to POST /api/brief and validates response", async () => {
    let capturedUrl = "";
    const result = await generateEditableProjectBrief(
      "Build a modern website and Add a menu page",
      VALID_RESPONSE,
      async (input) => {
        capturedUrl = String(input);
        return new Response(JSON.stringify(VALID_BRIEF_RESPONSE), {
          status: 200,
        });
      },
    );

    assert.equal(capturedUrl, "/api/brief");
    assert.deepEqual(result, VALID_BRIEF_RESPONSE);
  });

  it("surfaces brief provider errors and rejects invalid brief payloads", async () => {
    await assert.rejects(
      () =>
        generateEditableProjectBrief(
          "Valid request",
          VALID_RESPONSE,
          async () =>
            new Response(
              JSON.stringify({
                error: "AI service timeout",
                code: "AI_TIMEOUT",
              }),
              { status: 504 },
            ),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 504);
        assert.equal(err.retryable, true);
        return true;
      },
    );

    await assert.rejects(
      () =>
        generateEditableProjectBrief(
          "Valid request",
          VALID_RESPONSE,
          async () =>
            new Response(JSON.stringify({ brief: { projectTitle: "" } }), {
              status: 200,
            }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        return true;
      },
    );
  });
});

describe("exportProjectBriefPdf", () => {
  const VALID_BRIEF = {
    projectTitle: "Custom Bootcamp Brief",
    projectOverview: "Bootcamp platform overview.",
    clientGoals: [],
    confirmedRequirements: [],
    proposedDeliverables: [],
    scopeIncluded: [],
    scopeExcluded: [],
    timelineAndMilestones: [],
    budget: {
      mentionedInRequest: false,
      summary: "To Be Confirmed",
      status: "to_be_confirmed" as const,
      evidence: null,
    },
    technicalRequirements: [],
    unresolvedDecisions: [],
    acceptanceCriteria: [],
    generatedDate: "2026-12-05T17:30:00.000Z",
  };

  it("posts current edited brief to POST /api/brief/pdf and returns PDF blob + filename", async () => {
    let capturedUrl = "";
    const result = await exportProjectBriefPdf(
      VALID_BRIEF,
      async (input) => {
        capturedUrl = String(input);
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition":
              'attachment; filename="custom-bootcamp-brief.pdf"',
          },
        });
      },
    );

    assert.equal(capturedUrl, "/api/brief/pdf");
    assert.equal(result.filename, "custom-bootcamp-brief.pdf");
    assert.equal(result.blob.size, 5);
  });

  it("rejects invalid brief data before calling fetch", async () => {
    let called = false;
    await assert.rejects(
      () =>
        exportProjectBriefPdf(
          { ...VALID_BRIEF, projectTitle: "   " },
          async () => {
            called = true;
            throw new Error("Should not call fetch");
          },
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "CLIENT_VALIDATION_ERROR");
        return true;
      },
    );
    assert.equal(called, false);
  });

  it("rejects non-PDF server responses and surfaces 500 errors", async () => {
    await assert.rejects(
      () =>
        exportProjectBriefPdf(VALID_BRIEF, async () =>
          new Response(JSON.stringify({ ok: false }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        return true;
      },
    );

    await assert.rejects(
      () =>
        exportProjectBriefPdf(VALID_BRIEF, async () =>
          new Response(JSON.stringify({ error: "PDF generation failed" }), {
            status: 500,
          }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 500);
        assert.equal(err.retryable, true);
        return true;
      },
    );
  });
});

describe("exportProjectBriefDocx", () => {
  const DOCX_MIME =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const VALID_BRIEF = {
    projectTitle: "Custom Bootcamp Brief",
    projectOverview: "Bootcamp platform overview with ₹80,000 budget.",
    clientGoals: [],
    confirmedRequirements: [],
    proposedDeliverables: [],
    scopeIncluded: [],
    scopeExcluded: [],
    timelineAndMilestones: [],
    budget: {
      mentionedInRequest: true,
      summary: "Confirmed budget: ₹80,000",
      status: "confirmed" as const,
      evidence: null,
    },
    technicalRequirements: [],
    unresolvedDecisions: [],
    acceptanceCriteria: [],
    generatedDate: "2026-12-05T17:30:00.000Z",
  };

  it("posts current edited brief to POST /api/brief/docx and returns DOCX blob + filename", async () => {
    let capturedUrl = "";
    let capturedBody = "";
    const result = await exportProjectBriefDocx(
      VALID_BRIEF,
      async (input, init) => {
        capturedUrl = String(input);
        capturedBody = String(init?.body ?? "");
        return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
          status: 200,
          headers: {
            "Content-Type": DOCX_MIME,
            "Content-Disposition":
              'attachment; filename="custom-bootcamp-brief.docx"',
          },
        });
      },
    );

    assert.equal(capturedUrl, "/api/brief/docx");
    assert.match(capturedBody, /₹80,000/);
    assert.equal(result.filename, "custom-bootcamp-brief.docx");
    assert.equal(result.blob.size, 4);
  });

  it("rejects invalid brief data before calling fetch and handles non-DOCX / 500 / network errors", async () => {
    let called = false;
    await assert.rejects(
      () =>
        exportProjectBriefDocx(
          { ...VALID_BRIEF, projectTitle: "   " },
          async () => {
            called = true;
            throw new Error("Should not call fetch");
          },
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "CLIENT_VALIDATION_ERROR");
        return true;
      },
    );
    assert.equal(called, false);

    await assert.rejects(
      () =>
        exportProjectBriefDocx(VALID_BRIEF, async () =>
          new Response(JSON.stringify({ ok: false }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "INVALID_API_RESPONSE");
        return true;
      },
    );

    await assert.rejects(
      () =>
        exportProjectBriefDocx(VALID_BRIEF, async () =>
          new Response(JSON.stringify({ error: "DOCX generation failed" }), {
            status: 500,
          }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 500);
        assert.equal(err.retryable, true);
        return true;
      },
    );

    await assert.rejects(
      () =>
        exportProjectBriefDocx(VALID_BRIEF, async () => {
          throw new TypeError("Failed to fetch");
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.code, "NETWORK_ERROR");
        assert.equal(err.retryable, true);
        return true;
      },
    );

    await assert.rejects(
      () =>
        exportProjectBriefDocx(VALID_BRIEF, async () =>
          new Response(JSON.stringify({ error: "Too many requests" }), {
            status: 429,
          }),
        ),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 429);
        assert.equal(err.retryable, true);
        return true;
      },
    );

    const traversed = await exportProjectBriefDocx(VALID_BRIEF, async () =>
      new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          "Content-Type": DOCX_MIME,
          "Content-Disposition": 'attachment; filename="../../safe-brief.docx"',
        },
      }),
    );
    assert.equal(traversed.filename, "safe-brief.docx");
  });
});
