import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnalyzeResponse, QuestionsResponse } from "@briefready/shared";
import { isAnalysisStale, StaleAnalysisNotice } from "../src/App.js";
import { AnalysisWorkspace } from "../src/components/AnalysisWorkspace.js";
import { AppShell } from "../src/components/AppShell.js";
import { ClarificationQuestionsSection } from "../src/components/ClarificationQuestionsSection.js";
import { FeatureCards } from "../src/components/FeatureCards.js";
import {
  INTRO_STORAGE_KEY,
  IntroSplash,
  readIntroSeen,
} from "../src/components/IntroSplash.js";
import { RequestInputCard } from "../src/components/RequestInputCard.js";

const SAMPLE_ANALYSIS: AnalyzeResponse = {
  confirmed: [
    {
      id: "conf-1",
      title: "Menu Page",
      description: "Include a menu page for the restaurant.",
      priority: "high",
      evidence: "Add a menu page",
      verified: true,
    },
  ],
  unclear: [
    {
      id: "uncl-1",
      title: "ASAP Deadline",
      description: "Timeline lacks a specific launch date.",
      priority: "high",
      evidence: "ready ASAP",
      verified: true,
    },
  ],
  missing: [
    {
      id: "miss-1",
      title: "Menu Content Format",
      description: "How menu items will be managed is unspecified.",
      priority: "medium",
      evidence: null,
    },
  ],
  needsReview: [
    {
      id: "rev-1",
      title: "POS Integration",
      description: "Claimed integration without source quote.",
      priority: "medium",
      evidence: "integrate with Square",
      originalClassification: "confirmed",
      verified: false,
      verificationIssue: "quote_not_found",
    },
  ],
  verification: {
    verifiedCount: 2,
    unverifiedCount: 1,
    requiresHumanReview: true,
  },
  coverage: {
    totalClauses: 4,
    coveredClauses: 3,
    uncoveredClauses: ["contact information"],
    completeCoverage: false,
  },
  meta: {
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    analyzedAt: "2026-12-05T16:10:00.000Z",
  },
};

const SAMPLE_QUESTIONS: QuestionsResponse = {
  questions: [
    {
      id: "q-1",
      question: "What is the exact target launch date?",
      relatedRequirementId: "uncl-1",
      category: "timeline",
      priority: "high",
      whyItMatters: "Establishes sprint schedule and delivery expectations.",
      suggestedOptions: null,
    },
    {
      id: "q-2",
      question: "How would you like to update menu items after launch?",
      relatedRequirementId: "miss-1",
      category: "content",
      priority: "medium",
      whyItMatters: "Determines whether a CMS or static menu page is needed.",
      suggestedOptions: ["Static menu page", "Admin-editable menu"],
    },
  ],
  meta: {
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    generatedAt: "2026-12-05T16:20:00.000Z",
    totalQuestions: 2,
  },
};

describe("RequestInputCard", () => {
  it("renders loading state with disabled submit button and spinner label", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInputCard, {
        value: "Build a restaurant website",
        onChange: () => {},
        onInsertExample: () => {},
        onClear: () => {},
        onAnalyze: () => {},
        onRetry: () => {},
        validationError: null,
        analysisError: null,
        submissionNotice: null,
        isAnalyzing: true,
      }),
    );

    assert.match(html, /Analyzing Request\.\.\./);
    assert.match(html, /disabled=""/);
    assert.match(html, /26 \/ 10,000/);
  });

  it("renders retryable API error while preserving user request text", () => {
    const html = renderToStaticMarkup(
      createElement(RequestInputCard, {
        value: "Keep my original request intact",
        onChange: () => {},
        onInsertExample: () => {},
        onClear: () => {},
        onAnalyze: () => {},
        onRetry: () => {},
        validationError: null,
        analysisError: {
          message: "Cloudflare Workers AI is temporarily unavailable.",
          retryable: true,
        },
        submissionNotice: null,
        isAnalyzing: false,
      }),
    );

    assert.match(html, /Keep my original request intact/);
    assert.match(html, /Cloudflare Workers AI is temporarily unavailable\./);
    assert.match(html, />Retry</);
  });
});

