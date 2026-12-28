import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  LIVE_WORKSPACE_TOUR_STORAGE_KEY,
  liveWorkspaceTourReducer,
  removeNestedLiveWorkspaceTourTargets,
  shouldAutoOpenLiveWorkspaceTour,
} from "../lib/liveWorkspaceTour";
import { prefersReducedMotion, readIntroSeen } from "./IntroSplash";

interface LiveWorkspaceTourProps {
  analysisAvailable: boolean;
  questionsAvailable: boolean;
}

interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function readTourStatus(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LIVE_WORKSPACE_TOUR_STORAGE_KEY);
  } catch {
    try {
      return window.sessionStorage.getItem(LIVE_WORKSPACE_TOUR_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}

function saveTourStatus(status: "completed" | "dismissed"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIVE_WORKSPACE_TOUR_STORAGE_KEY, status);
  } catch {
    try {
      window.sessionStorage.setItem(LIVE_WORKSPACE_TOUR_STORAGE_KEY, status);
    } catch {
      // The tour remains usable when browser storage is unavailable.
    }
  }
}

function getTargetElements(targetIds: readonly string[]): HTMLElement[] {
  if (typeof document === "undefined") return [];
  const found: HTMLElement[] = [];
  for (const targetId of targetIds) {
    const selectorValue = targetId.replaceAll('"', '\\"');
    for (const element of document.querySelectorAll<HTMLElement>(`[data-tour="${selectorValue}"]`)) {
      if (found.includes(element) || element.getClientRects().length === 0) continue;
      const bounds = element.getBoundingClientRect();
      let ancestor: HTMLElement | null = element;
      let hasVisibleLayout = true;
      while (ancestor) {
        const style = window.getComputedStyle(ancestor);
        if (style.display === "none" || style.visibility === "hidden") {
          hasVisibleLayout = false;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (hasVisibleLayout && isLiveWorkspaceTourTargetMeasurable(bounds)) found.push(element);
    }
  }
  return found;
}

function toSpotlightRect(element: HTMLElement): SpotlightRect {
  let opacity = 1;
  let ancestor: HTMLElement | null = element;
  while (ancestor) {
    opacity *= Number.parseFloat(window.getComputedStyle(ancestor).opacity);
    ancestor = ancestor.parentElement;
  }
  if (!isLiveWorkspaceTourTargetPainted(opacity)) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const rect = element.getBoundingClientRect();
  const clipped = clipLiveWorkspaceTourBounds(rect, window.innerWidth, window.innerHeight);
  return clipped
    ? { x: clipped.left, y: clipped.top, width: clipped.width, height: clipped.height }
    : { x: 0, y: 0, width: 0, height: 0 };
}

function roundedRectPath(rect: SpotlightRect, radius = 12): string {
  const r = Math.min(radius, rect.width / 2, rect.height / 2);
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return `M ${rect.x + r} ${rect.y} H ${right - r} Q ${right} ${rect.y} ${right} ${rect.y + r} V ${bottom - r} Q ${right} ${bottom} ${right - r} ${bottom} H ${rect.x + r} Q ${rect.x} ${bottom} ${rect.x} ${bottom - r} V ${rect.y + r} Q ${rect.x} ${rect.y} ${rect.x + r} ${rect.y} Z`;
}

export function LiveWorkspaceTour({
  analysisAvailable,
  questionsAvailable,
}: LiveWorkspaceTourProps) {
  const [state, dispatch] = useReducer(
    liveWorkspaceTourReducer,
    undefined,
    createInitialLiveWorkspaceTourState,
  );
  const [hasBeenSeen, setHasBeenSeen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const [spotlightRects, setSpotlightRects] = useState<SpotlightRect[]>([]);
  const [targetScanComplete, setTargetScanComplete] = useState(false);
  const [targetFound, setTargetFound] = useState(false);
  const [usingFallbackTarget, setUsingFallbackTarget] = useState(false);
  const [cardPosition, setCardPosition] = useState({ top: 20, left: 20 });
  const step = LIVE_WORKSPACE_TOUR_STEPS[state.stepIndex]!;
  const hasSpotlight = spotlightRects.length > 0;
  const lastStep = state.stepIndex === LIVE_WORKSPACE_TOUR_STEPS.length - 1;

  useEffect(() => {
    const tourWasRequested = isLiveWorkspaceTourLaunchRequested(window.location.search);
    if (tourWasRequested) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.hash}`);
      setHasBeenSeen(true);
      dispatch({ type: "open" });
      return;
    }

    const status = readTourStatus();
    if (!shouldAutoOpenLiveWorkspaceTour(status)) {
      setHasBeenSeen(true);
      return;
    }
    const waitForIntro = readIntroSeen()
      ? 0
      : prefersReducedMotion()
        ? 850
        : 2350;
    const timer = window.setTimeout(() => dispatch({ type: "open" }), waitForIntro);
    return () => window.clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    if (!state.isOpen) {
      setSpotlightRects([]);
      setTargetScanComplete(false);
      setTargetFound(false);
      setUsingFallbackTarget(false);
      return;
    }

    setSpotlightRects([]);
    setTargetScanComplete(false);
    setTargetFound(false);
    setUsingFallbackTarget(false);
    let frame = 0;
    let targets: HTMLElement[] = [];
    let priorTarget: HTMLElement | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    const targetRoot = document.querySelector<HTMLElement>(".br-workspace-scroll-root") ?? document.body;

    const scanTargets = () => {
      const primaryTargets = getTargetElements(step.targets);
      const targetSet = chooseLiveWorkspaceTourTargetSet(primaryTargets, getTargetElements(step.fallbackTargets ?? []));
      targets = removeNestedLiveWorkspaceTourTargets(targetSet.targets, (parent, child) => parent.contains(child));
      setTargetFound(targets.length > 0);
      setUsingFallbackTarget(targetSet.usingFallback);
      if (targets[0] !== priorTarget) {
        if (priorTarget) resizeObserver?.unobserve(priorTarget);
        priorTarget = targets[0] ?? null;
        if (priorTarget) resizeObserver?.observe(priorTarget);
      }
      return targets;
    };

    const updateLayout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        scanTargets();
        const rects = targets.map(toSpotlightRect).filter((rect) => rect.width > 0 && rect.height > 0);
        setSpotlightRects((previous) => {
          if (previous.length === rects.length && previous.every((rect, index) => {
            const next = rects[index]!;
            return rect.x === next.x && rect.y === next.y && rect.width === next.width && rect.height === next.height;
          })) return previous;
          return rects;
        });
        setTargetScanComplete(true);

        const card = cardRef.current;
        if (!card) return;
        const cardHeight = card.getBoundingClientRect().height;
        const cardWidth = Math.min(448, window.innerWidth - 32);
        const target = targets[0]?.getBoundingClientRect();
        setCardPosition(calculateLiveWorkspaceTourCardPosition(
          window.innerWidth,
          window.innerHeight,
          cardWidth,
          cardHeight,
          target,
        ));
      });
    };
    const updateAfterTargetTransition = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const transitionedElement = event.target;
      if (targets.some((target) =>
        target === transitionedElement ||
        target.contains(transitionedElement) ||
        transitionedElement.contains(target),
      )) updateLayout();
    };

    scanTargets();
    if (targets[0]) {
      targets[0].scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "center",
        inline: "nearest",
      });
    }
    resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateLayout);
    for (const target of targets) {
      resizeObserver?.observe(target);
    }
    if (cardRef.current) resizeObserver?.observe(cardRef.current);
    updateLayout();
    document.addEventListener("scroll", updateLayout, { passive: true, capture: true });
    window.addEventListener("resize", updateLayout);
    window.visualViewport?.addEventListener("scroll", updateLayout);
    window.visualViewport?.addEventListener("resize", updateLayout);
    document.addEventListener("transitionend", updateAfterTargetTransition, true);
    document.addEventListener("transitioncancel", updateAfterTargetTransition, true);
    mutationObserver = typeof MutationObserver === "undefined" ? null : new MutationObserver((records) => {
      if (records.some((record) => {
        const node = record.target;
        const element = node instanceof Element ? node : node.parentElement;
        return Boolean(element && targetRoot.contains(element));
      })) updateLayout();
    });
    mutationObserver?.observe(targetRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "data-tour"],
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", updateLayout, true);
      window.removeEventListener("resize", updateLayout);
      window.visualViewport?.removeEventListener("scroll", updateLayout);
      window.visualViewport?.removeEventListener("resize", updateLayout);
      document.removeEventListener("transitionend", updateAfterTargetTransition, true);
      document.removeEventListener("transitioncancel", updateAfterTargetTransition, true);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [state.isOpen, state.stepIndex, step.targets, step.fallbackTargets]);

  useEffect(() => {
    if (state.isOpen) {
      wasOpenRef.current = true;
      headingRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [state.isOpen]);

  function closeTour(finished: boolean) {
    saveTourStatus(finished ? "completed" : "dismissed");
    setHasBeenSeen(true);
    dispatch({ type: finished ? "finish" : "close" });
  }

  function openTour() {
    dispatch({ type: "open" });
  }

  useEffect(() => {
    if (!state.isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      const active = document.activeElement;
      const editable = active instanceof HTMLElement && (
        active.isContentEditable ||
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement
      );
      const keyAction = getLiveWorkspaceTourKeyAction(event.key, editable);
      if (keyAction === "close") {
        event.preventDefault();
        closeTour(false);
        return;
      }
      if (keyAction === "next") {
        event.preventDefault();
        if (!lastStep) dispatch({ type: "next" });
        return;
      }
      if (keyAction === "previous") {
        event.preventDefault();
        dispatch({ type: "previous" });
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ));
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (document.activeElement === headingRef.current) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state.isOpen, state.stepIndex, lastStep]);

  const viewportWidth = typeof window === "undefined" ? 0 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 0 : window.innerHeight;
  const outerPath = `M 0 0 H ${viewportWidth} V ${viewportHeight} H 0 Z`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openTour}
        className="br-tour-trigger inline-flex min-h-11 items-center justify-center rounded-xl border border-[#849BB0] bg-[#F5F8FA] px-4 py-3 text-sm font-semibold text-[#334E64] transition hover:border-[#607D95] hover:bg-[#EAF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#365C78]"
      >
        {hasBeenSeen ? "Replay Tour" : "Take a Tour"}
      </button>

      {state.isOpen && typeof document !== "undefined" && createPortal((
        <div className={`br-tour-layer${spotlightRects.length === 0 ? " is-explanation-only" : ""}`}>
          {spotlightRects.length > 0 && <svg
            className="br-tour-mask"
            viewBox={`0 0 ${viewportWidth} ${viewportHeight}`}
            preserveAspectRatio="none"
            style={{ width: viewportWidth, height: viewportHeight }}
            aria-hidden="true"
          >
            <path
              d={`${outerPath} ${spotlightRects.map((rect) => roundedRectPath(rect)).join(" ")}`}
              fill="#111713"
              fillOpacity="0.72"
              fillRule="evenodd"
            />
          </svg>}
          {spotlightRects.map((rect, index) => (
            <span
              key={`${rect.x}-${rect.y}-${index}`}
              aria-hidden="true"
              className="br-tour-spotlight"
              style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
            />
          ))}

          <section
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="br-tour-heading"
            aria-describedby="br-tour-description"
            className="br-tour-card"
            style={{ top: cardPosition.top, left: cardPosition.left }}
          >
            <div ref={dialogRef} className="br-tour-card-inner">
              <header className="br-tour-card-header">
                <div className="br-tour-step-chip">STEP {String(state.stepIndex + 1).padStart(2, "0")}</div>
                <button
                  type="button"
                  className="br-tour-close"
                  onClick={() => closeTour(false)}
                  aria-label="Close workspace tour"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </header>
              <p className="br-tour-sr-status" role="status" aria-live="polite" aria-atomic="true">
                Step {state.stepIndex + 1} of {LIVE_WORKSPACE_TOUR_STEPS.length}: {step.title}
              </p>
              <h2 id="br-tour-heading" ref={headingRef} tabIndex={-1} className="br-tour-heading">{step.title}</h2>
              <p id="br-tour-description" className="br-tour-description">{step.description}</p>
              {state.stepIndex === 4 && !questionsAvailable && (
                <p className="br-tour-context">{analysisAvailable
                  ? "Generate questions after analysis to see client-ready follow-ups in the highlighted section. This tour will not generate them."
                  : "Submit and analyze a request, then generate questions to see client-ready follow-ups in the highlighted section. This tour will not submit or analyze anything."}</p>
              )}
              {usingFallbackTarget && targetScanComplete && step.fallbackDescription && !(state.stepIndex === 4 && !questionsAvailable) && (
                <p className="br-tour-context">{step.fallbackDescription}</p>
              )}
              {!hasSpotlight && targetScanComplete && !usingFallbackTarget && !(state.stepIndex === 4 && !questionsAvailable) && (
                <p className="br-tour-context">{targetFound
                  ? "The section is not currently visible in the viewport, so no dark mask is shown. Use the tour controls to continue."
                  : step.unavailable}</p>
              )}

              <div className="br-tour-progress" aria-label={`Step ${state.stepIndex + 1} of ${LIVE_WORKSPACE_TOUR_STEPS.length}`}>
                {LIVE_WORKSPACE_TOUR_STEPS.map((tourStep, index) => (
                  <button
                    key={tourStep.title}
                    type="button"
                    className={`br-tour-progress-dot${index === state.stepIndex ? " is-current" : index < state.stepIndex ? " is-complete" : ""}`}
                    aria-label={`Go to step ${index + 1}: ${tourStep.title}`}
                    aria-current={index === state.stepIndex ? "step" : undefined}
                    onClick={() => dispatch({ type: "go-to", index })}
                  />
                ))}
              </div>
              <footer className="br-tour-actions">
                <button
                  type="button"
                  className="br-tour-previous"
                  disabled={state.stepIndex === 0}
                  onClick={() => dispatch({ type: "previous" })}
                >Previous</button>
                {lastStep ? (
                  <button type="button" className="br-tour-next" onClick={() => closeTour(true)}>Finish</button>
                ) : (
                  <button type="button" className="br-tour-next" onClick={() => dispatch({ type: "next" })}>Next</button>
                )}
              </footer>
            </div>
          </section>
        </div>
      ), document.body)}
    </>
  );
}
