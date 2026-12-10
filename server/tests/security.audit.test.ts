import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import path from "node:path";
import { ProjectBriefSchema } from "@briefready/shared";
import type { AiService } from "../src/ai/ai.types.js";
import { createApp } from "../src/app.js";

describe("Security, rate limiting & reliability audit", () => {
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

  function startServer(options?: Parameters<typeof createApp>[0]) {
    const app = createApp(options);
    const server = app.listen(0);
    servers.push(server);
    const address = server.address() as AddressInfo;
    return `http://127.0.0.1:${address.port}`;
  }

  it("sets hardened security headers and omits X-Powered-By", async () => {
    const baseUrl = startServer();
    const res = await fetch(`${baseUrl}/api/health`);

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.equal(
      res.headers.get("x-permitted-cross-domain-policies"),
      "none",
    );
  });

  it("returns 413 PAYLOAD_TOO_LARGE for oversized JSON payloads over 1mb", async () => {
    const baseUrl = startServer();
    const hugeBody = JSON.stringify({ request: "a".repeat(1_200_000) });

    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: hugeBody,
    });

    assert.equal(res.status, 413);
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "PAYLOAD_TOO_LARGE");
  });

  it("returns 400 INVALID_JSON cleanly for malformed JSON bodies", async () => {
    const baseUrl = startServer();

    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"request": ',
    });

    assert.equal(res.status, 400);
    const body = (await res.json()) as { code?: string };
    assert.equal(body.code, "INVALID_JSON");
  });

  it("enforces per-IP rate limiting (429 with Retry-After) while keeping /api/health accessible", async () => {
    const baseUrl = startServer({
      rateLimit: { windowMs: 60_000, maxRequests: 2 },
    });

    const r1 = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(r2.status, 400);

    const r3 = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get("retry-after")) >= 1);
    const body = (await r3.json()) as { code?: string };
    assert.equal(body.code, "RATE_LIMIT_EXCEEDED");

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
  });

  it("rejects pathological field lengths in ProjectBriefSchema", () => {
    const oversized = ProjectBriefSchema.safeParse({
      projectTitle: "A".repeat(301),
      projectOverview: "Valid overview",
      clientGoals: [],
      confirmedRequirements: [],
      proposedDeliverables: [],
      scopeIncluded: [],
      scopeExcluded: [],
      timelineAndMilestones: [],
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
    });

    assert.equal(oversized.success, false);
  });

  it("handles concurrent PDF and DOCX exports safely", async () => {
    const baseUrl = startServer();
    const brief = {
      projectTitle: "Concurrent Audit Brief ₹80,000",
      projectOverview: "Verify concurrent multi-format export handling.",
      clientGoals: [],
      confirmedRequirements: [],
      proposedDeliverables: [],
      scopeIncluded: [],
      scopeExcluded: [],
      timelineAndMilestones: [],
      budget: {
        mentionedInRequest: true,
        summary: "Budget ₹80,000",
        status: "confirmed",
        evidence: null,
      },
      technicalRequirements: [],
      unresolvedDecisions: [],
      acceptanceCriteria: [],
      generatedDate: "2026-12-05T17:00:00.000Z",
    };

    const responses = await Promise.all([
      fetch(`${baseUrl}/api/brief/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      }),
      fetch(`${baseUrl}/api/brief/docx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      }),
      fetch(`${baseUrl}/api/brief/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      }),
      fetch(`${baseUrl}/api/brief/docx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      }),
    ]);

    for (const res of responses) {
      assert.equal(res.status, 200);
      const buf = Buffer.from(await res.arrayBuffer());
      assert.ok(buf.length > 500);
    }
  });

  it("enforces CORS origin restrictions, allowed methods, exposed headers, and credentials=false", async () => {
    const prodBaseUrl = startServer({
      clientOrigin: "https://app.briefready.example",
    });

    const allowedRes = await fetch(`${prodBaseUrl}/api/health`, {
      headers: { Origin: "https://app.briefready.example" },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(
      allowedRes.headers.get("access-control-allow-origin"),
      "https://app.briefready.example",
    );
    assert.equal(
      allowedRes.headers.get("access-control-allow-credentials"),
      null,
    );
    const exposed =
      allowedRes.headers.get("access-control-expose-headers") ?? "";
    assert.match(exposed, /Content-Disposition/i);
    assert.match(exposed, /Retry-After/i);

    const preflightAllowed = await fetch(`${prodBaseUrl}/api/brief/docx`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://app.briefready.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
      },
    });
    assert.equal(preflightAllowed.status, 204);
    assert.equal(
      preflightAllowed.headers.get("access-control-allow-origin"),
      "https://app.briefready.example",
    );
    assert.equal(
      preflightAllowed.headers.get("access-control-allow-methods"),
      "GET,POST,OPTIONS",
    );

    const disallowedRes = await fetch(`${prodBaseUrl}/api/health`, {
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(disallowedRes.headers.get("access-control-allow-origin"), null);

    const disallowedPreflight = await fetch(`${prodBaseUrl}/api/analyze`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "POST",
      },
    });
    assert.equal(
      disallowedPreflight.headers.get("access-control-allow-origin"),
      null,
    );

    const devBaseUrl = startServer({
      clientOrigin: "http://localhost:5173",
    });
    const devRes = await fetch(`${devBaseUrl}/api/health`, {
      headers: { Origin: "http://localhost:5173" },
    });
    assert.equal(
      devRes.headers.get("access-control-allow-origin"),
      "http://localhost:5173",
    );

    const trailingSlashBaseUrl = startServer({
      clientOrigin: "https://briefready.vercel.app/",
    });
    const trailingSlashRes = await fetch(`${trailingSlashBaseUrl}/api/health`, {
      headers: { Origin: "https://briefready.vercel.app" },
    });
    assert.equal(
      trailingSlashRes.headers.get("access-control-allow-origin"),
      "https://briefready.vercel.app",
    );
  });

  it("isolates rate limits per client IP via trustProxy=1 and resets after windowMs", async () => {
    const baseUrl = startServer({
      trustProxy: 1,
      rateLimit: { windowMs: 40, maxRequests: 1 },
    });

    const ip1First = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(ip1First.status, 400);

    const ip1Blocked = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(ip1Blocked.status, 429);

    // Different client IP remains unaffected
    const ip2Allowed = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.11",
      },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(ip2Allowed.status, 400);

    // After windowMs expires, IP 1 is allowed again
    await new Promise((resolve) => setTimeout(resolve, 60));
    const ip1Reset = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
      },
      body: JSON.stringify({ request: "" }),
    });
    assert.equal(ip1Reset.status, 400);
  });

  it("never leaks internal exception messages or stack traces on unexpected 500 errors", async () => {
    const throwingService: AiService = {
      runSmokeTest: async () => {
        throw new Error("Sensitive internal token xyz or /var/secret/path");
      },
      analyzeRequest: async () => {
        throw new Error("Sensitive internal token xyz or /var/secret/path");
      },
      generateQuestions: async () => {
        throw new Error("Sensitive internal token xyz");
      },
      resolveQuestionAnswer: async () => {
        throw new Error("Sensitive internal token xyz");
      },
      generateProjectBrief: async () => {
        throw new Error("Sensitive internal token xyz");
      },
    };

    const baseUrl = startServer({ aiService: throwingService });
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "Valid test request" }),
    });

    assert.equal(res.status, 500);
    const bodyText = await res.text();
    assert.equal(bodyText, JSON.stringify({ error: "Internal server error" }));
    assert.equal(bodyText.includes("Sensitive"), false);
    assert.equal(bodyText.includes("Error:"), false);
  });

  it("handles hostile control chars, HTML, Unicode, and ₹ safely in PDF and DOCX exports", async () => {
    const baseUrl = startServer();
    const hostileBrief = {
      projectTitle: "Audit\x00 <script>alert(1)</script> ₹80,000 ऑनलाइन",
      projectOverview:
        "Overview with\x07 control bytes, मराठी, தமிழ், 🚀, and & <tag> safety.",
      clientGoals: [],
      confirmedRequirements: [],
      proposedDeliverables: [],
      scopeIncluded: [],
      scopeExcluded: [],
      timelineAndMilestones: [],
      budget: {
        mentionedInRequest: true,
        summary: "Budget ₹80,000",
        status: "confirmed",
        evidence: null,
      },
      technicalRequirements: [],
      unresolvedDecisions: [],
      acceptanceCriteria: [],
      generatedDate: "2026-12-05T17:00:00.000Z",
    };

    const [pdfRes, docxRes] = await Promise.all([
      fetch(`${baseUrl}/api/brief/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: hostileBrief }),
      }),
      fetch(`${baseUrl}/api/brief/docx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: hostileBrief }),
      }),
    ]);

    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");

    assert.equal(docxRes.status, 200);
    const docxBuf = Buffer.from(await docxRes.arrayBuffer());
    assert.equal(docxBuf.subarray(0, 2).toString("ascii"), "PK");
  });

  it("fails startup safely without leaking secrets when production env vars are invalid", () => {
    const serverRoot = path.resolve(import.meta.dirname, "..");
    const secretSentinel = "cf-secret-sentinel-never-print";

    const invalidRun = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "-e",
        'import("./src/config/env.ts").then(() => console.log("ok"))',
      ],
      {
        cwd: serverRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          NODE_ENV: "production",
          PORT: "not-a-port",
          CLIENT_ORIGIN: "not-a-valid-url",
          TRUST_PROXY_HOPS: "99",
          CLOUDFLARE_API_TOKEN: secretSentinel,
        },
      },
    );

    assert.equal(invalidRun.status, 1);
    assert.match(
      invalidRun.stderr,
      /Invalid server environment configuration/,
    );
    assert.equal(invalidRun.stderr.includes(secretSentinel), false);
    assert.equal(invalidRun.stdout.includes(secretSentinel), false);

    const validProdRun = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "-e",
        'import("./src/config/env.ts").then(({ env }) => console.log(JSON.stringify({ mode: env.NODE_ENV, origin: env.CLIENT_ORIGIN, hops: env.TRUST_PROXY_HOPS })))',
      ],
      {
        cwd: serverRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          NODE_ENV: "production",
          PORT: "3001",
          CLIENT_ORIGIN: "https://briefready.example",
          TRUST_PROXY_HOPS: "1",
        },
      },
    );

    assert.equal(validProdRun.status, 0);
    assert.deepEqual(JSON.parse(validProdRun.stdout.trim()), {
      mode: "production",
      origin: "https://briefready.example",
      hops: 1,
    });
  });
});
