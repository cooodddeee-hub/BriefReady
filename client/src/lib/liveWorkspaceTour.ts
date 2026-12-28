export const LIVE_WORKSPACE_TOUR_STORAGE_KEY = "briefready_live_workspace_tour_v1";

export interface LiveWorkspaceTourStep {
  title: string;
  description: string;
  targets: readonly string[];
  fallbackTargets?: readonly string[];
  fallbackDescription?: string;
  unavailable: string;
}

export const LIVE_WORKSPACE_TOUR_STEPS: readonly LiveWorkspaceTourStep[] = [
  {
    title: "Smart Requirement Analysis",
    description: "Paste a client request and choose Analyze Request to receive structured findings. Review confirmed, unclear, and missing proposals separately; editing the request marks its previous analysis as stale. This tour does not submit a request.",
    targets: ["requirement-categories"],
    fallbackTargets: ["request-input"],
    fallbackDescription: "No analysis results are available yet. The request field is highlighted; submit a request and choose Analyze Request to see the classifications. This tour will not submit it for you.",
    unavailable: "The request or analysis categories are not available on this screen. You can still continue through the tour.",
  },
  {
    title: "Evidence verification",
    description: "Confirmed findings show the source wording used to support them. A quote match helps ground a finding, but assumptions must not be treated as confirmed facts; unverified findings remain flagged for review.",
    targets: ["evidence-quote"],
    fallbackTargets: ["confirmed-requirements"],
    fallbackDescription: "Evidence quotes appear after a request has been analyzed. The confirmed-requirements area is highlighted as the place to review them; this tour does not create findings.",
    unavailable: "A verified requirement quote appears here after an analysis returns a confirmed finding. No evidence is fabricated for this tour.",
  },
  {
    title: "Multi-Source Analysis",
    description: "Add two to four labeled text sources, such as a client email and meeting notes. Findings and candidate clauses stay attributed to their submitted source, with per-source extraction and coverage status. The tour will not submit sources.",
    targets: ["multi-source-analysis"],
    unavailable: "The multi-source analysis panel is not available on this screen. You can still continue through the tour.",
  },
  {
    title: "Conflict and Relationship Detection",
    description: "Review possible consistency, conflict, and needs-review suggestions across different sources. Compare the original statements yourself: BriefReady does not merge findings, select a winning source, or resolve conflicts automatically.",
    targets: ["cross-source-relationships"],
    fallbackTargets: ["multi-source-analysis"],
    fallbackDescription: "Relationship suggestions appear after multi-source analysis. The multi-source entry panel is highlighted; add and analyze two to four sources to see suggestions. This tour will not submit sources.",
    unavailable: "Relationship suggestions appear after a multi-source analysis. This tour will not create findings or relationships.",
  },
  {
    title: "Clarification Workflow",
    description: "Generate focused questions, answer or edit each one, and review its resolution separately. User-provided answers do not become original-source evidence; unanswered and unresolved questions stay visible.",
    targets: ["clarification-questions", "requirement-resolution"],
    unavailable: "Clarification questions and answer controls appear after analysis and question generation. The tour will not create questions or change project data.",
  },
  {
    title: "Project Readiness",
    description: "Choose a project type and compare its decision map with available findings. The deterministic score measures human-reviewed specification coverage, not project success; candidate matches still need human assessment.",
    targets: ["project-readiness"],
    unavailable: "The Project Readiness review is not available on this screen. You can still continue through the tour.",
  },
  {
    title: "Final Project Brief and Exports",
    description: "Generate and edit a structured brief with project details, scope, milestones, and open decisions. Copy it or export PDF and DOCX from the workspace. Changes made while regeneration is pending are protected. Finish the tour to use your own project request.",
    targets: ["project-brief", "brief-export-controls"],
    fallbackTargets: ["project-brief-entry"],
    fallbackDescription: "The editable brief and PDF/DOCX controls appear after analysis and brief generation. The brief section is highlighted as the entry point; this tour will not generate a brief or export a file.",
    unavailable: "The generated brief and export controls appear after analysis and brief generation. The tour will not create a brief or trigger an export.",
  },
] as const;

export interface LiveWorkspaceTourState {
  isOpen: boolean;
  stepIndex: number;
}

export type LiveWorkspaceTourAction =
  | { type: "open" }
  | { type: "close" }
  | { type: "next" }
  | { type: "previous" }
  | { type: "go-to"; index: number }
  | { type: "finish" };

export function createInitialLiveWorkspaceTourState(): LiveWorkspaceTourState {
  return { isOpen: false, stepIndex: 0 };
}

