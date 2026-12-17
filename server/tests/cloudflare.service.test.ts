import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AiServiceError } from "../src/ai/ai.types.js";
import { createCloudflareAiService } from "../src/ai/cloudflare.service.js";

const TEST_ACCOUNT_ID = "test-account-id-123";
const TEST_API_TOKEN = "super-secret-cf-token-xyz";
const TEST_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function makeConfig(overrides: Partial<Parameters<typeof createCloudflareAiService>[0]> = {}) {
  return {
    accountId: TEST_ACCOUNT_ID,
    apiToken: TEST_API_TOKEN,
    model: TEST_MODEL,
    timeoutMs: 500,
    retryDelayMs: 0,
    ...overrides.config,
  };
}

describe("CloudflareAiService", () => {
  it("throws a clear AI_MISSING_CREDENTIALS error when env credentials are missing", async () => {
    let fetchCalled = false;
    const service = createCloudflareAiService({
      config: {
        accountId: undefined,
        apiToken: undefined,
        model: TEST_MODEL,
        timeoutMs: 500,
        retryDelayMs: 0,
      },
      fetchFn: async () => {
        fetchCalled = true;
        throw new Error("Should not call fetch");
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_MISSING_CREDENTIALS");
        assert.equal(err.statusCode, 503);
        assert.equal(err.retryable, false);
        return true;
      },
    );

    assert.equal(fetchCalled, false);
  });

  it("throws AI_MISSING_CREDENTIALS when placeholder values are used", async () => {
    const service = createCloudflareAiService({
      config: {
        accountId: "your_cloudflare_account_id",
        apiToken: "your_cloudflare_api_token",
        model: TEST_MODEL,
        timeoutMs: 500,
        retryDelayMs: 0,
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_MISSING_CREDENTIALS");
        return true;
      },
    );
  });

  it("returns validated structured output for a valid Cloudflare JSON string response", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async (input, init) => {
        capturedUrl = String(input);
        capturedInit = init;
        return new Response(
          JSON.stringify({
            success: true,
            errors: [],
            result: {
              response: JSON.stringify({
                status: "success",
                message: "AI service response",
                testResult: "Hello from BriefReady Workers AI!",
              }),
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    });

    const result = await service.runSmokeTest("Say hello to BriefReady");

    assert.deepEqual(result, {
      status: "success",
      message: "AI service response",
      testResult: "Hello from BriefReady Workers AI!",
    });
    assert.equal(
      capturedUrl,
      `https://api.cloudflare.com/client/v4/accounts/${TEST_ACCOUNT_ID}/ai/run/${TEST_MODEL}`,
    );
    assert.equal(capturedInit?.method, "POST");
    assert.deepEqual(capturedInit?.headers, {
      Authorization: `Bearer ${TEST_API_TOKEN}`,
      "Content-Type": "application/json",
    });

    const sentBody = JSON.parse(String(capturedInit?.body)) as {
      response_format?: { type?: string; json_schema?: unknown };
      messages?: Array<{ role: string; content: string }>;
    };
    assert.equal(sentBody.response_format?.type, "json_schema");
    assert.equal(sentBody.messages?.[1]?.content, "Say hello to BriefReady");
  });

  it("returns validated structured output when Cloudflare returns an object response", async () => {
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            success: true,
            result: {
              response: {
                status: "success",
                message: "AI service response",
                testResult: "Structured object validated",
              },
            },
          }),
          { status: 200 },
        ),
    });

    const result = await service.runSmokeTest("Say hello to BriefReady");
    assert.equal(result.testResult, "Structured object validated");
  });

  it("rejects invalid JSON or schema-mismatched AI responses without retrying", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              response: '{"status":"unexpected","message":"bad"}',
            },
          }),
          { status: 200 },
        );
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        assert.equal(err.statusCode, 502);
        return true;
      },
    );
    assert.equal(calls, 1);
  });

  it("rejects malformed non-JSON model output strings", async () => {
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            success: true,
            result: {
              response: "not valid json at all",
            },
          }),
          { status: 200 },
        ),
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        return true;
      },
    );
  });

  it("rejects provider-declared errors even with HTTP 200 and sanitizes their content", async () => {
    for (const envelope of [
      {
        success: false,
        errors: [{ code: 70001, message: "PROVIDER_ERROR_SECRET_MARKER" }],
        result: { response: JSON.stringify({ status: "success", message: "ok", testResult: "ok" }) },
      },
      {
        success: true,
        errors: [{ code: 70002, message: "PROVIDER_ERROR_SECRET_MARKER" }],
        result: { response: JSON.stringify({ status: "success", message: "ok", testResult: "ok" }) },
      },
    ]) {
      const errors: string[] = [];
      const originalError = console.error;
      console.error = (...args: unknown[]) => { errors.push(args.map(String).join(" ")); };
      const service = createCloudflareAiService({
        config: makeConfig(),
        fetchFn: async () => new Response(JSON.stringify(envelope), { status: 200 }),
      });
      try {
        await assert.rejects(() => service.runSmokeTest("private prompt"), (error: unknown) => {
          assert.ok(error instanceof AiServiceError);
          assert.equal(error.code, "AI_INVALID_RESPONSE");
          assert.equal(error.message, "Cloudflare Workers AI returned an unexpected response envelope.");
          assert.equal(error.message.includes("PROVIDER_ERROR_SECRET_MARKER"), false);
          return true;
        });
      } finally {
        console.error = originalError;
      }
      assert.equal(errors.join("\n").includes("PROVIDER_ERROR_SECRET_MARKER"), false);
    }
  });

  it("does not retry Cloudflare authentication failures (401/403) and never leaks secrets", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response(
          JSON.stringify({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }),
          { status: 401 },
        );
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_AUTH_ERROR");
        assert.equal(err.statusCode, 502);
        assert.equal(err.retryable, false);
        assert.equal(err.message.includes(TEST_API_TOKEN), false);
        assert.equal(err.message.includes(TEST_ACCOUNT_ID), false);
        return true;
      },
    );
    assert.equal(calls, 1);
  });

  it("does not retry invalid request errors (400)", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response("Bad Request", { status: 400 });
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_BAD_REQUEST");
        assert.equal(err.retryable, false);
        return true;
      },
    );
    assert.equal(calls, 1);
  });

  it("retries once on transient Cloudflare server errors (503) and fails after 2 attempts", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response("Service Unavailable", { status: 503 });
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_PROVIDER_ERROR");
        assert.equal(err.statusCode, 502);
        return true;
      },
    );
    assert.equal(calls, 2);
  });

  it("recovers when a transient 503 is followed by a valid 200 response on retry", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        if (calls === 1) {
          return new Response("Temporary failure", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              response: {
                status: "success",
                message: "AI service response",
                testResult: "Recovered on retry",
              },
            },
          }),
          { status: 200 },
        );
      },
    });

    const result = await service.runSmokeTest("Say hello to BriefReady");
    assert.equal(calls, 2);
    assert.equal(result.testResult, "Recovered on retry");
  });

  it("aborts on client request timeout without duplicating the timed-out AI call, returning retryable AI_TIMEOUT (504)", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: {
        accountId: TEST_ACCOUNT_ID,
        apiToken: TEST_API_TOKEN,
        model: TEST_MODEL,
        timeoutMs: 30,
        retryDelayMs: 0,
      },
      fetchFn: (_input, init) => {
        calls++;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_TIMEOUT");
        assert.equal(err.statusCode, 504);
        assert.equal(err.retryable, true);
        return true;
      },
    );
    assert.equal(calls, 1);
  });

  it("retries once on fast upstream 408 timeout and fails with 504 AI_TIMEOUT after 2 attempts", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response("Request Timeout", { status: 408 });
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_TIMEOUT");
        assert.equal(err.statusCode, 504);
        assert.equal(err.retryable, true);
        return true;
      },
    );
    assert.equal(calls, 2);
  });

  it("applies 45s minimum timeout floor for production configs and logs sanitized AI diagnostics", async () => {
    const capturedLogs: string[] = [];
    const origInfo = console.info;
    const origError = console.error;
    console.info = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(" "));
    };
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(" "));
    };

    const sensitiveUserText = "Build confidential fintech portal for Acme Corp";

    try {
      const service = createCloudflareAiService({
        config: {
          accountId: TEST_ACCOUNT_ID,
          apiToken: TEST_API_TOKEN,
          model: TEST_MODEL,
          timeoutMs: 15000,
          retryDelayMs: 0,
        },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              success: true,
              result: {
                response: {
                  confirmed: [
                    {
                      id: "conf-1",
                      title: "Fintech Portal",
                      description: "Build fintech portal.",
                      priority: "high",
                      evidence: "confidential fintech portal",
                    },
                  ],
                  unclear: [],
                  missing: [],
                },
              },
            }),
            { status: 200 },
          ),
      });

      const analysis = await service.analyzeRequest(sensitiveUserText);
      assert.equal(analysis.confirmed.length, 1);
    } finally {
      console.info = origInfo;
      console.error = origError;
    }

    const combined = capturedLogs.join("\n");
    assert.match(combined, /event=attempt_start/);
    assert.match(combined, /operation=analyze_request/);
    assert.match(combined, /timeoutMs=45000/);
    assert.match(combined, /requestId=[a-f0-9-]+/);
    assert.match(combined, /event=request_success/);
    assert.match(combined, /elapsedMs=\d+/);
    assert.match(combined, /status=200/);
    assert.match(combined, /code=OK/);
    assert.equal(combined.includes(TEST_API_TOKEN), false);
    assert.equal(combined.includes(TEST_ACCOUNT_ID), false);
    assert.equal(combined.includes("Authorization"), false);
    assert.equal(combined.includes(sensitiveUserText), false);
  });

  it("retries once on Cloudflare 429 rate-limit responses and stops after 2 attempts", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response("Too Many Requests", { status: 429 });
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_PROVIDER_ERROR");
        assert.equal(err.statusCode, 502);
        assert.equal(err.retryable, true);
        return true;
      },
    );
    assert.equal(calls, 2);
  });

  it("rejects empty AI string output without retrying", async () => {
    let calls = 0;
    const service = createCloudflareAiService({
      config: makeConfig(),
      fetchFn: async () => {
        calls++;
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              response: "   ",
            },
          }),
          { status: 200 },
        );
      },
    });

    await assert.rejects(
      () => service.runSmokeTest("Say hello to BriefReady"),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        assert.equal(err.statusCode, 502);
        return true;
      },
    );
    assert.equal(calls, 1);
  });
});
