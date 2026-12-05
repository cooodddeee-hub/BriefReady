import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { AnalyzeResponse } from "@briefready/shared";
import { createCloudflareAiService } from "../src/ai/cloudflare.service.js";
import { createApp } from "../src/app.js";

const SAMPLE_REQUEST =
  "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP. Add all important features like a menu page, contact info, and maybe online ordering if that's easy. We also need table booking eventually.";

function makeService(fetchFn?: typeof fetch, timeoutMs = 500) {
  return createCloudflareAiService({
    config: {
      accountId: "test-account-id",
      apiToken: "test-secret-token",
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      timeoutMs,
      retryDelayMs: 0,
    },
    fetchFn,
  });
}

describe("POST /api/analyze", () => {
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

  it("analyzes a valid client request and returns verified classifications and verification summary", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const aiService = makeService(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          success: true,
          errors: [],
          messages: [],
          result: {
            response: JSON.stringify({
              confirmed: [
                {
                  id: "conf-1",
                  title: "Menu page",
                  description: "Include a menu page for restaurant items.",
                  priority: "high",
                  evidence: "a menu page",
                },
              ],
              unclear: [
                {
                  id: "uncl-1",
                  title: "Modern and simple styling",
                  description: "Design aesthetic is subjective.",
                  priority: "medium",
                  evidence: "modern website for my restaurant. Keep it simple",
                },
                {
                  id: "uncl-2",
                  title: "Table booking timeline",
                  description: "Unclear whether booking is Phase 1 or Phase 2.",
                  priority: "medium",
                  evidence: "We also need table booking eventually.",
                },
              ],
              missing: [
                {
                  id: "miss-1",
                  title: "Launch deadline",
                  description: "No concrete launch date provided.",
                  priority: "high",
                },
              ],
            }),
          },
        }),
        { status: 200 },
      );
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: `  ${SAMPLE_REQUEST}  ` }),
    });

    assert.equal(res.status, 200);
    assert.equal(capturedBody?.max_tokens, 2048);
    assert.equal(capturedBody?.stream, false);
    const body = (await res.json()) as AnalyzeResponse;
    assert.equal(body.confirmed.length, 1);
    assert.equal(body.confirmed[0]?.verified, true);
    assert.equal(body.unclear.length, 2);
    assert.equal(body.missing.length, 1);
    assert.equal(body.missing[0]?.evidence, null);
    assert.equal(body.needsReview.length, 0);
    assert.deepEqual(body.verification, {
      verifiedCount: 3,
      unverifiedCount: 0,
      requiresHumanReview: false,
    });
    assert.equal(body.meta.model, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  });

  it("handles Markdown-fenced JSON from Cloudflare and runs evidence verification", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: [
              "```json",
              JSON.stringify({
                confirmed: [
                  {
                    id: "conf-1",
                    title: "Contact information",
                    description: "Display restaurant contact information.",
                    priority: "high",
                    evidence: "contact info",
                  },
                ],
                unclear: [],
                missing: [
                  {
                    id: "miss-1",
                    title: "Delivery deadline",
                    description: "No firm launch date stated.",
                    priority: "high",
                  },
                ],
              }),
              "```",
            ].join("\n"),
          },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as AnalyzeResponse;
    assert.equal(body.confirmed.length, 1);
    assert.equal(body.confirmed[0]?.evidence, "contact info");
    assert.equal(body.confirmed[0]?.verified, true);
    assert.equal(body.missing.length, 1);
    assert.equal(body.missing[0]?.evidence, null);
  });

  it("flags unsupported quotes in needsReview during end-to-end analysis", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-hallucinated",
                  title: "Payment gateway",
                  description: "Stripe checkout required.",
                  priority: "high",
                  evidence: "must use Stripe payments",
                },
              ],
              unclear: [],
              missing: [],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as AnalyzeResponse;
    assert.equal(body.confirmed.length, 0);
    assert.equal(body.needsReview.length, 1);
    assert.equal(body.needsReview[0]?.verificationIssue, "quote_not_found");
    assert.equal(body.verification.requiresHumanReview, true);
  });

  it("returns 400 for an empty request", async () => {
    const baseUrl = startTestServer(makeService());
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "" }),
    });

    assert.equal(res.status, 400);
  });

  it("returns 400 for a whitespace-only request", async () => {
    const baseUrl = startTestServer(makeService());
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "   \n\t   " }),
    });

    assert.equal(res.status, 400);
  });

  it("returns 400 for a request exceeding 10,000 characters", async () => {
    const baseUrl = startTestServer(makeService());
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "a".repeat(10001) }),
    });

    assert.equal(res.status, 400);
  });

  it("returns 502 when AI returns malformed JSON", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: { response: "{invalid json" },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(res.status, 502);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "AI_INVALID_RESPONSE");
  });

  it("returns 502 when AI returns an invalid priority or missing classification arrays", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-1",
                  title: "Menu",
                  description: "Menu page.",
                  priority: "urgent",
                  evidence: "menu page",
                },
              ],
              unclear: [],
              missing: [],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(res.status, 502);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "AI_INVALID_RESPONSE");
  });

  it("retries once on Cloudflare rate limit / server error and returns 502 when persistent", async () => {
    let calls = 0;
    const aiService = makeService(async () => {
      calls++;
      return new Response("Rate limit exceeded", { status: 429 });
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(calls, 2);
    assert.equal(res.status, 502);
    const body = (await res.json()) as { code: string; error: string };
    assert.equal(body.code, "AI_PROVIDER_ERROR");
    assert.equal(body.error.includes("test-secret-token"), false);
  });

  it("returns 504 on Cloudflare client timeout without duplicating the timed-out AI request", async () => {
    let calls = 0;
    const aiService = makeService((_input, init) => {
      calls++;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      });
    }, 25);

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: SAMPLE_REQUEST }),
    });

    assert.equal(calls, 1);
    assert.equal(res.status, 504);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "AI_TIMEOUT");
  });
});
