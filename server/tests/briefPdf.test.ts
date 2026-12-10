import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import zlib from "node:zlib";
import { buildBriefPdfFilename, type ProjectBrief } from "@briefready/shared";
import { createApp } from "../src/app.js";
import { resolveBundledFontsDir } from "../src/pdf/briefPdf.fonts.js";
import { generateBriefPdf, sanitizePdfText } from "../src/pdf/briefPdf.service.js";

function utf16BeHexToString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length === 0 || clean.length % 2 !== 0) return "";
  const buf = Buffer.from(clean, "hex");
  if (buf.length === 1) {
    return String.fromCharCode(buf[0]!);
  }
  const copy = Buffer.from(buf);
  copy.swap16();
  return copy.toString("utf16le");
}

function parseToUnicodeCmap(cmapText: string): Map<number, string> {
  const map = new Map<number, string>();

  for (const block of cmapText.matchAll(
    /beginbfchar\s*([\s\S]*?)endbfchar/g,
  )) {
    const body = block[1] ?? "";
    for (const pair of body.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F\s]+)>/g)) {
      const src = Number.parseInt(pair[1]!, 16);
      map.set(src, utf16BeHexToString(pair[2]!));
    }
  }

  for (const block of cmapText.matchAll(
    /beginbfrange\s*([\s\S]*?)endbfrange/g,
  )) {
    const body = block[1] ?? "";
    for (const arrMatch of body.matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]/g,
    )) {
      const start = Number.parseInt(arrMatch[1]!, 16);
      const end = Number.parseInt(arrMatch[2]!, 16);
      const entries = Array.from(arrMatch[3]!.matchAll(/<([0-9a-fA-F\s]+)>/g));
      for (let code = start; code <= end; code++) {
        const entry = entries[code - start];
        if (entry?.[1]) {
          map.set(code, utf16BeHexToString(entry[1]));
        }
      }
    }

    const withoutArrays = body.replace(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[[\s\S]*?\]/g,
      "",
    );

    for (const seqMatch of withoutArrays.matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g,
    )) {
      const start = Number.parseInt(seqMatch[1]!, 16);
      const end = Number.parseInt(seqMatch[2]!, 16);
      let dst = Number.parseInt(seqMatch[3]!, 16);
      for (let code = start; code <= end; code++) {
        map.set(code, String.fromCodePoint(dst));
        dst += 1;
      }
    }
  }

  return map;
}

function extractPdfStrings(pdfBuffer: Buffer): string {
  const latin = pdfBuffer.toString("latin1");
  const objBodies = new Map<number, string>();
  const objStreams = new Map<number, string>();

  for (const objMatch of latin.matchAll(/(?:^|\n)(\d+)\s+0\s+obj\b([\s\S]*?)\nendobj/g)) {
    const objId = Number.parseInt(objMatch[1]!, 10);
    const body = objMatch[2] ?? "";
    objBodies.set(objId, body);

    const streamMatch = body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
    if (streamMatch?.[1]) {
      try {
        const inflated = zlib
          .inflateSync(Buffer.from(streamMatch[1], "latin1"))
          .toString("latin1");
        objStreams.set(objId, inflated);
      } catch {
        objStreams.set(objId, streamMatch[1]);
      }
    }
  }

  // Map font resource object ID -> ToUnicode CMap
  const fontObjToCmap = new Map<number, Map<number, string>>();
  for (const [objId, body] of objBodies.entries()) {
    const toUnicodeMatch = body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (toUnicodeMatch?.[1]) {
      const cmapObjId = Number.parseInt(toUnicodeMatch[1], 10);
      const cmapStream = objStreams.get(cmapObjId);
      if (cmapStream) {
        fontObjToCmap.set(objId, parseToUnicodeCmap(cmapStream));
      }
    }
  }

  // Map font resource name (e.g., F1, F2) across the document -> CMap
  const fontNameToCmap = new Map<string, Map<number, string>>();
  for (const fontDictMatch of latin.matchAll(/\/Font\s*<<([\s\S]*?)>>/g)) {
    for (const entry of fontDictMatch[1]!.matchAll(
      /\/(F\d+)\s+(\d+)\s+0\s+R/g,
    )) {
      const cmap = fontObjToCmap.get(Number.parseInt(entry[2]!, 10));
      if (cmap) {
        fontNameToCmap.set(entry[1]!, cmap);
      }
    }
  }

  const decodedLines: string[] = [latin];

  for (const streamText of objStreams.values()) {
    if (!streamText.includes("BT") && !streamText.includes("TJ") && !streamText.includes("Tj")) {
      continue;
    }
    let activeFontName: string | null = null;
    for (const line of streamText.split(/\r?\n/)) {
      const tfMatch = line.match(/\/(F\d+)\s+[\d.]+\s+Tf/);
      if (tfMatch?.[1]) {
        activeFontName = tfMatch[1];
      }

      const activeCmap = activeFontName
        ? fontNameToCmap.get(activeFontName)
        : undefined;

      let lineText = "";
      for (const hexMatch of line.matchAll(/<([0-9a-fA-F]{2,})>/g)) {
        const hex = hexMatch[1]!;
        if (activeCmap && hex.length % 4 === 0) {
          for (let i = 0; i < hex.length; i += 4) {
            const cid = Number.parseInt(hex.slice(i, i + 4), 16);
            lineText += activeCmap.get(cid) ?? "";
          }
        } else if (hex.length % 2 === 0) {
          lineText += Buffer.from(hex, "hex").toString("latin1");
        }
      }
      if (lineText.length > 0) {
        decodedLines.push(lineText);
      }
    }
  }

  return decodedLines.join("\n");
}

