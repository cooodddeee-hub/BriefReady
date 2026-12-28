import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LiveWorkspaceTour } from "../src/components/LiveWorkspaceTour.js";
import {
  createInitialLiveWorkspaceTourState,
  calculateLiveWorkspaceTourCardPosition,
  chooseLiveWorkspaceTourTargetSet,
  clipLiveWorkspaceTourBounds,
  getLiveWorkspaceTourKeyAction,
  isLiveWorkspaceTourTargetMeasurable,
  isLiveWorkspaceTourTargetPainted,
  isLiveWorkspaceTourLaunchRequested,
  LIVE_WORKSPACE_TOUR_STEPS,
  liveWorkspaceTourReducer,
  removeNestedLiveWorkspaceTourTargets,
  resolveLiveWorkspaceTourTargets,
  shouldAutoOpenLiveWorkspaceTour,
} from "../src/lib/liveWorkspaceTour.js";

describe("Live Workspace walkthrough", () => {
  it("opens with a Take a Tour control and defines the seven real product chapters", () => {
    const html = renderToStaticMarkup(createElement(LiveWorkspaceTour, { analysisAvailable: false, questionsAvailable: false }));
    assert.match(html, />Take a Tour</);
    assert.doesNotMatch(html, /role="dialog"/);
    assert.equal(LIVE_WORKSPACE_TOUR_STEPS.length, 7);
    assert.deepEqual(LIVE_WORKSPACE_TOUR_STEPS.map(({ title }) => title), [
      "Smart Requirement Analysis",
      "Evidence verification",
      "Multi-Source Analysis",
      "Conflict and Relationship Detection",
      "Clarification Workflow",
      "Project Readiness",
      "Final Project Brief and Exports",
    ]);
  });

  it("supports opening, Next, Previous, and direct step navigation", () => {
    let state = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    assert.deepEqual(state, { isOpen: true, stepIndex: 0 });
    state = liveWorkspaceTourReducer(state, { type: "next" });
    state = liveWorkspaceTourReducer(state, { type: "next" });
    assert.equal(state.stepIndex, 2);
    state = liveWorkspaceTourReducer(state, { type: "previous" });
    assert.equal(state.stepIndex, 1);
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 6 });
    assert.equal(state.stepIndex, 6);
    state = liveWorkspaceTourReducer(state, { type: "next" });
    assert.equal(state.stepIndex, 6);
  });

  it("keeps every later transition stable, including Step 4 to 5 and repeated backward navigation", () => {
    let state = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    const visited: string[] = [LIVE_WORKSPACE_TOUR_STEPS[state.stepIndex]!.title];
    for (let index = 0; index < 6; index += 1) {
      state = liveWorkspaceTourReducer(state, { type: "next" });
      visited.push(LIVE_WORKSPACE_TOUR_STEPS[state.stepIndex]!.title);
    }
    assert.deepEqual(visited, LIVE_WORKSPACE_TOUR_STEPS.map(({ title }) => title));
    assert.equal(state.stepIndex, 6);

    state = liveWorkspaceTourReducer(state, { type: "previous" }); // 7 -> 6
    state = liveWorkspaceTourReducer(state, { type: "previous" }); // 6 -> 5
    assert.equal(state.stepIndex, 4);
    state = liveWorkspaceTourReducer(state, { type: "next" }); // 5 -> 6
    state = liveWorkspaceTourReducer(state, { type: "next" }); // 6 -> 7
    assert.equal(state.stepIndex, 6);
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 3 });
    assert.equal(state.stepIndex, 3);
    state = liveWorkspaceTourReducer(state, { type: "next" }); // 4 -> 5
    assert.equal(state.stepIndex, 4);
    state = liveWorkspaceTourReducer(state, { type: "previous" });
    assert.equal(state.stepIndex, 3);
  });

  it("advances and reverses through all seven chapters even when no spotlight target can be measured", () => {
    let state = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    const measuredTargets: HTMLElement[] = [];
    const visited = [state.stepIndex];
    for (let click = 0; click < 6; click += 1) {
      // Navigation uses only reducer state; an empty target result does not participate.
      assert.equal(measuredTargets.length, 0);
      state = liveWorkspaceTourReducer(state, { type: "next" });
      visited.push(state.stepIndex);
    }
    assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 6]);
    for (let click = 0; click < 6; click += 1) {
      state = liveWorkspaceTourReducer(state, { type: "previous" });
    }
    assert.equal(state.stepIndex, 0);
    assert.equal(state.isOpen, true);
  });

  it("handles each Step 5 boundary in both directions and restarts cleanly from Step 5", () => {
    let state = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 3 });
    state = liveWorkspaceTourReducer(state, { type: "next" }); // Step 4 -> Step 5
    assert.equal(state.stepIndex, 4);
    state = liveWorkspaceTourReducer(state, { type: "next" }); // Step 5 -> Step 6
    assert.equal(state.stepIndex, 5);
    state = liveWorkspaceTourReducer(state, { type: "previous" }); // Step 6 -> Step 5
    assert.equal(state.stepIndex, 4);
    state = liveWorkspaceTourReducer(state, { type: "previous" }); // Step 5 -> Step 4
    assert.equal(state.stepIndex, 3);
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 4 });
    state = liveWorkspaceTourReducer(state, { type: "close" });
    state = liveWorkspaceTourReducer(state, { type: "open" });
    assert.deepEqual(state, { isOpen: true, stepIndex: 0 });
  });

  it("uses one outer spotlight for nested Step 5 targets and positions its card within the viewport", () => {
    const clarificationSection = { id: "clarification-questions" };
    const resolutionPanel = { id: "requirement-resolution" };
    const unrelatedPanel = { id: "another-section" };
    const children = new Map<object, object[]>([
      [clarificationSection, [resolutionPanel]],
      [resolutionPanel, []],
      [unrelatedPanel, []],
    ]);
    const targets = removeNestedLiveWorkspaceTourTargets(
      [clarificationSection, resolutionPanel, unrelatedPanel],
      (parent, child) => children.get(parent)?.includes(child) ?? false,
    );
    assert.deepEqual(targets, [clarificationSection, unrelatedPanel]);
    assert.deepEqual(
      LIVE_WORKSPACE_TOUR_STEPS[4]!.targets,
      ["clarification-questions", "requirement-resolution"],
      "both real tour anchors remain configured while the nested one is excluded from the mask",
    );

    const below = calculateLiveWorkspaceTourCardPosition(1200, 900, 448, 220, {
      left: 300, top: 200, width: 500, height: 180,
    });
    assert.deepEqual(below, { left: 326, top: 396 });
    const above = calculateLiveWorkspaceTourCardPosition(390, 700, 358, 250, {
      left: 20, top: 420, width: 350, height: 210,
    });
    assert.deepEqual(above, { left: 16, top: 154 });
    assert.ok(above.top >= 16 && above.left >= 16 && above.left + 358 <= 390 - 16);
  });

  it("uses always-present workspace targets for all seven chapters before any user input", () => {
    const stableTargets = new Set([
      "request-input",
      "confirmed-requirements",
      "multi-source-analysis",
      "clarification-questions",
      "project-readiness",
      "project-brief-entry",
    ]);
    const stepsWithStableTargets = [0, 1, 2, 3, 4, 5, 6].map((index) => {
      const step = LIVE_WORKSPACE_TOUR_STEPS[index]!;
      return step.targets.some((target) => stableTargets.has(target)) ||
        Boolean(step.fallbackTargets?.some((target) => stableTargets.has(target)));
    });
    assert.deepEqual(stepsWithStableTargets, [true, true, true, true, true, true, true]);
    assert.equal(LIVE_WORKSPACE_TOUR_STEPS[0]!.fallbackTargets?.[0], "request-input");
    assert.equal(LIVE_WORKSPACE_TOUR_STEPS[1]!.fallbackTargets?.[0], "confirmed-requirements");
    assert.equal(LIVE_WORKSPACE_TOUR_STEPS[3]!.fallbackTargets?.[0], "multi-source-analysis");
    assert.equal(LIVE_WORKSPACE_TOUR_STEPS[6]!.fallbackTargets?.[0], "project-brief-entry");
    assert.ok(LIVE_WORKSPACE_TOUR_STEPS[1]!.fallbackDescription?.includes("after a request has been analyzed"));
    assert.ok(LIVE_WORKSPACE_TOUR_STEPS[3]!.fallbackDescription?.includes("two to four sources"));
    assert.ok(LIVE_WORKSPACE_TOUR_STEPS[6]!.fallbackDescription?.includes("will not generate a brief"));
    assert.deepEqual(chooseLiveWorkspaceTourTargetSet([], ["request-input"]), {
      targets: ["request-input"],
      usingFallback: true,
    });
    assert.deepEqual(chooseLiveWorkspaceTourTargetSet(["evidence-quote"], ["confirmed-requirements"]), {
      targets: ["evidence-quote"],
      usingFallback: false,
    });
  });

  it("rejects missing, hidden, and zero-size targets and never renders a full dim mask without a measured cutout", () => {
    assert.equal(isLiveWorkspaceTourTargetMeasurable({ width: 10, height: 10 }), true);
    assert.equal(isLiveWorkspaceTourTargetMeasurable({ width: 0, height: 10 }), false);
    assert.equal(isLiveWorkspaceTourTargetMeasurable({ width: 10, height: 0 }), false);
    assert.equal(isLiveWorkspaceTourTargetMeasurable({ width: 10, height: 10 }, "none"), false);
    assert.equal(isLiveWorkspaceTourTargetMeasurable({ width: 10, height: 10 }, "block", "hidden"), false);
    assert.equal(isLiveWorkspaceTourTargetPainted(0), false);
    assert.equal(isLiveWorkspaceTourTargetPainted(0.01), false);
    assert.equal(isLiveWorkspaceTourTargetPainted(0.1), true);
    assert.deepEqual(resolveLiveWorkspaceTourTargets(["absent"], new Set()), { available: [], missing: ["absent"] });
    assert.deepEqual(
      clipLiveWorkspaceTourBounds({ left: -20, top: 40, width: 100, height: 50 }, 400, 300),
      { left: 8, top: 32, width: 80, height: 66 },
      "partially offscreen targets are clipped to the same viewport coordinate space as the fixed SVG",
    );
    assert.equal(clipLiveWorkspaceTourBounds({ left: -200, top: 20, width: 50, height: 40 }, 400, 300), null);

    const tourSource = readFileSync(new URL("../src/components/LiveWorkspaceTour.tsx", import.meta.url), "utf8");
    assert.match(tourSource, /spotlightRects\.length > 0 && <svg/);
    assert.match(tourSource, /className=\{`br-tour-layer\$\{spotlightRects\.length === 0 \? " is-explanation-only" : ""\}`\}/);
    assert.match(tourSource, /style\.display === "none" \|\| style\.visibility === "hidden"/);
    assert.match(tourSource, /isLiveWorkspaceTourTargetPainted\(opacity\)/);
    assert.match(tourSource, /clipLiveWorkspaceTourBounds\(rect, window\.innerWidth, window\.innerHeight\)/);
    assert.match(tourSource, /chooseLiveWorkspaceTourTargetSet\(primaryTargets/);
  });

  it("closes, completes, and reopens from the first step for replay", () => {
    let state = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 4 });
    state = liveWorkspaceTourReducer(state, { type: "close" });
    assert.equal(state.isOpen, false);
    state = liveWorkspaceTourReducer(state, { type: "open" });
    assert.deepEqual(state, { isOpen: true, stepIndex: 0 });
    state = liveWorkspaceTourReducer(state, { type: "go-to", index: 6 });
    state = liveWorkspaceTourReducer(state, { type: "finish" });
    assert.deepEqual(state, { isOpen: false, stepIndex: 6 });
    assert.equal(shouldAutoOpenLiveWorkspaceTour("completed"), false);
    assert.equal(shouldAutoOpenLiveWorkspaceTour("dismissed"), false);
    assert.equal(shouldAutoOpenLiveWorkspaceTour(null), true);
  });

  it("honors a direct launch request from the landing-page tour CTA", () => {
    assert.equal(isLiveWorkspaceTourLaunchRequested("?tour=start"), true);
    assert.equal(isLiveWorkspaceTourLaunchRequested("?tour=other"), false);
    assert.equal(isLiveWorkspaceTourLaunchRequested(""), false);
    const tourSource = readFileSync(new URL("../src/components/LiveWorkspaceTour.tsx", import.meta.url), "utf8");
    assert.match(tourSource, /window\.history\.replaceState\(window\.history\.state, "", `\$\{window\.location\.pathname\}\$\{window\.location\.hash\}`\)/);
  });

  it("reports unavailable targets rather than substituting a different workspace element", () => {
    const missing = resolveLiveWorkspaceTourTargets(["requirement-categories"], new Set(["request-input"]));
    assert.deepEqual(missing, { available: [], missing: ["requirement-categories"] });
    const partial = resolveLiveWorkspaceTourTargets(["unclear-requirements", "missing-requirements"], new Set(["missing-requirements"]));
    assert.deepEqual(partial, { available: ["missing-requirements"], missing: ["unclear-requirements"] });
  });

  it("maps Escape and arrow keys while leaving editable controls alone", () => {
    assert.equal(getLiveWorkspaceTourKeyAction("Escape", false), "close");
    assert.equal(getLiveWorkspaceTourKeyAction("ArrowRight", false), "next");
    assert.equal(getLiveWorkspaceTourKeyAction("ArrowLeft", false), "previous");
    assert.equal(getLiveWorkspaceTourKeyAction("ArrowRight", true), null);
    assert.equal(getLiveWorkspaceTourKeyAction("Enter", false), null);
  });

  it("uses dialog semantics, step announcements, focus trapping, and stable real UI targets", () => {
    const tourSource = readFileSync(new URL("../src/components/LiveWorkspaceTour.tsx", import.meta.url), "utf8");
    assert.match(tourSource, /role="dialog"[\s\S]*aria-modal="true"/);
    assert.match(tourSource, /aria-live="polite"/);
    assert.match(tourSource, /headingRef\.current\?\.focus\(\)/);
    assert.match(tourSource, /event\.key !== "Tab"/);
    assert.match(tourSource, /scrollIntoView/);
    assert.match(tourSource, /removeNestedLiveWorkspaceTourTargets\(/);
    assert.match(tourSource, /createPortal\(/);
    assert.match(tourSource, /dispatch\(\{ type: "next" \}\)/);
    assert.match(tourSource, /dispatch\(\{ type: "previous" \}\)/);
    assert.doesNotMatch(tourSource, /if\s*\([^)]*target[^)]*\)\s*dispatch/);
    assert.match(tourSource, /resizeObserver\?\.disconnect\(\)/);
    assert.match(tourSource, /document\.addEventListener\("transitionend", updateAfterTargetTransition, true\)/);
    assert.match(tourSource, /document\.removeEventListener\("transitionend", updateAfterTargetTransition, true\)/);
    assert.match(tourSource, /document\.addEventListener\("transitioncancel", updateAfterTargetTransition, true\)/);
    assert.match(tourSource, /document\.removeEventListener\("transitioncancel", updateAfterTargetTransition, true\)/);
    assert.match(tourSource, /document\.removeEventListener\("scroll", updateLayout, true\)/);
    assert.match(tourSource, /document\.addEventListener\("scroll", updateLayout, \{ passive: true, capture: true \}\)/);
    assert.match(tourSource, /document\.removeEventListener\("scroll", updateLayout, true\)/);
    assert.match(tourSource, /window\.visualViewport\?\.addEventListener\("resize", updateLayout\)/);
    assert.match(tourSource, /mutationObserver\?\.disconnect\(\)/);
    assert.match(tourSource, /mutationObserver\?\.observe\(targetRoot/);
    assert.match(tourSource, /resizeObserver\?\.observe\(cardRef\.current\)/);
    assert.match(tourSource, /window\.removeEventListener\("resize", updateLayout\)/);
    assert.match(tourSource, /spotlightRects\.length > 0 && <svg/);
    assert.match(tourSource, /viewBox=\{`0 0 \$\{viewportWidth\} \$\{viewportHeight\}`\}/);

    const workspaceSource = readFileSync(new URL("../src/components/LiveWorkspace.tsx", import.meta.url), "utf8");
    const apiCallsBefore = workspaceSource.match(/analyzeClientRequest\(|generateClarificationQuestions\(|generateEditableProjectBrief\(/g)?.length;
    assert.equal(apiCallsBefore, 3, "tour wiring should not add or trigger API calls");
    assert.match(workspaceSource, /<LiveWorkspaceTour[\s\S]*analysisAvailable=\{Boolean\(analysis && !analysisIsStale\)\}[\s\S]*questionsAvailable=\{Boolean\(questionsData\)\}/);

    const targetSource = [
      "../src/components/RequestInputCard.tsx",
      "../src/components/AnalysisWorkspace.tsx",
      "../src/components/ClarificationQuestionsSection.tsx",
      "../src/components/ProjectBriefSection.tsx",
      "../src/components/LiveWorkspace.tsx",
      "../src/components/MultiSourceResults.tsx",
      "../src/components/ProjectReadinessSection.tsx",
    ].map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
    for (const target of ["request-input", "analyze-action", "requirement-categories", "confirmed-requirements", "evidence-quote", "multi-source-analysis", "cross-source-relationships", "clarification-questions", "requirement-resolution", "project-readiness", "project-brief-entry", "project-brief", "brief-export-controls"]) {
      assert.ok(targetSource.includes(`data-tour=\"${target}\"`) || targetSource.includes(`\"${target}\"`), `missing stable target ${target}`);
    }
    assert.match(tourSource, /isLiveWorkspaceTourLaunchRequested\(window\.location\.search\)/);
    assert.match(tourSource, /dispatch\(\{ type: "open" \}\)/);
    assert.doesNotMatch(tourSource, /lib\/api|fetch\s*\(/);
  });

  it("keeps the tour's state independent of workspace data", () => {
    const workspaceData = { request: "client request", analysis: { confirmed: ["item"] }, brief: { projectTitle: "Plan" } };
    const before = structuredClone(workspaceData);
    let tourState = liveWorkspaceTourReducer(createInitialLiveWorkspaceTourState(), { type: "open" });
    tourState = liveWorkspaceTourReducer(tourState, { type: "next" });
    tourState = liveWorkspaceTourReducer(tourState, { type: "close" });
    assert.deepEqual(workspaceData, before);
    assert.deepEqual(tourState, { isOpen: false, stepIndex: 1 });
  });
});
