import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { observeRepeatedScrollReveals } from "../src/lib/scrollReveals.js";

class FakeClassList {
  private values = new Set<string>();
  add(value: string) { this.values.add(value); }
  remove(value: string) { this.values.delete(value); }
  toggle(value: string, force?: boolean) {
    const shouldAdd = force ?? !this.values.has(value);
    if (shouldAdd) this.values.add(value);
    else this.values.delete(value);
    return shouldAdd;
  }
  contains(value: string) { return this.values.has(value); }
}

function makeRevealFixture(reducedMotion = false, observerAvailable = true) {
  const target = {
    classList: new FakeClassList(),
    getBoundingClientRect: () => ({ top: 0, bottom: 80 }),
  } as unknown as HTMLElement;
  const rootClasses = new FakeClassList();
  let observerCallback: IntersectionObserverCallback | null = null;
  let observed: Element[] = [];
  let observerOptions: IntersectionObserverInit | undefined;
  let disconnected = false;

  class FakeIntersectionObserver {
    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      observerCallback = callback;
      observerOptions = options;
    }
    observe(element: Element) { observed.push(element); }
    disconnect() { disconnected = true; }
  }

  const defaultView = {
    matchMedia: () => ({ matches: reducedMotion }),
    innerHeight: 800,
    ...(observerAvailable ? { IntersectionObserver: FakeIntersectionObserver } : {}),
  } as unknown as Window;
  const root = {
    ownerDocument: { defaultView },
    classList: rootClasses,
    querySelectorAll: () => [target],
  } as unknown as HTMLElement;

  return {
    root,
    target,
    rootClasses,
    get observed() { return observed; },
    get observerOptions() { return observerOptions; },
    get disconnected() { return disconnected; },
    reveal(isIntersecting: boolean) {
      assert.ok(observerCallback);
      observerCallback!([
        { target, isIntersecting } as unknown as IntersectionObserverEntry,
      ], {} as IntersectionObserver);
    },
  };
}

describe("repeated scroll reveals", () => {
  it("reverses visibility when targets leave and re-enter the viewport, then cleans up", () => {
    const fixture = makeRevealFixture();
    const cleanup = observeRepeatedScrollReveals(fixture.root, "[data-reveal]", "scroll-enabled");

    assert.equal(fixture.rootClasses.contains("scroll-enabled"), true);
    assert.deepEqual(fixture.observed, [fixture.target]);
    assert.equal(fixture.observerOptions?.threshold, 0.01);
    fixture.reveal(true);
    assert.equal(fixture.target.classList.contains("is-inview"), true);
    fixture.reveal(false);
    assert.equal(fixture.target.classList.contains("is-inview"), false);
    fixture.reveal(true);
    assert.equal(fixture.target.classList.contains("is-inview"), true);

    cleanup();
    assert.equal(fixture.disconnected, true);
    assert.equal(fixture.rootClasses.contains("scroll-enabled"), false);
    assert.equal(fixture.target.classList.contains("is-inview"), false);
  });

  it("leaves all targets visible when reduced motion is requested or observation is unavailable", () => {
    for (const fixture of [makeRevealFixture(true), makeRevealFixture(false, false)]) {
      observeRepeatedScrollReveals(fixture.root, "[data-reveal]", "scroll-enabled");
      assert.equal(fixture.rootClasses.contains("scroll-enabled"), false);
      assert.equal(fixture.observed.length, 0);
      assert.equal(fixture.target.classList.contains("is-inview"), false);
    }
  });
});
