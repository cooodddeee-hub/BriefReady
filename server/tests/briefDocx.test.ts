import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import zlib from "node:zlib";
import { buildBriefDocxFilename, type ProjectBrief } from "@briefready/shared";
import { createApp } from "../src/app.js";
import {
  DOCX_MIME_TYPE,
  generateBriefDocx,
  sanitizeDocxText,
} from "../src/docx/briefDocx.service.js";

/**
 * Parses ZIP Central Directory + Local File Headers from a .docx Buffer and inflates entries.
 */
function readZipEntries(zipBuffer: Buffer): Map<string, string> {
  const entries = new Map<string, string>();
  const eocdOffset = zipBuffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocdOffset >= 0, "Expected End of Central Directory signature");

  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const centralDirEnd = centralDirOffset + centralDirSize;

  let cursor = centralDirOffset;
  while (cursor < centralDirEnd) {
    assert.equal(
      zipBuffer.readUInt32LE(cursor),
      0x02014b50,
      "Expected Central Directory file header signature",
    );
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
    const name = zipBuffer
      .subarray(cursor + 46, cursor + 46 + nameLen)
      .toString("utf8");

    assert.equal(
      zipBuffer.readUInt32LE(localHeaderOffset),
      0x04034b50,
      `Expected Local File Header signature for ${name}`,
    );
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      entries.set(name, rawData.toString("utf8"));
    } else if (compressionMethod === 8) {
      entries.set(name, zlib.inflateRawSync(rawData).toString("utf8"));
    } else {
      assert.fail(`Unsupported ZIP compression method ${compressionMethod}`);
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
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

describe("DOCX filename & text sanitization", () => {
  it("sanitizes project titles into safe .docx filenames", () => {
    assert.equal(
      buildBriefDocxFilename(":Online Learning Platform"),
      "online-learning-platform-project-brief.docx",
    );
    assert.equal(
      buildBriefDocxFilename("Custom Bootcamp LMS Brief"),
      "custom-bootcamp-lms-brief.docx",
    );
    assert.equal(
      buildBriefDocxFilename("../../etc/passwd!!"),
      "etc-passwd-project-brief.docx",
    );
    assert.equal(
      buildBriefDocxFilename("   ---   "),
      "briefready-project-brief.docx",
    );
  });

  it("preserves Unicode text and ₹ while stripping disallowed XML control bytes", () => {
    const cleaned = sanitizeDocxText(
      "Title\x00 ₹80,000\nऑनलाइन मंच — मराठी & <script>alert(1)</script>",
    );
    assert.equal(
      cleaned,
      "Title ₹80,000\nऑनलाइन मंच — मराठी & <script>alert(1)</script>",
    );
  });
});

describe("generateBriefDocx", () => {
  it("labels submitted answers separately from original request evidence", async () => {
    const brief = makeSampleBrief({ userProvidedAnswers: [{
      questionId: "q-budget", questionText: "What budget should we use?", relatedRequirementId: "miss-1",
      answer: "Keep it under ₹50,000.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include",
      interpretation: "Budget ceiling supplied by the user.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
    }] });
    const entries = readZipEntries(await generateBriefDocx(brief));
    const xml = entries.get("word/document.xml") ?? "";
    assert.match(xml, /User-Provided Answers &amp; Resolved Decisions/);
    assert.match(xml, /Keep it under/);
    assert.match(xml, /Source: User-provided answer; not original client request evidence/);
  });

  it("creates a valid OOXML ZIP archive containing all sections, current edits, status badges, and evidence", async () => {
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

    const buffer = await generateBriefDocx(editedBrief);

    assert.equal(buffer.subarray(0, 2).toString("ascii"), "PK");
    const entries = readZipEntries(buffer);

    assert.ok(entries.has("[Content_Types].xml"));
    assert.ok(entries.has("_rels/.rels"));
    assert.ok(entries.has("word/document.xml"));
    assert.ok(entries.has("word/styles.xml"));

    const documentXml = entries.get("word/document.xml") ?? "";
    assert.match(documentXml, /Edited Bootcamp LMS Brief/);
    assert.match(documentXml, /Custom Edited Deliverable XYZ/);
    assert.match(documentXml, /1\. Project Overview/);
    assert.match(documentXml, /2\. Client Goals/);
    assert.match(documentXml, /3\. Confirmed Requirements/);
    assert.match(documentXml, /4\. Proposed Deliverables/);
    assert.match(documentXml, /5\. Scope Included/);
    assert.match(documentXml, /6\. Scope Excluded/);
    assert.match(documentXml, /7\. Timeline &amp; Milestones/);
    assert.match(documentXml, /8\. Budget/);
    assert.match(documentXml, /9\. Technical Requirements/);
    assert.match(documentXml, /10\. Unresolved Decisions/);
    assert.match(documentXml, /11\. Acceptance Criteria/);
    assert.match(documentXml, /\[CONFIRMED\]/);
    assert.match(documentXml, /\[PROPOSED\]/);
    assert.match(documentXml, /\[TO BE CONFIRMED\]/);
    assert.match(documentXml, /2026-12-05/);
    assert.match(documentXml, /Ref: conf-2/);
    assert.match(documentXml, /Evidence:/);

    const footerEntries = Array.from(entries.entries())
      .filter(([name]) => /^word\/footer\d+\.xml$/.test(name))
      .map(([, xml]) => xml)
      .join("\n");
    assert.match(footerEntries, /BriefReady — Project Brief/);
    assert.match(footerEntries, /PAGE/);
    assert.match(footerEntries, /NUMPAGES/);
  });

  it("preserves ₹, Indian-language Unicode scripts, and XML escaping safely in document.xml", async () => {
    const unicodeBrief = makeSampleBrief({
      projectTitle: "ऑनलाइन शिक्षण मंच — Online Learning Portal",
      projectOverview:
        "Phase 1 portal budget ₹80,000 for हिंदी और मराठी learners, plus தமிழ் & <tag> safety.",
      budget: {
        mentionedInRequest: true,
        summary: "Confirmed budget: ₹80,000 for Phase 1 MVP.",
        status: "confirmed",
        evidence: "budget ₹80,000",
      },
    });

    const buffer = await generateBriefDocx(unicodeBrief);
    const entries = readZipEntries(buffer);
    const documentXml = entries.get("word/document.xml") ?? "";

    assert.match(documentXml, /₹80,000/);
    assert.match(documentXml, /ऑनलाइन शिक्षण मंच/);
    assert.match(documentXml, /हिंदी और मराठी/);
    assert.match(documentXml, /தமிழ்/);
    assert.match(documentXml, /&lt;tag&gt;/);
    assert.doesNotMatch(documentXml, /<tag>/);
  });

  it("handles long multi-page content and repeating table headers without clipping", async () => {
    const hugeDescription = Array.from(
      { length: 28 },
      (_, idx) =>
        `Detailed paragraph #${idx + 1}: Multi-line architectural specification covering adaptive streaming, assessments, and ₹80,000 Phase 1 scope.`,
    ).join("\n");

    const manyItems = Array.from({ length: 18 }, (_, idx) => ({
      id: `req-${idx + 1}`,
      text: `Requirement #${idx + 1}: Support cohort progress analytics, quizzes, and mobile responsiveness.`,
      status: "proposed" as const,
      relatedRequirementId: null,
      evidence: null,
    }));

    const buffer = await generateBriefDocx(
      makeSampleBrief({
        projectOverview: hugeDescription,
        proposedDeliverables: [
          {
            id: "huge-item",
            text: hugeDescription,
            status: "confirmed",
            relatedRequirementId: "conf-1",
            evidence: "video courses",
          },
          ...manyItems,
        ],
        acceptanceCriteria: manyItems,
      }),
    );

    const entries = readZipEntries(buffer);
    const documentXml = entries.get("word/document.xml") ?? "";
    assert.match(documentXml, /Requirement #18/);
    assert.match(documentXml, /Detailed paragraph #28/);
    assert.match(documentXml, /<w:tblHeader\/>/);
    assert.match(documentXml, /<w:keepNext\/>/);
  });

  it("handles empty optional sections cleanly", async () => {
    const buffer = await generateBriefDocx(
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

    const entries = readZipEntries(buffer);
    const documentXml = entries.get("word/document.xml") ?? "";
    assert.match(documentXml, /No client goals specified\./);
    assert.match(documentXml, /No acceptance criteria specified\./);
  });
});

describe("POST /api/brief/docx", () => {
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

  it("returns 200 with DOCX MIME type, sanitized filename, no-store cache header, and valid ZIP", async () => {
    const baseUrl = startTestServer();
    const res = await fetch(`${baseUrl}/api/brief/docx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief: makeSampleBrief({ projectTitle: ":Edited Learning Brief!!" }),
      }),
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), DOCX_MIME_TYPE);
    assert.equal(
      res.headers.get("content-disposition"),
      'attachment; filename="edited-learning-brief.docx"',
    );
    assert.equal(res.headers.get("cache-control"), "no-store");

    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(0, 2).toString("ascii"), "PK");
    const entries = readZipEntries(buf);
    assert.match(
      entries.get("word/document.xml") ?? "",
      /:Edited Learning Brief!!/,
    );
  });

  it("returns 400 for invalid brief payload", async () => {
    const baseUrl = startTestServer();
    const res = await fetch(`${baseUrl}/api/brief/docx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief: { ...makeSampleBrief(), projectTitle: "   " },
      }),
    });

    assert.equal(res.status, 400);
  });
});