describe("AnalysisWorkspace", () => {
  it("shows the active analysis status without duplicating the input loading announcement", () => {
    const html = renderToStaticMarkup(
      createElement(AnalysisWorkspace, {
        analysis: null,
        analyzedRequest: null,
        isAnalyzing: true,
        analysisError: null,
        questionsData: null,
        isGeneratingQuestions: false,
        questionsError: null,
        onGenerateQuestions: () => {},
        generatedBrief: null,
        editedBrief: null,
        hasUserEditedBrief: false,
        briefModel: null,
        isGeneratingBrief: false,
        briefError: null,
        pendingRegenerateBriefConfirm: false,
        onGenerateBrief: () => {},
        onConfirmRegenerateBrief: () => {},
        onCancelRegenerateBrief: () => {},
        onUpdateBrief: () => {},
        onRestoreGeneratedBrief: () => {},
      }),
    );

    assert.match(html, /Analyzing request\.\.\./);
    assert.match(html, /aria-busy="true"/);
    assert.doesNotMatch(html, /role="status"/);
  });

  it("renders all requirement categories, evidence verification, needsReview explanation, and incomplete coverage warning", () => {
    const html = renderToStaticMarkup(
      createElement(AnalysisWorkspace, {
        analysis: SAMPLE_ANALYSIS,
        analyzedRequest: "Original request text",
        isAnalyzing: false,
        analysisError: null,
        questionsData: SAMPLE_QUESTIONS,
        isGeneratingQuestions: false,
        questionsError: null,
        onGenerateQuestions: () => {},
        generatedBrief: null,
        editedBrief: null,
        hasUserEditedBrief: false,
        briefModel: null,
        isGeneratingBrief: false,
        briefError: null,
        pendingRegenerateBriefConfirm: false,
        onGenerateBrief: () => {},
        onConfirmRegenerateBrief: () => {},
        onCancelRegenerateBrief: () => {},
        onUpdateBrief: () => {},
        onRestoreGeneratedBrief: () => {},
      }),
    );

    // Categories & items
    assert.match(html, /Confirmed Requirements/);
    assert.match(html, /Menu Page/);
    assert.match(html, /Add a menu page/);
    assert.match(html, /Verified quote/);

    assert.match(html, /Unclear Requirements/);
    assert.match(html, /ASAP Deadline/);
    assert.match(html, /ready ASAP/);

    assert.match(html, /Missing Requirements/);
    assert.match(html, /Menu Content Format/);
    assert.match(html, /Evidence: None \(absent from original request\)/);

    // Needs Human Review
    assert.match(html, /Needs Human Review/);
    assert.match(html, /POS Integration/);
    assert.match(html, /Unverified — Needs Review/);
    assert.match(html, /could not be matched verbatim in the original request/);

    // Evidence Verification & Coverage Summary
    assert.match(html, /Evidence Verification/);
    assert.match(html, /Human Review Required/);
    assert.match(html, /Coverage Summary/);
    assert.match(html, /Incomplete Coverage/);
    assert.match(html, /Incomplete coverage detected/);
    assert.match(html, /contact information/);

    // Clarification Questions
    assert.match(html, /Clarification Questions/);
    assert.match(html, /What is the exact target launch date\?/);
    assert.match(html, /Related: ASAP Deadline \(uncl-1\)/);
    assert.match(html, /Suggested options to offer client \(not client answers\):/);
    assert.match(html, /Static menu page/);
  });
});

