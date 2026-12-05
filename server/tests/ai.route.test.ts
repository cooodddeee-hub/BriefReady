import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { createCloudflareAiService } from "../src/ai/cloudflare.service.js";
import { createApp } from "../src/app.js";

describe("POST /api/ai/test", () => {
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

  it("returns 200 with validated AI smoke-test output", async () => {
    const aiService = createCloudflareAiService({
      config: {
        accountId: "acc-123",
        apiToken: "tok-456",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        timeoutMs: 500,
        retryDelayMs: 0,
      },
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            success: true,
            result: {
              response: {
                status: "success",
                message: "AI service response",
                testResult: "Hello BriefReady!",
              },
            },
          }),
          { status: 200 },
        ),
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/ai/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Say hello to BriefReady" }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, {
      status: "success",
      message: "AI service response",
      testResult: "Hello BriefReady!",
    });
  });

  it("returns 400 when request message is empty or missing", async () => {
    const aiService = createCloudflareAiService({
      config: {
        accountId: "acc-123",
        apiToken: "tok-456",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        timeoutMs: 500,
        retryDelayMs: 0,
      },
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/ai/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "   " }),
    });

    assert.equal(res.status, 400);
  });

  it("returns 503 without exposing credentials when server credentials are missing", async () => {
    const aiService = createCloudflareAiService({
      config: {
        accountId: undefined,
        apiToken: undefined,
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        timeoutMs: 500,
        retryDelayMs: 0,
      },
    });

    const baseUrl = startTestServer(aiService);
    const res = await fetch(`${baseUrl}/api/ai/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Say hello to BriefReady" }),
    });

    assert.equal(res.status, 503);
    const body = (await res.json()) as { code: string; error: string };
    assert.equal(body.code, "AI_MISSING_CREDENTIALS");
  });
});
