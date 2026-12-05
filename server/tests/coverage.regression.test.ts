import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import type { AnalyzeResponse } from "@briefready/shared";
import { buildRequirementAnalysisMessages } from "../src/ai/ai.prompts.js";
import { createCloudflareAiService } from "../src/ai/cloudflare.service.js";
import { checkRequirementCoverage } from "../src/ai/coverage.checker.js";
import { createApp } from "../src/app.js";

const RESTAURANT_REQUEST =
  "I want to build a modern website for my restaurant. Keep it simple and make it ready ASAP. Add a menu page and contact information. Maybe online ordering if that is easy. We also need table booking eventually.";

const PORTAL_REQUEST =
  "Build a client portal with user authentication, invoice PDF downloads, and automated email reminders. Keep the UI clean and try to finish before next quarter if possible.";

const STORE_REQUEST =
  "We need an online store with product catalog, shopping cart, and Stripe checkout. Maybe add gift cards if that fits the budget, and we plan to add loyalty points later.";

function makeService(fetchFn: typeof fetch) {
  return createCloudflareAiService({
    config: {
      accountId: "test-account",
      apiToken: "test-token",
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      timeoutMs: 500,
      maxTokens: 2048,
      retryDelayMs: 0,
    },
    fetchFn,
  });
}

describe("Requirement extraction coverage & regression tests", () => {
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

  it("instructs the model to split compound clauses and preserve conditional and future requests", () => {
    const messages = buildRequirementAnalysisMessages(RESTAURANT_REQUEST);
    const systemPrompt = messages[0]?.content ?? "";

    assert.match(systemPrompt, /Split compound clauses/i);
    assert.match(systemPrompt, /future consideration/i);
    assert.match(systemPrompt, /conditional feature/i);
    assert.match(systemPrompt, /Coverage check before answering/i);
  });

  it("restaurant request regression: verifies menu & contact confirmed, modern/simple/ASAP/online ordering/table booking unclear, and exact quotes", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-1",
                  title: "Menu Page",
                  description: "Website must include a menu page.",
                  priority: "high",
                  evidence: "Add a menu page",
                },
                {
                  id: "conf-2",
                  title: "Contact Information",
                  description: "Website must include restaurant contact information.",
                  priority: "high",
                  evidence: "contact information",
                },
              ],
              unclear: [
                {
                  id: "uncl-1",
                  title: "Modern Design",
                  description: "Subjective visual preference.",
                  priority: "medium",
                  evidence: "modern website",
                },
                {
                  id: "uncl-2",
                  title: "Simple Layout",
                  description: "Simplicity criteria are undefined.",
                  priority: "medium",
                  evidence: "Keep it simple",
                },
                {
                  id: "uncl-3",
                  title: "ASAP Timeline",
                  description: "No concrete launch date specified.",
                  priority: "high",
                  evidence: "ready ASAP",
                },
                {
                  id: "uncl-4",
                  title: "Conditional Online Ordering",
                  description: "Depends on implementation effort.",
                  priority: "low",
                  evidence: "Maybe online ordering if that is easy",
                },
                {
                  id: "uncl-5",
                  title: "Future Table Booking",
                  description: "Future consideration without phase or provider scope.",
                  priority: "low",
                  evidence: "We also need table booking eventually",
                },
              ],
              missing: [
                {
                  id: "miss-1",
                  title: "Target Launch Date",
                  description: "Exact calendar deadline for launch is missing.",
                  priority: "high",
                },
                {
                  id: "miss-2",
                  title: "Menu Content Format",
                  description: "How menu items and prices will be provided or updated is missing.",
                  priority: "medium",
                },
              ],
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
      body: JSON.stringify({ request: RESTAURANT_REQUEST }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as AnalyzeResponse;

    const confirmedTitles = body.confirmed.map((item) => item.title.toLowerCase());
    assert.ok(confirmedTitles.some((t) => t.includes("menu")));
    assert.ok(confirmedTitles.some((t) => t.includes("contact")));

    const unclearTitles = body.unclear.map((item) => item.title.toLowerCase());
    assert.ok(unclearTitles.some((t) => t.includes("modern")));
    assert.ok(unclearTitles.some((t) => t.includes("simple")));
    assert.ok(unclearTitles.some((t) => t.includes("asap")));
    assert.ok(unclearTitles.some((t) => t.includes("online ordering")));
    assert.ok(unclearTitles.some((t) => t.includes("table booking")));

    for (const item of [...body.confirmed, ...body.unclear]) {
      assert.equal(item.verified, true);
      assert.equal(RESTAURANT_REQUEST.includes(item.evidence), true);
    }

    for (const item of body.missing) {
      assert.equal(item.evidence, null);
    }

    assert.equal(body.needsReview.length, 0);
    assert.equal(body.coverage?.completeCoverage, true);
    assert.deepEqual(body.coverage?.uncoveredClauses, []);
  });

  it("detects uncovered clauses when contact information or table booking eventually are omitted", () => {
    const coverage = checkRequirementCoverage(RESTAURANT_REQUEST, {
      confirmed: [
        {
          id: "conf-1",
          title: "Menu Page",
          description: "Menu page.",
          priority: "high",
          evidence: "Add a menu page",
          verified: true,
        },
      ],
      unclear: [
        {
          id: "uncl-1",
          title: "Modern Website",
          description: "Modern website.",
          priority: "medium",
          evidence: "modern website",
          verified: true,
        },
        {
          id: "uncl-2",
          title: "Simple Design",
          description: "Simple design.",
          priority: "medium",
          evidence: "Keep it simple",
          verified: true,
        },
        {
          id: "uncl-3",
          title: "ASAP",
          description: "ASAP.",
          priority: "high",
          evidence: "ready ASAP",
          verified: true,
        },
        {
          id: "uncl-4",
          title: "Online Ordering",
          description: "Online ordering.",
          priority: "low",
          evidence: "Maybe online ordering if that is easy",
          verified: true,
        },
      ],
      needsReview: [],
    });

    assert.equal(coverage.completeCoverage, false);
    assert.ok(
      coverage.uncoveredClauses.some((c) => c.toLowerCase().includes("contact information")),
    );
    assert.ok(
      coverage.uncoveredClauses.some((c) => c.toLowerCase().includes("table booking eventually")),
    );
  });

  it("multi-feature portal request: covers user authentication, invoice PDFs, email reminders, and conditional deadline", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-1",
                  title: "User Authentication",
                  description: "Client portal requires user authentication.",
                  priority: "high",
                  evidence: "user authentication",
                },
                {
                  id: "conf-2",
                  title: "Invoice PDF Downloads",
                  description: "Users must be able to download invoices as PDFs.",
                  priority: "high",
                  evidence: "invoice PDF downloads",
                },
                {
                  id: "conf-3",
                  title: "Automated Email Reminders",
                  description: "Portal must send automated email reminders.",
                  priority: "medium",
                  evidence: "automated email reminders",
                },
              ],
              unclear: [
                {
                  id: "uncl-1",
                  title: "Clean UI Style",
                  description: "Visual standard is subjective.",
                  priority: "low",
                  evidence: "Keep the UI clean",
                },
                {
                  id: "uncl-2",
                  title: "Conditional Q3 Target",
                  description: "Conditional timeline without hard date.",
                  priority: "high",
                  evidence: "finish before next quarter if possible",
                },
              ],
              missing: [
                {
                  id: "miss-1",
                  title: "Invoice Data Source",
                  description: "Source system or billing API for invoice generation is unstated.",
                  priority: "high",
                },
              ],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const result = await aiService.analyzeRequest(PORTAL_REQUEST);
    assert.equal(result.confirmed.length, 3);
    assert.equal(result.unclear.length, 2);
    assert.equal(result.missing.length, 1);
    assert.equal(result.missing[0]?.evidence, null);
    assert.equal(result.coverage?.completeCoverage, true);
  });

  it("e-commerce request: distinguishes definite catalog/cart/Stripe checkout from conditional gift cards and future loyalty points", async () => {
    const aiService = makeService(async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-1",
                  title: "Product Catalog",
                  description: "Online store includes a product catalog.",
                  priority: "high",
                  evidence: "product catalog",
                },
                {
                  id: "conf-2",
                  title: "Shopping Cart",
                  description: "Online store includes shopping cart functionality.",
                  priority: "high",
                  evidence: "shopping cart",
                },
                {
                  id: "conf-3",
                  title: "Stripe Checkout",
                  description: "Payments must use Stripe checkout.",
                  priority: "high",
                  evidence: "Stripe checkout",
                },
              ],
              unclear: [
                {
                  id: "uncl-1",
                  title: "Conditional Gift Cards",
                  description: "Included only if budget allows.",
                  priority: "low",
                  evidence: "Maybe add gift cards if that fits the budget",
                },
                {
                  id: "uncl-2",
                  title: "Future Loyalty Points",
                  description: "Planned for a later release without details.",
                  priority: "low",
                  evidence: "plan to add loyalty points later",
                },
              ],
              missing: [
                {
                  id: "miss-1",
                  title: "Product Catalog Size & Shipping Rules",
                  description: "SKU count, tax, and shipping calculation requirements are missing.",
                  priority: "high",
                },
              ],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const result = await aiService.analyzeRequest(STORE_REQUEST);
    assert.equal(result.confirmed.length, 3);
    assert.equal(result.unclear.length, 2);
    assert.equal(result.needsReview.length, 0);
    assert.equal(result.coverage?.completeCoverage, true);
  });
});
