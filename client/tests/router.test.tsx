import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
    assert.equal(routeFromPathname("/demo"), "/workspace", "the retired standalone route returns visitors to the live workspace");
    assert.equal(routeFromPathname("/workspace"), "/workspace");
    assert.equal(routeFromPathname("/demo/"), "/workspace");
    assert.equal(routeFromPathname("/tour"), "not-found");
    assert.equal(routeFromPathname("/unknown"), "not-found");
  });

  it("renders the correct page and navigation links for each direct path", () => {
    const landing = renderToStaticMarkup(createElement(RoutePage, { pathname: "/" }));
    const workspace = renderToStaticMarkup(createElement(RoutePage, { pathname: "/workspace" }));

    assert.match(landing, /BriefReady/);
    assert.match(landing, /Turn Unclear Requests Into/);
    assert.match(workspace, /Turn a vague request into/);
    assert.match(workspace, />Take a Tour</);
    assert.match(landing, /href="\/"[^>]*aria-current="page"/);
    assert.match(landing, /href="\/workspace\?tour=start"/);
    assert.match(landing, /href="\/workspace"/);
    for (const html of [workspace]) {
      assert.match(html, /href="\/"/);
      assert.match(html, /href="\/workspace"/);
    }
  });

  it("updates route state on push navigation and browser back/forward", () => {
    const browser = makeMemoryBrowser();
    let route = routeFromPathname(browser.location.pathname);
    const unsubscribe = subscribeToPathChanges(() => {
      route = routeFromPathname(browser.location.pathname);
    }, browser);

    navigateTo("/workspace?tour=start", browser);
    assert.equal(browser.location.pathname, "/workspace");
    assert.equal(route, "/workspace");
    browser.back();
    assert.equal(browser.location.pathname, "/");
    assert.equal(route, "/");
    browser.forward();
    assert.equal(route, "/workspace");
    unsubscribe();
    browser.forward();
    assert.equal(route, "/workspace", "unsubscribed listeners do not receive later path changes");
  });

  it("renders an unknown-route view with a link home", () => {
    const html = renderToStaticMarkup(createElement(RoutePage, { pathname: "/missing" }));
    assert.match(html, /Page not found/);
    assert.match(html, /href="\/"[^>]*>Return home/);
    assert.match(html, /Live Workspace/);
    assert.doesNotMatch(html, /Chapter 1 of 7/);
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

  it("renders the complete scroll-led product story without relying on fabricated metrics", () => {
    const html = renderToStaticMarkup(createElement(RoutePage, { pathname: "/" }));
    const storyTitles = [
      "REQUIREMENT INTELLIGENCE",
      "EVIDENCE VERIFICATION",
      "MULTI-SOURCE INTELLIGENCE",
      "CLARIFICATION &amp; RESOLUTION",
      "PROJECT READINESS",
      "FINAL PROJECT BRIEF",
    ];

    assert.match(html, /Turn Unclear Requests Into <em>Clear Project Plans\.<\/em>/);
    assert.match(html, /class="br-scroll-progress" aria-hidden="true"/);
    assert.match(html, /class="br-scroll-discovery" href="#product-overview" aria-label="Scroll to product overview"/);
    assert.match(html, />Scroll to explore</);
    assert.equal((html.match(/class="br-story-row/g) ?? []).length, 6);
    assert.ok((html.match(/data-reveal="(?:left|right|center)"/g) ?? []).length >= 14);
    for (const title of storyTitles) assert.match(html, new RegExp(title));
    assert.match(html, /role="img" aria-label="Illustrative requirement categories"/);
    assert.match(html, /Possible conflict · human review required/);
    assert.match(html, /A text match does not prove that an interpretation is semantically correct\./);
    assert.match(html, /not a prediction of project success/);
    assert.doesNotMatch(html, /\b(?:\d{2,}%|\d{1,3},\d{3,}|customers trust us|trusted by)\b/i);
    assert.match(html, /class="br-button-primary" href="\/workspace"[^>]*>Open Live Workspace/);
    assert.match(html, /class="br-button-secondary" href="\/workspace\?tour=start"[^>]*>Take a Tour/);
    assert.match(html, /href="\/workspace"/);

    const landingCss = readFileSync(new URL("../src/components/LandingPage.css", import.meta.url), "utf8");
    assert.match(landingCss, /\.br-scroll-discovery-mouse i[\s\S]*animation: br-scroll-wheel/);
    assert.match(landingCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.br-scroll-discovery-mouse i/);
  });

  it("references the BriefReady favicon and touch icon assets from the app document", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const favicon = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
    const touchIcon = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));

    assert.match(html, /rel="icon" type="image\/svg\+xml" href="\/favicon\.svg\?v=2" sizes="any"/);
    assert.match(html, /rel="apple-touch-icon" href="\/apple-touch-icon\.png\?v=2"/);
    assert.match(favicon, /<svg[^>]+viewBox="0 0 180 180"/);
    assert.match(favicon, /id="briefready-accent"/);
    assert.match(favicon, /#0B0D10/);
    assert.match(favicon, /#22251F/);
    for (const size of [16, 32, 48, 180]) {
      const name = size === 180 ? "apple-touch-icon.png" : `favicon-${size}.png`;
      const asset = size === 180 ? touchIcon : readFileSync(new URL(`../public/${name}`, import.meta.url));
      assert.equal(asset.toString("ascii", 1, 4), "PNG", `${name} is a PNG file`);
      assert.equal(asset.readUInt32BE(16), size, `${name} width`);
      assert.equal(asset.readUInt32BE(20), size, `${name} height`);
    }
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
    assert.equal(liveMounts, 0);
    assert.equal(simulatedApiCalls, 0);
    assert.equal((renderToStaticMarkup(createElement(RoutePage, { pathname: "/tour", LiveWorkspaceComponent: LiveWorkspaceProbe })).match(/Page not found/) ?? []).length, 1);
    renderToStaticMarkup(createElement(RoutePage, { pathname: "/demo", LiveWorkspaceComponent: LiveWorkspaceProbe }));
    assert.equal(liveMounts, 1, "the retired path resolves to the same workspace rather than a second tour page");

    const workspace = renderToStaticMarkup(createElement(RoutePage, { pathname: "/workspace", LiveWorkspaceComponent: LiveWorkspaceProbe }));
    assert.equal(liveMounts, 2);
    assert.equal(simulatedApiCalls, 2);
    assert.match(workspace, /Live workspace probe/);
  });
});
