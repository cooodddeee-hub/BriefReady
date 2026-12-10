import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnalyzeResponse, ProjectBrief } from "@briefready/shared";
import { ProjectBriefSection } from "../src/components/ProjectBriefSection.js";
import { formatBriefAsText } from "../src/lib/briefFormatter.js";

const SAMPLE_ANALYSIS: AnalyzeResponse = {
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
      title: "ASAP Timeline",
      description: "Timeline undefined.",
      priority: "high",
      evidence: "ready ASAP",
      verified: true,
    },
  ],
  missing: [
    {
      id: "miss-1",
      title: "Target Launch Date",
      description: "Exact deadline absent.",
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
  meta: {
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    analyzedAt: "2026-12-05T17:00:00.000Z",
  },
};

const SAMPLE_BRIEF: ProjectBrief = {
  projectTitle: "Restaurant Website MVP",
  projectOverview: "Clean website with menu page and unresolved timeline.",
  clientGoals: [
    {
      id: "g-1",
      text: "Showcase the restaurant menu online.",
      status: "confirmed",
      relatedRequirementId: "conf-1",
      evidence: "Add a menu page",
    },
  ],
  confirmedRequirements: [
    {
      id: "cr-1",
      text: "Dedicated menu page.",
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
  scopeIncluded: [
    {
      id: "inc-1",
      text: "Menu page design and implementation.",
      status: "confirmed",
      relatedRequirementId: "conf-1",
      evidence: "Add a menu page",
    },
  ],
  scopeExcluded: [
    {
      id: "excl-1",
      text: "Table booking deferred until Phase 2 confirmation.",
      status: "to_be_confirmed",
      relatedRequirementId: null,
      evidence: null,
    },
  ],
  timelineAndMilestones: [
    {
      id: "ms-1",
      title: "Phase 1 Launch",
      targetTiming: "To Be Confirmed",
      status: "to_be_confirmed",
      relatedRequirementId: "miss-1",
      evidence: null,
    },
  ],
  budget: {
    mentionedInRequest: false,
    summary: "To Be Confirmed — no budget mentioned.",
    status: "to_be_confirmed",
    evidence: null,
  },
  technicalRequirements: [
    {
      id: "tr-1",
      text: "Responsive mobile-first layout.",
      status: "proposed",
      relatedRequirementId: null,
      evidence: null,
    },
  ],
  unresolvedDecisions: [
    {
      id: "ud-1",
      topic: "Target Launch Date",
      detail: "Client requested ASAP without a fixed calendar date.",
      status: "to_be_confirmed",
      relatedRequirementId: "uncl-1",
      evidence: "ready ASAP",
    },
  ],
  acceptanceCriteria: [
    {
      id: "ac-1",
      text: "Menu page renders cleanly on desktop and mobile.",
      status: "proposed",
      relatedRequirementId: "conf-1",
      evidence: "Add a menu page",
    },
  ],
  generatedDate: "2026-12-05T17:00:00.000Z",
};

describe("ProjectBriefSection", () => {
  it("renders Generate Project Brief button, loading state, and retryable error state", () => {
    const readyHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: null,
        editedBrief: null,
        hasUserEditedBrief: false,
        briefModel: null,
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );
    assert.match(readyHtml, /Generate Project Brief/);

    const loadingHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: null,
        editedBrief: null,
        hasUserEditedBrief: false,
        briefModel: null,
        isGenerating: true,
        briefError: null,
        pendingRegenerateConfirm: false,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );
    assert.match(loadingHtml, /Generating Project Brief\.\.\./);
    assert.match(loadingHtml, /Preparing the editable project brief/);
    assert.match(loadingHtml, /Organizing the verified analysis into a document/);

    const errorHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: null,
        editedBrief: null,
        hasUserEditedBrief: false,
        briefModel: null,
        isGenerating: false,
        briefError: {
          message: "Failed to generate brief.",
          retryable: true,
        },
        pendingRegenerateConfirm: false,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );
    assert.match(errorHtml, /Failed to generate brief\./);
    assert.match(errorHtml, />Retry</);
  });

  it("renders all editable brief sections, status badges, add/remove controls, copy, restore, and overwrite guard", () => {
    const html = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: {
          ...SAMPLE_BRIEF,
          projectTitle: "Edited Restaurant Brief Title",
          proposedDeliverables: [
            ...SAMPLE_BRIEF.proposedDeliverables,
            {
              id: "del-2",
              text: "Added Custom Deliverable",
              status: "proposed",
              relatedRequirementId: null,
              evidence: null,
            },
          ],
        },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: true,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(html, /Edited Restaurant Brief Title/);
    assert.match(html, /Added Custom Deliverable/);
    assert.match(html, /Add Deliverable/);
    assert.match(html, /Remove Proposed Deliverables item 1/);
    assert.match(html, /Copy Brief/);
    assert.match(html, /Export PDF/);
    assert.match(html, /Export DOCX/);
    assert.match(html, /Restore Generated/);
    assert.match(html, /Confirm Regenerate/);
    assert.match(html, /Confirmed/);
    assert.match(html, /Proposed/);
    assert.match(html, /To Be Confirmed/);
    assert.match(html, /Target Launch Date/);
  });

  it("renders Export PDF loading and error states while keeping user edits", () => {
    const exportingHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: { ...SAMPLE_BRIEF, projectTitle: "User Edited Title" },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        isExportingPdfOverride: true,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(exportingHtml, /Exporting PDF\.\.\./);
    assert.match(exportingHtml, /User Edited Title/);

    const errorHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: { ...SAMPLE_BRIEF, projectTitle: "User Edited Title" },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        pdfErrorOverride: "Unable to reach the BriefReady server to export the PDF.",
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(errorHtml, /Unable to reach the BriefReady server to export the PDF\./);
    assert.match(errorHtml, /User Edited Title/);
    assert.match(errorHtml, /Copy Brief/);
    assert.match(errorHtml, /Restore Generated/);
  });

  it("renders Export DOCX loading and error states while keeping user edits and Export PDF", () => {
    const exportingDocxHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: { ...SAMPLE_BRIEF, projectTitle: "User Edited DOCX Title" },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        isExportingDocxOverride: true,
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(exportingDocxHtml, /Exporting DOCX\.\.\./);
    assert.match(exportingDocxHtml, /User Edited DOCX Title/);
    assert.match(exportingDocxHtml, /Export PDF/);

    const errorDocxHtml = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: { ...SAMPLE_BRIEF, projectTitle: "User Edited DOCX Title" },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        docxErrorOverride: "Unable to reach the BriefReady server to export the DOCX.",
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(
      errorDocxHtml,
      /Unable to reach the BriefReady server to export the DOCX\./,
    );
    assert.match(errorDocxHtml, /User Edited DOCX Title/);
    assert.match(errorDocxHtml, /Export PDF/);
    assert.match(errorDocxHtml, /Copy Brief/);
    assert.match(errorDocxHtml, /Restore Generated/);
  });

  it("renders user-friendly clipboard error feedback without discarding brief edits", () => {
    const html = renderToStaticMarkup(
      createElement(ProjectBriefSection, {
        analysis: SAMPLE_ANALYSIS,
        hasGeneratedQuestions: true,
        generatedBrief: SAMPLE_BRIEF,
        editedBrief: { ...SAMPLE_BRIEF, projectTitle: "User Edited Copy Title" },
        hasUserEditedBrief: true,
        briefModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        isGenerating: false,
        briefError: null,
        pendingRegenerateConfirm: false,
        copyErrorOverride:
          "Unable to copy the brief to your clipboard. Check browser clipboard permissions or select and copy the text manually.",
        onGenerateBrief: () => {},
        onConfirmRegenerate: () => {},
        onCancelRegenerate: () => {},
        onUpdateBrief: () => {},
        onRestoreGenerated: () => {},
      }),
    );

    assert.match(
      html,
      /Unable to copy the brief to your clipboard\. Check browser clipboard permissions/,
    );
    assert.match(html, /User Edited Copy Title/);
    assert.match(html, /Copy Brief/);
  });
});

