import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RoutePage } from "../src/App.js";
import { PRODUCT_LAYERS } from "../src/components/LandingPage.js";
import {
  navigateTo,
  routeFromPathname,
  subscribeToPathChanges,
  type HistoryNavigationHost,
} from "../src/lib/router.js";

function makeMemoryBrowser(initialPath = "/") {
  const paths = [initialPath];
  let historyIndex = 0;
  let currentPath = initialPath;
  const listeners = new Set<() => void>();
  const browser = {
    location: {
      get pathname() {
        return currentPath;
      },
    },
    history: {
      pushState(_data: unknown, _title: string, url?: string | URL | null) {
        if (url !== undefined && url !== null) currentPath = new URL(String(url), "https://briefready.test").pathname;
        paths.splice(historyIndex + 1);
        paths.push(currentPath);
        historyIndex = paths.length - 1;
      },
    },
    addEventListener(_type: "popstate", listener: () => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: "popstate", listener: () => void) {
      listeners.delete(listener);
    },
    dispatchEvent(_event: Event) {
      for (const listener of listeners) listener();
      return true;
    },
    back() {
      if (historyIndex > 0) {
        currentPath = paths[--historyIndex]!;
        for (const listener of listeners) listener();
      }
    },
    forward() {
      if (historyIndex < paths.length - 1) {
        currentPath = paths[++historyIndex]!;
        for (const listener of listeners) listener();
      }
    },
  };
  return browser as typeof browser & HistoryNavigationHost;
}

describe("top-level routing", () => {
  it("maps direct paths and trailing slashes to the intended route", () => {
    assert.equal(routeFromPathname("/"), "/");
    assert.equal(routeFromPathname("/demo"), "/demo");
    assert.equal(routeFromPathname("/workspace"), "/workspace");
    assert.equal(routeFromPathname("/demo/"), "/demo");
    assert.equal(routeFromPathname("/unknown"), "not-found");
  });

  it("renders the correct page and navigation links for each direct path", () => {
    const landing = renderToStaticMarkup(createElement(RoutePage, { pathname: "/" }));
    const demo = renderToStaticMarkup(createElement(RoutePage, { pathname: "/demo" }));
    const workspace = renderToStaticMarkup(createElement(RoutePage, { pathname: "/workspace" }));

    assert.match(landing, /BriefReady/);
    assert.match(landing, /Turn unclear requests into/);
    assert.match(demo, /Guided Walkthrough/);
    assert.match(demo, /Simulated Data/);
    const demoNavigation = demo.match(/<nav class="gd-route-nav" aria-label="Primary navigation">[\s\S]*?<\/nav>/)?.[0];
    assert.ok(demoNavigation, "the demo has one dedicated top-level navigation");
    assert.match(demo, /href="\/demo"[^>]*aria-current="page"/);
    assert.equal((demo.match(/aria-label="Primary navigation"/g) ?? []).length, 1);
    for (const [href, label] of [["/", "Home"], ["/demo", "Guided Demo"], ["/workspace", "Live Workspace"]]) {
      assert.match(demoNavigation!, new RegExp(`<a href="${href.replaceAll("/", "\\/")}"[^>]*>${label}<\\/a>`));
    }
    assert.match(workspace, /Turn a vague request into/);
    assert.match(landing, /href="\/"[^>]*aria-current="page"/);
    assert.match(landing, /href="\/demo"/);
    assert.match(landing, /href="\/workspace"/);
    for (const html of [demo, workspace]) {
      assert.match(html, /href="\/"/);
      assert.match(html, /href="\/demo"/);
      assert.match(html, /href="\/workspace"/);
    }
  });

  it("updates route state on push navigation and browser back/forward", () => {
    const browser = makeMemoryBrowser();
    let route = routeFromPathname(browser.location.pathname);
    const unsubscribe = subscribeToPathChanges(() => {
      route = routeFromPathname(browser.location.pathname);
    }, browser);

    navigateTo("/demo", browser);
    assert.equal(browser.location.pathname, "/demo");
    assert.equal(route, "/demo");
    navigateTo("/workspace", browser);
    assert.equal(route, "/workspace");
    browser.back();
    assert.equal(browser.location.pathname, "/demo");
    assert.equal(route, "/demo");
    browser.back();
    assert.equal(route, "/");
    browser.forward();
    assert.equal(route, "/demo");
    unsubscribe();
    browser.forward();
    assert.equal(route, "/demo", "unsubscribed listeners do not receive later path changes");
  });

  it("renders an unknown-route view with a link home", () => {
    const html = renderToStaticMarkup(createElement(RoutePage, { pathname: "/missing" }));
    assert.match(html, /Page not found/);
    assert.match(html, /href="\/"[^>]*>Return home/);
    assert.doesNotMatch(html, /Guided Walkthrough/);
  });

  it("exposes all six explorable layers as named, keyboard-focusable selection buttons", () => {
    const html = renderToStaticMarkup(createElement(RoutePage, { pathname: "/" }));
    const buttons = [...html.matchAll(/<button ([^>]*)>([\s\S]*?)<\/button>/g)];
    assert.equal(PRODUCT_LAYERS.length, 6);
    assert.equal(buttons.length, 6);
    assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1);
    for (const [index, button] of buttons.entries()) {
      const attributes = button[1]!;
      assert.match(attributes, /type="button"/);
      assert.match(attributes, /aria-label="Layer \d:/);
      assert.doesNotMatch(attributes, /aria-describedby=/);
      assert.match(attributes, /aria-pressed=/);
      assert.match(button[2]!, new RegExp(PRODUCT_LAYERS[index]!.title.replaceAll("&", "&amp;")));
      assert.match(attributes, new RegExp(`aria-label="Layer ${index + 1}: ${PRODUCT_LAYERS[index]!.title.replaceAll("&", "&amp;")}. ${PRODUCT_LAYERS[index]!.descriptor}"`));
    }
    assert.match(html, /id="br-selected-layer-description"/);
  });

  it("renders the live workspace only on /workspace", () => {
    let liveMounts = 0;
    let simulatedApiCalls = 0;
    function LiveWorkspaceProbe() {
      liveMounts += 1;
      simulatedApiCalls += 1;
      return createElement("div", null, "Live workspace probe");
    }

    renderToStaticMarkup(createElement(RoutePage, { pathname: "/", LiveWorkspaceComponent: LiveWorkspaceProbe }));
    const demo = renderToStaticMarkup(createElement(RoutePage, { pathname: "/demo", LiveWorkspaceComponent: LiveWorkspaceProbe }));
    assert.equal(liveMounts, 0);
    assert.equal(simulatedApiCalls, 0);
    assert.match(demo, /Guided Walkthrough/);

    const workspace = renderToStaticMarkup(createElement(RoutePage, { pathname: "/workspace", LiveWorkspaceComponent: LiveWorkspaceProbe }));
    assert.equal(liveMounts, 1);
    assert.equal(simulatedApiCalls, 1);
    assert.match(workspace, /Live workspace probe/);
  });
});