describe("ClarificationQuestionsSection", () => {
  it("shows unanswered count, editable answer controls, and keeps answer provenance distinct", () => {
    const question = SAMPLE_QUESTIONS.questions[0]!;
    const answer = {
      questionId: question.id,
      questionText: question.question,
      relatedRequirementId: question.relatedRequirementId,
      answer: "We can launch in six weeks.",
      answerStatus: "answered" as const,
      resolutionStatus: "partially_resolved" as const,
      disposition: "undecided" as const,
      interpretation: "A relative timeline was supplied, but no date.",
      followUpQuestion: "What calendar date should launch target?",
      source: "user_answer" as const,
      updatedAt: "2026-12-10T00:00:00.000Z",
    };
    const html = renderToStaticMarkup(createElement(ClarificationQuestionsSection, {
      analysis: SAMPLE_ANALYSIS,
      questionsData: SAMPLE_QUESTIONS,
      isGenerating: false,
      questionsError: null,
      onGenerateQuestions: () => {},
      resolutions: { [question.id]: answer },
      answerDrafts: { [question.id]: answer.answer },
      resolvingQuestionIds: [],
      answerErrors: {},
      onAnswerDraftChange: () => {},
      onSubmitAnswer: () => {},
    }));
    assert.match(html, /1 unanswered/);
    assert.match(html, /Edit answer/);
    assert.match(html, /Update answer/);
    assert.match(html, /User-provided answer/);
    assert.match(html, /not original client request evidence/);
    assert.match(html, /not saved across refreshes/);
  });

  it("renders Generate Questions button after analysis, loading state, and error retry state", () => {
    const readyHtml = renderToStaticMarkup(
      createElement(ClarificationQuestionsSection, {
        analysis: SAMPLE_ANALYSIS,
        questionsData: null,
        isGenerating: false,
        questionsError: null,
        onGenerateQuestions: () => {},
      }),
    );
    assert.match(readyHtml, /Generate Questions/);

    const loadingHtml = renderToStaticMarkup(
      createElement(ClarificationQuestionsSection, {
        analysis: SAMPLE_ANALYSIS,
        questionsData: null,
        isGenerating: true,
        questionsError: null,
        onGenerateQuestions: () => {},
      }),
    );
    assert.match(loadingHtml, /Generating Questions\.\.\./);
    assert.match(loadingHtml, /disabled=""/);

    const errorHtml = renderToStaticMarkup(
      createElement(ClarificationQuestionsSection, {
        analysis: SAMPLE_ANALYSIS,
        questionsData: null,
        isGenerating: false,
        questionsError: {
          message: "Failed to generate clarification questions.",
          retryable: true,
        },
        onGenerateQuestions: () => {},
      }),
    );
    assert.match(errorHtml, /Failed to generate clarification questions\./);
    assert.match(errorHtml, />Retry</);
  });
});

describe("IntroSplash & FeatureCards", () => {
  it("renders CodeAstra India 2026 splash content safely when forceVisible is set and defaults hidden in Node SSR", () => {
    assert.equal(readIntroSeen(), true);
    assert.equal(INTRO_STORAGE_KEY, "briefready_intro_seen_v1");

    const hiddenHtml = renderToStaticMarkup(createElement(IntroSplash));
    assert.equal(hiddenHtml, "");

    const visibleHtml = renderToStaticMarkup(
      createElement(IntroSplash, { forceVisible: true }),
    );
    assert.match(visibleHtml, /Welcome to CodeAstra India 2026/);
    assert.match(visibleHtml, /Team S8UL/);
    assert.match(visibleHtml, /BriefReady/);
    assert.match(
      visibleHtml,
      /Turn Unclear Requests Into Clear Project Plans\./,
    );
    assert.match(visibleHtml, /Skip intro/);
  });

  it("renders updated product feature highlights including PDF & DOCX exports", () => {
    const html = renderToStaticMarkup(createElement(FeatureCards));
    assert.match(html, /Evidence-Based Analysis/);
    assert.match(html, /Clarification Questions/);
    assert.match(html, /Editable Project Briefs/);
    assert.match(html, /PDF &amp; DOCX Exports/);
  });
});

describe("AppShell Header Layering & Stale Analysis Notice", () => {
  it("layers the sticky editorial header above page content and exposes responsive navigation", () => {
    const html = renderToStaticMarkup(
      createElement(AppShell, {
        activeSection: "workspace",
        onSelectSection: () => {},
        apiHealth: "online",
        onCheckApiHealth: () => {},
        children: createElement("div", null, "Workspace content"),
      }),
    );

    assert.match(html, /<header[^>]*sticky top-0 z-30/);
    assert.match(html, /<nav aria-label="Main navigation"/);
    assert.match(html, /aria-label="Open navigation menu"/);
  });

  it("detects stale analysis after request edits and renders Re-analyze prompt cleanly", () => {
    assert.equal(
      isAnalysisStale("Build website", "Build website", SAMPLE_ANALYSIS, false),
      false,
    );
    assert.equal(
      isAnalysisStale("  Build website  ", "Build website", SAMPLE_ANALYSIS, false),
      false,
    );
    assert.equal(
      isAnalysisStale("Build mobile app", "Build website", SAMPLE_ANALYSIS, true),
      false,
    );
    assert.equal(
      isAnalysisStale("Build mobile app", "Build website", null, false),
      false,
    );
    assert.equal(
      isAnalysisStale("Build mobile app", "Build website", SAMPLE_ANALYSIS, false),
      true,
    );

    const noticeHtml = renderToStaticMarkup(
      createElement(StaleAnalysisNotice, { onReanalyze: () => {} }),
    );
    assert.match(noticeHtml, /client request text has changed/i);
    assert.match(noticeHtml, /previously analyzed request/i);
    assert.match(noticeHtml, />Re-analyze Request</);
  });
});