describe("formatBriefAsText", () => {
  it("marks the generated brief stale without discarding manual edits", () => {
    const edited = { ...SAMPLE_BRIEF, projectTitle: "My manual title" };
    const html = renderToStaticMarkup(createElement(ProjectBriefSection, {
      analysis: SAMPLE_ANALYSIS,
      hasGeneratedQuestions: true,
      generatedBrief: SAMPLE_BRIEF,
      editedBrief: edited,
      hasUserEditedBrief: true,
      briefModel: "test-model",
      isGenerating: false,
      briefError: null,
      pendingRegenerateConfirm: true,
      resolutionsAreStale: true,
      onGenerateBrief: () => {},
      onConfirmRegenerate: () => {},
      onCancelRegenerate: () => {},
      onUpdateBrief: () => {},
      onRestoreGenerated: () => {},
    }));
    assert.match(html, /Clarification answers have changed/);
    assert.match(html, /My manual title/);
    assert.match(html, /Confirm Regenerate/);
  });

  it("labels accepted answers as user-provided and keeps them separate from evidence", () => {
    const text = formatBriefAsText({ ...SAMPLE_BRIEF, userProvidedAnswers: [{
      questionId: "q-budget", questionText: "What budget should we use?", relatedRequirementId: null,
      answer: "Keep it under ₹50,000.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "include",
      interpretation: "Budget ceiling supplied by the user.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
    }] });
    assert.match(text, /USER-PROVIDED ANSWERS & RESOLVED DECISIONS/);
    assert.match(text, /User-provided answer: Keep it under/);
    assert.match(text, /not original client request evidence/);
  });

  it("formats edited brief fields, status labels, and evidence quotes cleanly for copying", () => {
    const edited: ProjectBrief = {
      ...SAMPLE_BRIEF,
      projectTitle: "Custom Edited Title",
      proposedDeliverables: [
        {
          id: "del-1",
          text: "Custom Deliverable Item",
          status: "proposed",
          relatedRequirementId: null,
          evidence: null,
        },
      ],
    };

    const text = formatBriefAsText(edited);
    assert.match(text, /PROJECT BRIEF: Custom Edited Title/);
    assert.match(text, /\[Confirmed\] Dedicated menu page\. \(Evidence: "Add a menu page"\)/);
    assert.match(text, /\[Proposed\] Custom Deliverable Item/);
    assert.match(text, /\[To Be Confirmed\] To Be Confirmed — no budget mentioned\./);
    assert.match(text, /\[To Be Confirmed\] Target Launch Date: Client requested ASAP/);
  });
});
