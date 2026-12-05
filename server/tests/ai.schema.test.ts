import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AI_ANALYSIS_JSON_SCHEMA,
  extractCloudflareModelOutput,
  parseRawAnalysisOutput,
} from "../src/ai/ai.schema.js";
import { AiServiceError } from "../src/ai/ai.types.js";

describe("ai.schema response extraction & validation", () => {
  it("extracts model output returned as a JSON object in result.response", () => {
    const payload = {
      success: true,
      errors: [],
      messages: [],
      result: {
        response: {
          confirmed: [
            {
              id: "conf-1",
              title: "Menu page",
              description: "Must have a menu page.",
              priority: "high",
              evidence: "a menu page",
            },
          ],
          unclear: [],
          missing: [
            {
              id: "miss-1",
              title: "Launch date",
              description: "Target launch date is missing.",
              priority: "high",
            },
          ],
        },
      },
    };

    const parsed = parseRawAnalysisOutput(payload);
    assert.equal(parsed.confirmed.length, 1);
    assert.equal(parsed.missing.length, 1);
    assert.equal(parsed.missing[0]?.evidence, null);
  });

  it("extracts model output returned as a JSON string in result.response", () => {
    const payload = {
      success: true,
      result: {
        response: JSON.stringify({
          confirmed: [],
          unclear: [
            {
              id: "uncl-1",
              title: "Modern design",
              description: "Subjective design requirement.",
              priority: "medium",
              evidence: "modern website",
            },
          ],
          missing: [],
        }),
      },
    };

    const parsed = parseRawAnalysisOutput(payload);
    assert.equal(parsed.unclear.length, 1);
    assert.equal(parsed.unclear[0]?.evidence, "modern website");
  });

  it("extracts Markdown-fenced JSON returned as a string", () => {
    const fenced = [
      "```json",
      JSON.stringify(
        {
          confirmed: [],
          unclear: [],
          missing: [
            {
              id: "miss-1",
              title: "Budget",
              description: "No budget provided.",
              priority: "medium",
              evidence: null,
            },
          ],
        },
        null,
        2,
      ),
      "```",
    ].join("\n");

    const parsed = parseRawAnalysisOutput({
      success: true,
      result: { response: fenced },
    });

    assert.equal(parsed.missing.length, 1);
    assert.equal(parsed.missing[0]?.id, "miss-1");
  });

  it("extracts nested choices[0].message.content when result.response is absent", () => {
    const parsed = parseRawAnalysisOutput({
      success: true,
      result: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                confirmed: [],
                unclear: [],
                missing: [],
              }),
            },
          },
        ],
      },
    });

    assert.deepEqual(parsed, { confirmed: [], unclear: [], missing: [] });
  });

  it("rejects envelope when result field is missing", () => {
    assert.throws(
      () => extractCloudflareModelOutput({ success: true, errors: [] }),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        assert.equal(err.statusCode, 502);
        return true;
      },
    );
  });

  it("rejects envelope when result.response is missing", () => {
    assert.throws(
      () => extractCloudflareModelOutput({ success: true, result: {} }),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        return true;
      },
    );
  });

  it("rejects malformed or truncated JSON strings", () => {
    assert.throws(
      () =>
        parseRawAnalysisOutput({
          success: true,
          result: {
            response: '{"confirmed":[{"id":"conf-1","title":"Menu',
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        assert.equal(err.message, "AI model output was not valid JSON.");
        return true;
      },
    );
  });

  it("rejects invalid schema structure or unsupported priority classification", () => {
    assert.throws(
      () =>
        parseRawAnalysisOutput({
          success: true,
          result: {
            response: {
              confirmed: [
                {
                  id: "conf-1",
                  title: "Menu",
                  description: "Include menu.",
                  priority: "critical",
                  evidence: "menu",
                },
              ],
              unclear: [],
            },
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof AiServiceError);
        assert.equal(err.code, "AI_INVALID_RESPONSE");
        return true;
      },
    );
  });

  it("avoids multi-type arrays in AI_ANALYSIS_JSON_SCHEMA for guided-decoding compatibility", () => {
    const serialized = JSON.stringify(AI_ANALYSIS_JSON_SCHEMA);
    assert.equal(serialized.includes('["string","null"]'), false);
  });
});