export function liveWorkspaceTourReducer(
  state: LiveWorkspaceTourState,
  action: LiveWorkspaceTourAction,
): LiveWorkspaceTourState {
  const lastStep = LIVE_WORKSPACE_TOUR_STEPS.length - 1;
  switch (action.type) {
    case "open":
      return { isOpen: true, stepIndex: 0 };
    case "close":
    case "finish":
      return { ...state, isOpen: false };
    case "next":
      return { ...state, stepIndex: Math.min(state.stepIndex + 1, lastStep) };
    case "previous":
      return { ...state, stepIndex: Math.max(state.stepIndex - 1, 0) };
    case "go-to":
      return {
        ...state,
        stepIndex: Math.max(0, Math.min(Math.trunc(action.index), lastStep)),
      };
  }
}

export function shouldAutoOpenLiveWorkspaceTour(storedStatus: string | null): boolean {
  return storedStatus !== "completed" && storedStatus !== "dismissed";
}

export function isLiveWorkspaceTourLaunchRequested(search: string): boolean {
  return new URLSearchParams(search).get("tour") === "start";
}

export function resolveLiveWorkspaceTourTargets(
  targetIds: readonly string[],
  availableTargetIds: ReadonlySet<string>,
): { available: string[]; missing: string[] } {
  const available = targetIds.filter((targetId) => availableTargetIds.has(targetId));
  const missing = targetIds.filter((targetId) => !availableTargetIds.has(targetId));
  return { available, missing };
}

export function chooseLiveWorkspaceTourTargetSet<T>(
  primaryTargets: readonly T[],
  fallbackTargets: readonly T[],
): { targets: readonly T[]; usingFallback: boolean } {
  return primaryTargets.length > 0
    ? { targets: primaryTargets, usingFallback: false }
    : { targets: fallbackTargets, usingFallback: fallbackTargets.length > 0 };
}

/**
 * Keep the outermost requested target when tour targets contain one another.
 * Nested spotlight cutouts overlap in the even-odd SVG mask and can make the
 * inner region appear dimmed again, so one enclosing target is the clear view.
 */
export function removeNestedLiveWorkspaceTourTargets<T>(
  targets: readonly T[],
  contains: (parent: T, child: T) => boolean,
): T[] {
  return targets.filter((target, targetIndex) => !targets.some((candidate, candidateIndex) =>
    candidateIndex !== targetIndex && contains(candidate, target),
  ));
}

export function isLiveWorkspaceTourTargetMeasurable(
  bounds: Pick<LiveWorkspaceTourBounds, "width" | "height">,
  display = "block",
  visibility = "visible",
): boolean {
  return bounds.width > 0 && bounds.height > 0 && display !== "none" && visibility !== "hidden";
}

export function isLiveWorkspaceTourTargetPainted(opacity: number): boolean {
  return Number.isFinite(opacity) && opacity > 0.02;
}

export interface LiveWorkspaceTourBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function clipLiveWorkspaceTourBounds(
  bounds: LiveWorkspaceTourBounds,
  viewportWidth: number,
  viewportHeight: number,
  padding = 8,
): LiveWorkspaceTourBounds | null {
  if (bounds.width <= 0 || bounds.height <= 0 || viewportWidth <= padding * 2 || viewportHeight <= padding * 2) return null;
  const left = Math.max(padding, bounds.left - padding);
  const top = Math.max(padding, bounds.top - padding);
  const right = Math.min(viewportWidth - padding, bounds.left + bounds.width + padding);
  const bottom = Math.min(viewportHeight - padding, bounds.top + bounds.height + padding);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

export function calculateLiveWorkspaceTourCardPosition(
  viewportWidth: number,
  viewportHeight: number,
  cardWidth: number,
  cardHeight: number,
  target?: LiveWorkspaceTourBounds,
): { top: number; left: number } {
  let left = (viewportWidth - cardWidth) / 2;
  let top = (viewportHeight - cardHeight) / 2;
  if (target) {
    left = Math.max(16, Math.min(viewportWidth - cardWidth - 16, target.left + target.width / 2 - cardWidth / 2));
    const targetBottom = target.top + target.height;
    const belowSpace = viewportHeight - targetBottom - 20;
    const aboveSpace = target.top - 20;
    if (belowSpace >= cardHeight + 12 || belowSpace >= aboveSpace) {
      top = Math.min(viewportHeight - cardHeight - 16, targetBottom + 16);
    } else {
      top = Math.max(16, target.top - cardHeight - 16);
    }
  }
  return { top: Math.max(16, top), left };
}

export type LiveWorkspaceTourKeyAction = "close" | "next" | "previous" | null;

export function getLiveWorkspaceTourKeyAction(
  key: string,
  targetIsEditable: boolean,
): LiveWorkspaceTourKeyAction {
  if (key === "Escape") return "close";
  if (targetIsEditable) return null;
  if (key === "ArrowRight") return "next";
  if (key === "ArrowLeft") return "previous";
  return null;
}