function makeSampleBrief(overrides: Partial<ProjectBrief> = {}): ProjectBrief {
  return {
    projectTitle: "Online Learning Platform MVP",
    projectOverview:
      "Bootcamp learning platform with video courses, quizzes, and progress tracking.",
    clientGoals: [
      {
        id: "g-1",
        text: "Deliver an engaging coding bootcamp learning portal.",
        status: "confirmed",
        relatedRequirementId: "conf-1",
        evidence: "online learning platform for coding bootcamps",
      },
    ],
    confirmedRequirements: [
      {
        id: "cr-1",
        text: "Video courses library for students.",
        status: "confirmed",
        relatedRequirementId: "conf-2",
        evidence: "video courses",
      },
      {
        id: "cr-2",
        text: "Student quizzes and progress tracking.",
        status: "confirmed",
        relatedRequirementId: "conf-3",
        evidence: "student quizzes, and progress tracking",
      },
    ],
    proposedDeliverables: [
      {
        id: "del-1",
        text: "Responsive Course Player and Quiz Engine.",
        status: "proposed",
        relatedRequirementId: "conf-2",
        evidence: "video courses",
      },
    ],
    scopeIncluded: [
      {
        id: "inc-1",
        text: "Video course playback and student progress dashboard.",
        status: "confirmed",
        relatedRequirementId: "conf-3",
        evidence: "progress tracking",
      },
    ],
    scopeExcluded: [
      {
        id: "excl-1",
        text: "Certificates deferred until Phase 2 confirmation.",
        status: "to_be_confirmed",
        relatedRequirementId: "uncl-3",
        evidence: "introduce certificates eventually",
      },
    ],
    timelineAndMilestones: [
      {
        id: "ms-1",
        title: "Phase 1 Bootcamp MVP Launch",
        targetTiming: "To Be Confirmed (requested ready quickly)",
        status: "to_be_confirmed",
        relatedRequirementId: "uncl-1",
        evidence: "ready quickly",
      },
    ],
    budget: {
      mentionedInRequest: false,
      summary: "To Be Confirmed — no budget constraints mentioned.",
      status: "to_be_confirmed",
      evidence: null,
    },
    technicalRequirements: [
      {
        id: "tr-1",
        text: "Responsive web UI across desktop and mobile browsers.",
        status: "proposed",
        relatedRequirementId: null,
        evidence: null,
      },
    ],
    unresolvedDecisions: [
      {
        id: "ud-1",
        topic: "Live Mentor Chat",
        detail: "Confirm whether mentor chat is required for Phase 1.",
        status: "to_be_confirmed",
        relatedRequirementId: "uncl-2",
        evidence: "Maybe add live mentor chat if that is not too complex",
      },
    ],
    acceptanceCriteria: [
      {
        id: "ac-1",
        text: "Students can watch video courses, take quizzes, and view completion progress.",
        status: "proposed",
        relatedRequirementId: "conf-3",
        evidence: "student quizzes, and progress tracking",
      },
    ],
    userProvidedAnswers: [],
    generatedDate: "2026-12-05T17:30:00.000Z",
    ...overrides,
  };
}

