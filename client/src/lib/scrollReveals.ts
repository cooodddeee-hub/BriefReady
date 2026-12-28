/**
 * Adds reversible viewport reveal classes to stable presentation containers.
 * Content remains visible when reduced motion is requested or observation is
 * unavailable; callers should scope the matching CSS to `enhancementClass`.
 */
export function observeRepeatedScrollReveals(
  root: HTMLElement,
  targetSelector: string,
  enhancementClass: string,
): () => void {
  const view = root.ownerDocument.defaultView;
  if (
    !view ||
    view.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    typeof view.IntersectionObserver !== "function"
  ) {
    return () => {};
  }

  const targets = Array.from(root.querySelectorAll<HTMLElement>(targetSelector));
  if (targets.length === 0) return () => {};

  const observer = new view.IntersectionObserver((entries) => {
    for (const entry of entries) {
      entry.target.classList.toggle("is-inview", entry.isIntersecting);
    }
  }, {
    // A low threshold also works for long analysis/result containers whose
    // visible viewport slice can never reach a larger fraction of their area.
    threshold: 0.01,
    rootMargin: "0px 0px -8% 0px",
  });

  // Seed the currently visible items before enabling their hidden states so
  // the first observer callback cannot cause a one-frame flash.
  const initialViewportBottom = view.innerHeight * 0.92;
  for (const target of targets) {
    const bounds = target.getBoundingClientRect();
    target.classList.toggle("is-inview", bounds.bottom > 0 && bounds.top < initialViewportBottom);
  }
  root.classList.add(enhancementClass);
  targets.forEach((target) => observer.observe(target));

  return () => {
    observer.disconnect();
    root.classList.remove(enhancementClass);
    targets.forEach((target) => target.classList.remove("is-inview"));
  };
}
