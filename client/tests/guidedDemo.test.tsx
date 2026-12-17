import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RoutePage } from "../src/App.js";
import { GuidedDemoControls, GuidedDemoPage, GuidedDemoStepContent } from "../src/components/GuidedDemoPage.js";
import {
  canAcceptDemoDecision,
  createInitialGuidedDemoState,
  GUIDED_DEMO_STEPS,
  getGuidedDemoStepAnnouncement,
  guidedDemoReducer,
} from "../src/lib/guidedDemoState.js";

describe("Guided Demo — simulated data", () => {
  it("renders the persistent simulated label and avoids live product claims", () => {
    const html = renderToStaticMarkup(createElement(GuidedDemoPage));
    assert.match(html, /Guided Demo/);
    assert.match(html, /Simulated Data/);
    assert.match(html, /FICTIONAL SAMPLE PROJECT/);
    assert.match(html, /nothing is submitted or saved to the live workspace/i);
    assert.doesNotMatch(html, /accuracy|customers served|performance guarantee/i);
    const finalStep = renderToStaticMarkup(createElement(GuidedDemoStepContent, {
      stepIndex: 5,
      state: createInitialGuidedDemoState(),
      onAnswer: () => undefined,
      onReviewOutcome: () => undefined,
    }));
    assert.match(finalStep, /no export is created in this demo/i);
  });

  it("defines and renders the content for all six workflow steps", () => {
    assert.deepEqual(GUIDED_DEMO_STEPS, [
      "Original Request",
      "Requirement Analysis",
      "Multi-Source Intelligence",
      "Clarification Questions",
      "Requirement Resolution",
      "Final Project Brief",
    ]);

    const expectedContent = [
      /Start with the original request/,
      /Confirmed in sample source[\s\S]*Unclear in sample source[\s\S]*Missing detail/,
      /POSSIBLE CONFLICT[\s\S]*POSSIBLY COMPATIBLE/,
      /Answer the questions—or leave them open[\s\S]*What is the exact launch date/,
      /Choose what happens to each answer[\s\S]*Accept as a simulated decision[\s\S]*Leave unresolved/,
      /Neighborhood Bakery Website[\s\S]*Original-source facts[\s\S]*Source conflict[\s\S]*Visitor answers accepted[\s\S]*Unresolved questions and requirements[\s\S]*Deliverables to confirm[\s\S]*Next steps requiring real client confirmation/,
    ];

    for (let index = 0; index < GUIDED_DEMO_STEPS.length; index += 1) {
      const html = renderToStaticMarkup(createElement(GuidedDemoStepContent, {
        stepIndex: index,
        state: createInitialGuidedDemoState(),
        onAnswer: () => undefined,
        onReviewOutcome: () => undefined,
      }));
      assert.match(html, expectedContent[index]!);
    }
  });

  it("keeps Previous and Next bounded and preserves visitor answers while navigating", () => {
    let state = createInitialGuidedDemoState();
    state = guidedDemoReducer(state, { type: "previous" });
    assert.equal(state.stepIndex, 0);
    state = guidedDemoReducer(state, { type: "answer", questionId: "launch-date", value: "October 14" });
    state = guidedDemoReducer(state, { type: "next" });
    state = guidedDemoReducer(state, { type: "next" });
    assert.equal(state.stepIndex, 2);
    state = guidedDemoReducer(state, { type: "previous" });
    assert.equal(state.stepIndex, 1);
    assert.equal(state.answers["launch-date"], "October 14");
    state = guidedDemoReducer(state, { type: "go-to", index: 99 });
    assert.equal(state.stepIndex, 5);
    state = guidedDemoReducer(state, { type: "next" });
    assert.equal(state.stepIndex, 5);
    assert.equal(getGuidedDemoStepAnnouncement(state.stepIndex), "Step 6 of 6: Final Project Brief");
  });

  it("announces Next, Previous, and direct step navigation with one polite status region", () => {
    let state = createInitialGuidedDemoState();
    const announcements = [getGuidedDemoStepAnnouncement(state.stepIndex)];
    state = guidedDemoReducer(state, { type: "next" });
    announcements.push(getGuidedDemoStepAnnouncement(state.stepIndex));
    state = guidedDemoReducer(state, { type: "previous" });
    announcements.push(getGuidedDemoStepAnnouncement(state.stepIndex));
    state = guidedDemoReducer(state, { type: "go-to", index: 3 });
    announcements.push(getGuidedDemoStepAnnouncement(state.stepIndex));
    assert.deepEqual(announcements, [
      "Step 1 of 6: Original Request",
      "Step 2 of 6: Requirement Analysis",
      "Step 1 of 6: Original Request",
      "Step 4 of 6: Clarification Questions",
    ]);

    const html = renderToStaticMarkup(createElement(GuidedDemoPage));
    assert.match(html, /role="status" aria-live="polite" aria-atomic="true">Step 1 of 6: Original Request/);
    assert.equal((html.match(/aria-live="polite"/g) ?? []).length, 1);
    assert.doesNotMatch(html, /class="gd-step-panel"[^>]*aria-live/);
  });

  it("keeps navigation controls stable and focused controls available at both ends", () => {
    const firstStep = renderToStaticMarkup(createElement(GuidedDemoControls, {
      stepIndex: 0,
      onPrevious: () => undefined,
      onRestart: () => undefined,
      onNext: () => undefined,
      onFirstStep: () => undefined,
    }));
    assert.match(firstStep, /aria-disabled="true"[^>]*>Previous/);
    assert.match(firstStep, />Next: Requirement Analysis/);

    const lastStep = renderToStaticMarkup(createElement(GuidedDemoControls, {
      stepIndex: 5,
      onPrevious: () => undefined,
      onRestart: () => undefined,
      onNext: () => undefined,
      onFirstStep: () => undefined,
    }));
    assert.match(lastStep, />Previous/);
    assert.match(lastStep, />Restart demo/);
    assert.match(lastStep, />Back to first step/);
  });

  it("preserves explicit accept and leave-unresolved choices while navigating and resets both on answer edits", () => {
    let state = createInitialGuidedDemoState();
    state = guidedDemoReducer(state, { type: "answer", questionId: "payment-decision", value: "exclude" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "payment-decision", outcome: "accepted" });
    state = guidedDemoReducer(state, { type: "answer", questionId: "launch-date", value: "October 14" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "launch-date", outcome: "leave-unresolved" });
    state = guidedDemoReducer(state, { type: "go-to", index: 5 });
    assert.equal(state.answers["payment-decision"], "exclude");
    assert.equal(state.reviewOutcomes["payment-decision"], "accepted");
    assert.equal(state.answers["launch-date"], "October 14");
    assert.equal(state.reviewOutcomes["launch-date"], "leave-unresolved");
    state = guidedDemoReducer(state, { type: "answer", questionId: "launch-date", value: "October 21" });
    assert.equal(state.reviewOutcomes["launch-date"], undefined, "editing an answer requires a new review choice");
  });

  it("resets all answer drafts and review choices on restart", () => {
    let state = createInitialGuidedDemoState();
    state = guidedDemoReducer(state, { type: "answer", questionId: "payment-decision", value: "exclude" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "payment-decision", outcome: "accepted" });
    state = guidedDemoReducer(state, { type: "answer", questionId: "launch-date", value: "October 14" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "launch-date", outcome: "leave-unresolved" });
    state = guidedDemoReducer(state, { type: "go-to", index: 5 });
    state = guidedDemoReducer(state, { type: "restart" });
    assert.deepEqual(state, { stepIndex: 0, answers: {}, reviewOutcomes: {} });
  });

  it("keeps obviously uncertain answers unresolved and explains the limits of the demo rule", () => {
    const unanswered = createInitialGuidedDemoState();
    assert.equal(canAcceptDemoDecision("payment-decision", unanswered.answers), false);
    for (const answer of ["Maybe, I'm not sure", "Possibly in October", "It depends on the final budget?", "TBD"]) {
      assert.equal(canAcceptDemoDecision("launch-date", { "launch-date": answer }), false, answer);
    }
    assert.equal(canAcceptDemoDecision("payment-decision", { "payment-decision": "undecided" }), false);
    assert.equal(canAcceptDemoDecision("payment-decision", { "payment-decision": "include" }), true);

    const uncertainAnswer = guidedDemoReducer(unanswered, { type: "answer", questionId: "launch-date", value: "Maybe, I'm not sure" });
    const rejectedAcceptance = guidedDemoReducer(uncertainAnswer, { type: "review-outcome", questionId: "launch-date", outcome: "accepted" });
    assert.equal(rejectedAcceptance.reviewOutcomes["launch-date"], undefined);
    const leftUnresolved = guidedDemoReducer(rejectedAcceptance, { type: "review-outcome", questionId: "launch-date", outcome: "leave-unresolved" });
    assert.equal(leftUnresolved.reviewOutcomes["launch-date"], "leave-unresolved");

    const html = renderToStaticMarkup(createElement(GuidedDemoStepContent, {
      stepIndex: 4,
      state: uncertainAnswer,
      onAnswer: () => undefined,
      onReviewOutcome: () => undefined,
    }));
    assert.match(html, /Not reviewed yet/);
    assert.match(html, /illustrative demo rule flagged uncertainty/);
    assert.match(html, /not a live AI assessment or a complete uncertainty detector/);
    assert.match(html, /Leave unresolved/);
    assert.match(html, /disabled=""/);
  });

  it("keeps source facts, visitor answers, review decisions, unresolved items, and the payment conflict separate in the brief", () => {
    let state = createInitialGuidedDemoState();
    state = guidedDemoReducer(state, { type: "answer", questionId: "payment-decision", value: "include" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "payment-decision", outcome: "accepted" });
    state = guidedDemoReducer(state, { type: "answer", questionId: "launch-date", value: "Maybe in October" });
    state = guidedDemoReducer(state, { type: "review-outcome", questionId: "launch-date", outcome: "leave-unresolved" });
    const html = renderToStaticMarkup(createElement(GuidedDemoStepContent, {
      stepIndex: 5,
      state,
      onAnswer: () => undefined,
      onReviewOutcome: () => undefined,
    }));

    assert.match(html, /Original-source facts/);
    assert.match(html, /Client email: home page, menu page, and contact form requested/);
    assert.match(html, /Visitor answers accepted as simulated decisions/);
    assert.match(html, /not original-source evidence or client approval/);
    assert.match(html, /Unresolved questions and requirements/);
    assert.match(html, /explicitly left unresolved/);
    assert.match(html, /Source conflict · no winner selected/);
    assert.match(html, /Online payment must not be included in the first release/);
    assert.match(html, /For the first release, include online payment/);
    assert.match(html, /Next steps requiring real client confirmation/);
  });

  it("does not issue API calls or render LiveWorkspace on the demo route", () => {
    let calls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      calls += 1;
      throw new Error("The demo must not call fetch");
    }) as typeof fetch;

    let liveWorkspaceRenders = 0;
    function LiveWorkspaceProbe() {
      liveWorkspaceRenders += 1;
      return createElement("div", null, "live workspace");
    }

    try {
      const html = renderToStaticMarkup(createElement(RoutePage, {
        pathname: "/demo",
        LiveWorkspaceComponent: LiveWorkspaceProbe,
      }));
      assert.match(html, /Simulated Data/);
      assert.equal(calls, 0);
      assert.equal(liveWorkspaceRenders, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const source = readFileSync(new URL("../src/components/GuidedDemoPage.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(source, /(?:lib\/api|LiveWorkspace|\bfetch\s*\()/);
  });
});
