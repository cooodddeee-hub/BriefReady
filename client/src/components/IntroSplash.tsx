import { useCallback, useEffect, useState } from "react";
import { FileTextIcon } from "./Icons";

export const INTRO_STORAGE_KEY = "briefready_intro_seen_v1";
const INTRO_VISIBLE_MS = 1850;
const INTRO_REDUCED_VISIBLE_MS = 650;
const INTRO_FADE_MS = 320;

export function readIntroSeen(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
  } catch {
    // Graceful no-op when sessionStorage is disabled or restricted.
  }
}

export function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

interface IntroSplashProps {
  /** Optional override used in tests or previews to force visible splash state. */
  forceVisible?: boolean;
}

export function IntroSplash({ forceVisible = false }: IntroSplashProps) {
  const [visible, setVisible] = useState<boolean>(() =>
    forceVisible ? true : !readIntroSeen(),
  );
  const [exiting, setExiting] = useState(false);

  const dismissIntro = useCallback(() => {
    markIntroSeen();
    setExiting(true);
  }, []);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const reduced = prefersReducedMotion();
    const holdDuration = reduced ? INTRO_REDUCED_VISIBLE_MS : INTRO_VISIBLE_MS;
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;

    const holdTimer = setTimeout(() => {
      markIntroSeen();
      setExiting(true);
      fadeTimer = setTimeout(
        () => {
          setVisible(false);
        },
        reduced ? 80 : INTRO_FADE_MS,
      );
    }, holdDuration);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismissIntro();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(holdTimer);
      if (fadeTimer) {
        clearTimeout(fadeTimer);
      }
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dismissIntro, visible]);

  useEffect(() => {
    if (!exiting || !visible) {
      return;
    }
    const reduced = prefersReducedMotion();
    const unmountTimer = setTimeout(
      () => {
        setVisible(false);
      },
      reduced ? 80 : INTRO_FADE_MS,
    );
    return () => {
      clearTimeout(unmountTimer);
    };
  }, [exiting, visible]);

  if (!visible) {
    return null;
  }

  return (
    <div
      data-testid="intro-splash"
      role="dialog"
      aria-modal="true"
      aria-label="BriefReady welcome screen"
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#F3EFE6] px-6 py-10 transition-opacity duration-300 ${
        exiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Quiet paper backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full bg-[#E8E2D6]" />
        <div className="absolute -bottom-32 -left-28 h-96 w-96 rounded-full bg-[#EAE5DA]" />
      </div>

      {/* Main center stage */}
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center text-center">
        {/* Hackathon welcome & team badges */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D66A3A]/40 bg-[#FFFCF5]/85 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#22251F] shadow-lg shadow-[#D66A3A]/10 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#B8C5A2]" />
            Welcome to CodeAstra India 2026
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CFC1] bg-[#F3EFE6]/85 px-3 py-1 text-xs font-medium text-[#53594F] backdrop-blur-md">
            Built by <span className="font-semibold text-[#22251F]">Team S8UL</span>
          </span>
        </div>

        {/* Layered document mark */}
        <div
          aria-hidden="true"
          className="br-splash-paper relative mt-8 flex h-28 w-28 items-center justify-center"
        >
          <span className="br-splash-sheet br-splash-sheet-back" />
          <span className="br-splash-sheet br-splash-sheet-front flex items-center justify-center text-[#A54827]"><FileTextIcon className="h-9 w-9" /></span>
        </div>

        {/* BriefReady Wordmark & Tagline */}
        <div className="mt-6 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#53664A]">
            Project Brief Studio
          </div>
          <h2 className="br-editorial-heading text-4xl text-[#22251F] sm:text-5xl">
            BriefReady
          </h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-[#53594F] sm:text-base">
            Turn Unclear Requests Into Clear Project Plans.
          </p>
        </div>

        <div className="mt-8">
            <button
              type="button"
              onClick={dismissIntro}
              className="min-h-11 cursor-pointer rounded-lg border border-[#D5CFC1] bg-[#FFFCF5] px-4 py-2 text-sm font-medium text-[#4C5148] transition hover:border-[#A54827]/45 hover:text-[#22251F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
            >
              Skip intro
            </button>
        </div>
      </div>
    </div>
  );
}