describe("PDF filename & text sanitization", () => {
  it("sanitizes project titles into safe PDF filenames", () => {
    assert.equal(
      buildBriefPdfFilename(":Online Learning Platform"),
      "online-learning-platform-project-brief.pdf",
    );
    assert.equal(
      buildBriefPdfFilename("Custom Bootcamp LMS Brief"),
      "custom-bootcamp-lms-brief.pdf",
    );
    assert.equal(
      buildBriefPdfFilename("../../etc/passwd!!"),
      "etc-passwd-project-brief.pdf",
    );
    assert.equal(
      buildBriefPdfFilename("   ---   "),
      "briefready-project-brief.pdf",
    );
  });

  it("strips control characters, keeps HTML as plain text, preserves ₹ & Indian Unicode, and marks unsupported glyphs", () => {
    const cleaned = sanitizePdfText("Title\x00 <script>alert(1)</script> — MVP");
    assert.equal(cleaned, "Title <script>alert(1)</script> — MVP");

    const unicode = sanitizePdfText(
      "Budget: ₹80,000 | हिंदी ऑनलाइन मंच | मराठी | தமிழ் | বাংলা | 🚀",
    );
    assert.equal(
      unicode,
      "Budget: ₹80,000 | हिंदी ऑनलाइन मंच | मराठी | தமிழ் | বাংলা | \uFFFD",
    );
  });

  it("bundles SIL OFL Noto font assets locally on disk", () => {
    const fontsDir = resolveBundledFontsDir();
    assert.ok(fs.existsSync(path.join(fontsDir, "NotoSans-Regular.ttf")));
    assert.ok(fs.existsSync(path.join(fontsDir, "NotoSans-Bold.ttf")));
    assert.ok(fs.existsSync(path.join(fontsDir, "NotoSans-Italic.ttf")));
    assert.ok(fs.existsSync(path.join(fontsDir, "NotoSansDevanagari-Regular.ttf")));
    assert.ok(fs.existsSync(path.join(fontsDir, "OFL-LICENSE.txt")));
  });
});

