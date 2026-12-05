import { useCallback, useEffect, useState } from "react";
import { SparklesIcon } from "./Icons";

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
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#0B1020] px-6 py-10 transition-opacity duration-300 ${
        exiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Layered ambient gradient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="brief-grid-bg absolute inset-0 opacity-70" />
        <div
          className="animate-brief-splash-glow absolute -top-32 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(118, 87, 246, 0.34) 0%, rgba(39, 198, 217, 0.16) 52%, transparent 74%)",
          }}
        />
        <div
          className="absolute -bottom-40 right-1/4 h-[28rem] w-[28rem] rounded-full blur-[110px]"
          style={{
            background:
              "radial-gradient(circle, rgba(39, 198, 217, 0.22) 0%, rgba(118, 87, 246, 0.12) 55%, transparent 75%)",
          }}
        />
      </div>

      {/* Main center stage */}
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center text-center">
        {/* Hackathon welcome & team badges */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#7657F6]/40 bg-[#151F38]/85 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#F5F7FF] shadow-lg shadow-[#7657F6]/10 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#27C6D9]" />
            Welcome to CodeAstra India 2026
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#111A30]/85 px-3 py-1 text-xs font-medium text-[#A6B1C9] backdrop-blur-md">
            Built by <span className="font-semibold text-[#F5F7FF]">Team S8UL</span>
          </span>
        </div>

        {/* 3D Floating AI Geometric Prism Visual */}
        <div
          aria-hidden="true"
          className="relative mt-8 flex h-28 w-28 items-center justify-center"
        >
          <div
            className="animate-brief-orbit absolute inset-1 rounded-full border border-[#27C6D9]/35"
            style={{ transformStyle: "preserve-3d" }}
          />
          <div
            className="animate-brief-prism relative flex h-20 w-20 items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-br from-[#7657F6] via-[#5146D8] to-[#27C6D9] shadow-2xl shadow-[#7657F6]/40"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="absolute inset-[1px] rounded-[15px] bg-gradient-to-br from-[#151F38]/40 via-transparent to-[#0B1020]/50" />
            <SparklesIcon className="relative h-9 w-9 text-[#F5F7FF] drop-shadow" />
          </div>
        </div>

        {/* BriefReady Wordmark & Tagline */}
        <div className="mt-6 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#27C6D9]">
            Project Brief Studio
          </div>
          <h2 className="bg-gradient-to-r from-[#F5F7FF] via-[#E1DCFF] to-[#98ECF5] bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
            BriefReady
          </h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-[#A6B1C9] sm:text-base">
            Turn Unclear Requests Into Clear Project Plans.
          </p>
        </div>

        {/* Smooth Progress Indicator */}
        <div className="mt-8 w-full max-w-xs space-y-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 p-[1px]">
            <div className="animate-brief-progress h-full w-full rounded-full bg-gradient-to-r from-[#7657F6] via-[#5E8BF4] to-[#27C6D9]" />
          </div>
          <div
            role="status"
            className="flex items-center justify-between text-[11px] font-medium text-[#A6B1C9]"
          >
            <span>Preparing workspace</span>
            <button
              type="button"
              onClick={dismissIntro}
              className="cursor-pointer rounded px-1.5 py-0.5 text-[#A6B1C9] transition hover:text-[#F5F7FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27C6D9]"
            >
              Skip intro
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