describe("generateBriefPdf", () => {
  it("labels user answers and their provenance in PDF exports", async () => {
    const brief = makeSampleBrief({ userProvidedAnswers: [{
      questionId: "q-budget", questionText: "What budget should we use?", relatedRequirementId: "miss-1",
      answer: "Keep it under ₹50,000.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include",
      interpretation: "Budget ceiling supplied by the user.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
    }] });
    const { buffer } = await generateBriefPdf(brief);
    const text = extractPdfStrings(buffer);
    assert.match(text, /User-Provided Answers/);
    assert.match(text, /User-provided answer/);
    assert.match(text, /not original client request evidence/);
  });

  it("generates a valid multi-section PDF containing current edited values, status labels, evidence, and page numbers", async () => {
    const editedBrief = makeSampleBrief({
      projectTitle: "Edited Bootcamp LMS Brief",
      proposedDeliverables: [
        {
          id: "del-custom",
          text: "Custom Edited Deliverable XYZ",
          status: "proposed",
          relatedRequirementId: null,
          evidence: null,
        },
      ],
    });

    const { buffer, pageCount } = await generateBriefPdf(editedBrief);

    assert.ok(buffer.subarray(0, 5).toString("ascii") === "%PDF-");
    assert.match(buffer.toString("latin1"), /%%EOF\s*$/);
    assert.ok(pageCount >= 1);

    const text = extractPdfStrings(buffer);
    assert.match(text, /Edited Bootcamp LMS Brief/);
    assert.match(text, /Custom Edited Deliverable XYZ/);
    assert.match(text, /\[CONFIRMED\]/);
    assert.match(text, /\[PROPOSED\]/);
    assert.match(text, /\[TO BE CONFIRMED\]/);
    assert.match(text, /2026-12-05/);
    assert.match(text, /Page 1 of/);
  });

  it("handles long content and renders multiple pages without clipping", async () => {
    const longText = Array.from(
      { length: 22 },
      (_, idx) =>
        `Long deliverable item #${idx + 1}: This detailed specification describes video encoding, student quiz scoring, progress persistence, and responsive layout verification across devices.`,
    ).join(" ");

    const manyItems = Array.from({ length: 14 }, (_, idx) => ({
      id: `item-${idx + 1}`,
      text: `Requirement #${idx + 1}: Support bootcamp cohort tracking, quiz grading, and instructor feedback workflows across desktop and mobile.`,
      status: "proposed" as const,
      relatedRequirementId: null,
      evidence: null,
    }));

    const { buffer, pageCount } = await generateBriefPdf(
      makeSampleBrief({
        projectOverview: longText,
        proposedDeliverables: manyItems,
        acceptanceCriteria: manyItems,
      }),
    );

    assert.ok(pageCount >= 2, `Expected >= 2 pages, got ${pageCount}`);
    const text = extractPdfStrings(buffer);
    assert.match(text, /Page 1 of/);
    assert.match(text, /Page 2 of/);
    assert.match(text, /Requirement #14/);
  });

  it("preserves Indian rupee symbol (₹), Indian-language Unicode text, and visible fallback markers in generated PDF text", async () => {
    const unicodeBrief = makeSampleBrief({
      projectTitle: "ऑनलाइन शिक्षण मंच — Online Learning Portal",
      projectOverview:
        "Phase 1 portal budget ₹80,000 for हिंदी और मराठी learners, plus தமிழ் support. Unsupported marker: 🚀",
      budget: {
        mentionedInRequest: true,
        summary: "Confirmed client budget: ₹80,000 for Phase 1 MVP delivery.",
        status: "confirmed",
        evidence: "budget ₹80,000",
      },
    });

    const { buffer, pageCount } = await generateBriefPdf(unicodeBrief);
    assert.ok(buffer.subarray(0, 5).toString("ascii") === "%PDF-");
    assert.ok(pageCount >= 1);

    const extracted = extractPdfStrings(buffer);
    assert.match(extracted, /₹80,000/);
    assert.match(extracted, /ऑनलाइन/);
    assert.match(extracted, /मंच/);
    assert.match(extracted, /मराठी/);
    assert.match(extracted, /தமிழ்/);
    assert.match(extracted, /\uFFFD/);
    assert.match(extracted, /Online Learning Portal/);
  });

  it("handles empty optional sections cleanly", async () => {
    const { buffer, pageCount } = await generateBriefPdf(
      makeSampleBrief({
        clientGoals: [],
        confirmedRequirements: [],
        proposedDeliverables: [],
        scopeIncluded: [],
        scopeExcluded: [],
        timelineAndMilestones: [],
        technicalRequirements: [],
        unresolvedDecisions: [],
        acceptanceCriteria: [],
      }),
    );

    assert.ok(buffer.subarray(0, 5).toString("ascii") === "%PDF-");
    assert.ok(pageCount >= 1);
    const text = extractPdfStrings(buffer);
    assert.match(text, /No acceptance criteria specified\./);
  });
});

describe("POST /api/brief/pdf", () => {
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

  function startTestServer() {
    const app = createApp();
    const server = app.listen(0);
    servers.push(server);
    const address = server.address() as AddressInfo;
    return `http://127.0.0.1:${address.port}`;
  }

  it("returns 200 application/pdf with sanitized attachment filename", async () => {
    const baseUrl = startTestServer();
    const res = await fetch(`${baseUrl}/api/brief/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief: makeSampleBrief({ projectTitle: "My Custom Brief!!" }),
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.equal(
      res.headers.get("content-disposition"),
      'attachment; filename="my-custom-brief.pdf"',
    );
    const arrayBuffer = await res.arrayBuffer();
    const pdfBuffer = Buffer.from(arrayBuffer);
    assert.equal(pdfBuffer.subarray(0, 5).toString("ascii"), "%PDF-");
  });

  it("returns 400 for invalid brief data", async () => {
    const baseUrl = startTestServer();
    const res = await fetch(`${baseUrl}/api/brief/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief: { ...makeSampleBrief(), projectTitle: "   " },
      }),
    });

    assert.equal(res.status, 400);
  });
});
