import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { navigateTo, type NavigationPath } from "../lib/router";
import { observeRepeatedScrollReveals } from "../lib/scrollReveals";

interface ProductLayer {
  title: string;
  descriptor: string;
  marker: string;
  detail: string;
}

export const PRODUCT_LAYERS: ProductLayer[] = [
  {
    title: "Original Request",
    descriptor: "Client messages and project documents",
    marker: "SOURCE MATERIAL",
    detail: "Start with the client’s original words and keep each submitted source distinct.",
  },
  {
    title: "Extracted Requirements",
    descriptor: "Individual needs, constraints, and preferences",
    marker: "ATOMIC FINDINGS",
    detail: "Break the request into individual statements that can be reviewed one by one.",
  },
  {
    title: "Evidence Verification",
    descriptor: "Source attribution and supporting text",
    marker: "TRACEABLE EVIDENCE",
    detail: "Keep findings connected to their supporting source text and flag uncertain evidence for review.",
  },
  {
    title: "Conflicts & Questions",
    descriptor: "Ambiguity, missing information, and source conflicts",
    marker: "OPEN QUESTIONS",
    detail: "Surface gaps and possible conflicts so people can decide what needs clarification.",
  },
  {
    title: "Requirement Resolution",
    descriptor: "Reviewed answers and explicit decisions",
    marker: "HUMAN DECISIONS",
    detail: "Record answers separately from original client evidence and keep unresolved decisions visible.",
  },
  {
    title: "Final Project Brief",
    descriptor: "An organized, editable project plan",
    marker: "EDITABLE OUTPUT",
    detail: "Bring goals, scope, milestones, and open decisions into an editable brief with PDF and DOCX export.",
  },
];

function handleRouteLink(
  event: MouseEvent<HTMLAnchorElement>,
  path: NavigationPath,
) {
  if (
    event.defaultPrevented || event.button !== 0 || event.metaKey ||
    event.ctrlKey || event.shiftKey || event.altKey
  ) return;
  event.preventDefault();
  navigateTo(path);
}

function Brand({ currentPage = false }: { currentPage?: boolean }) {
  return (
    <a
      href={currentPage ? "/" : "#top"}
      className="br-landing-brand"
      aria-label="BriefReady home"
      aria-current={currentPage ? "page" : undefined}
      onClick={currentPage ? (event) => handleRouteLink(event, "/") : undefined}
    >
      <span className="br-brand-mark" aria-hidden="true"><span /></span>
      <span>Brief<span>Ready</span></span>
    </a>
  );
}

function LayerGraphic({ index }: { index: number }) {
  return (
    <span className={`br-layer-graphic br-layer-graphic-${index + 1}`} aria-hidden="true">
      <span /><span /><span />
    </span>
  );
}

export function ExplodedLayerVisualization() {
  const [selectedLayer, setSelectedLayer] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (
      event.pointerType === "touch" ||
      (typeof window.matchMedia === "function" && (
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !window.matchMedia("(min-width: 761px) and (hover: hover)").matches
      ))
    ) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    stageRef.current?.style.setProperty("--stack-tilt-x", `${(-y * 4).toFixed(2)}deg`);
    stageRef.current?.style.setProperty("--stack-tilt-y", `${(x * 5).toFixed(2)}deg`);
  }

  function resetPointer() {
    stageRef.current?.style.setProperty("--stack-tilt-x", "0deg");
    stageRef.current?.style.setProperty("--stack-tilt-y", "0deg");
  }

  const selected = PRODUCT_LAYERS[selectedLayer]!;

  return (
    <section id="product-overview" className="br-stack-section" aria-labelledby="stack-heading">
      <div className="br-stack-intro">
        <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> THE BRIEFREADY CLARITY STACK</p>
        <h2 id="stack-heading">Six layers. <span>One clearer brief.</span></h2>
        <p className="br-stack-lede">Follow the information as it moves from the client’s words to a project plan your team can review and refine.</p>
      </div>

      <div className="br-stack-layout">
        <div
          ref={stageRef}
          className="br-stack-stage"
          role="group"
          onPointerMove={handlePointerMove}
          onPointerLeave={resetPointer}
          aria-label="Interactive six-layer BriefReady workflow visualization"
        >
          <div className="br-stack-orbit br-stack-orbit-one" aria-hidden="true" />
          <div className="br-stack-orbit br-stack-orbit-two" aria-hidden="true" />
          <div className="br-stack-depth-label" aria-hidden="true">SELECT A LAYER <span>↗</span></div>
          <div className="br-exploded-stack">
            {PRODUCT_LAYERS.map((layer, index) => (
              <button
                className={`br-exploded-layer${selectedLayer === index ? " is-selected" : ""}`}
                style={{ "--layer-index": index } as CSSProperties}
                key={layer.title}
                type="button"
                aria-pressed={selectedLayer === index}
                aria-label={`Layer ${index + 1}: ${layer.title}. ${layer.descriptor}`}
                onClick={() => setSelectedLayer(index)}
              >
                <span className="br-layer-index">0{index + 1}</span>
                <span className="br-layer-copy">
                  <span className="br-layer-marker">{layer.marker}</span>
                  <span className="br-layer-title">{layer.title}</span>
                  <span className="br-layer-descriptor">{layer.descriptor}</span>
                </span>
                <LayerGraphic index={index} />
                <span className="br-layer-chevron" aria-hidden="true">↗</span>
              </button>
            ))}
          </div>
          <div className="br-stack-ground" aria-hidden="true" />
        </div>

        <aside className="br-layer-detail" aria-live="polite" aria-atomic="true">
          <p className="br-landing-eyebrow">LAYER 0{selectedLayer + 1} <span className="br-eyebrow-divider">/</span> {selected.marker}</p>
          <h3>{selected.title}</h3>
          <p id="br-selected-layer-description">{selected.detail}</p>
          <div className="br-detail-rule"><span /></div>
          <p className="br-detail-footnote">A reviewable workflow, with people making the decisions.</p>
        </aside>
      </div>
      <p className="br-stack-hint">Select any layer to explore it. On desktop, move your pointer over the stack to adjust its perspective.</p>
    </section>
  );
}

function useLandingScrollEnhancements() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".br-landing");
    return root
      ? observeRepeatedScrollReveals(root, "[data-reveal]", "br-scroll-enhanced")
      : undefined;
  }, []);
}

function ScrollProgress() {
  const barRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
        barRef.current?.style.setProperty("transform", `scaleX(${progress})`);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return <span ref={barRef} className="br-scroll-progress" aria-hidden="true" />;
}

function ScrollDiscoveryIndicator() {
  const indicatorRef = useRef<HTMLAnchorElement | null>(null);
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    const hideAfterScroll = () => {
      if (window.scrollY > 12 && !indicatorRef.current?.matches(":focus")) {
        setIsHidden(true);
        window.removeEventListener("scroll", hideAfterScroll);
      }
    };
    hideAfterScroll();
    window.addEventListener("scroll", hideAfterScroll, { passive: true });
    return () => window.removeEventListener("scroll", hideAfterScroll);
  }, []);

  return (
    <a
      ref={indicatorRef}
      className={`br-scroll-discovery${isHidden ? " is-hidden" : ""}`}
      href="#product-overview"
      aria-label="Scroll to product overview"
    >
      <span className="br-scroll-discovery-mouse" aria-hidden="true"><i /></span>
      <span>Scroll to explore</span>
      <span className="br-scroll-discovery-arrow" aria-hidden="true">↓</span>
    </a>
  );
}

function StoryVisual({ kind }: { kind: "fragments" | "analysis" | "evidence" | "sources" | "resolution" | "readiness" | "brief" }) {
  if (kind === "fragments") {
    return (
      <div className="br-story-visual br-fragment-visual" role="img" aria-label="Illustration of unstructured project information">
        <p className="br-visual-label">INFORMAL PROJECT INPUT</p>
        <div className="br-fragment-lines"><i /><i /><i /><i /></div>
        <div className="br-fragment-tags"><span>requirements</span><span>preferences</span><span>open decisions</span></div>
      </div>
    );
  }
  if (kind === "analysis") {
    return (
      <div className="br-story-visual br-analysis-visual" role="img" aria-label="Illustrative requirement categories">
        <p className="br-visual-label">ILLUSTRATIVE REVIEW CATEGORIES</p>
        <div className="br-category-row"><span className="br-category-mark confirmed" /> <span>Confirmed proposals</span><b>review</b></div>
        <div className="br-category-row"><span className="br-category-mark unclear" /> <span>Unclear proposals</span><b>review</b></div>
        <div className="br-category-row"><span className="br-category-mark missing" /> <span>Missing information</span><b>ask</b></div>
        <p className="br-visual-note">AI classifications remain proposals until a person reviews them.</p>
      </div>
    );
  }
  if (kind === "evidence") {
    return (
      <div className="br-story-visual br-evidence-visual" role="img" aria-label="Illustrative source and evidence relationship">
        <p className="br-visual-label">ILLUSTRATIVE SOURCE TRACE</p>
        <div className="br-evidence-source"><span>ORIGINAL SOURCE</span><i /><i /><i /></div>
        <div className="br-evidence-connector" aria-hidden="true">↓</div>
        <div className="br-evidence-quote"><span>FINDING EVIDENCE</span><p>Exact supporting text stays linked to its source.</p></div>
        <p className="br-visual-note">A text match does not prove that an interpretation is semantically correct.</p>
      </div>
    );
  }
  if (kind === "sources") {
    return (
      <div className="br-story-visual br-sources-visual" role="img" aria-label="Illustrative comparison of separate project sources">
        <p className="br-visual-label">SEPARATE SOURCES · ILLUSTRATIVE</p>
        <div className="br-source-pair">
          <div><span>SOURCE A</span><p>Requirement statement</p></div>
          <b aria-hidden="true">↔</b>
          <div><span>SOURCE B</span><p>Related statement</p></div>
        </div>
        <div className="br-conflict-note"><i /> Possible conflict · human review required</div>
        <p className="br-visual-note">No source is selected as the winner.</p>
      </div>
    );
  }
  if (kind === "resolution") {
    return (
      <div className="br-story-visual br-resolution-visual" role="img" aria-label="Illustrative clarification answer and review decision">
        <p className="br-visual-label">CLARIFICATION WORKFLOW · ILLUSTRATIVE</p>
        <div className="br-question-card"><span>OPEN QUESTION</span><i /><i /></div>
        <div className="br-answer-card"><span>USER-PROVIDED ANSWER</span><p>Kept separate from original source evidence.</p></div>
        <div className="br-review-chip">Review decision remains explicit</div>
      </div>
    );
  }
  if (kind === "readiness") {
    return (
      <div className="br-story-visual br-readiness-visual" role="img" aria-label="Illustrative project decision checklist">
        <p className="br-visual-label">PROJECT DECISION MAP</p>
        <div className="br-readiness-track"><span /><span /><span /><span /></div>
        <ul><li><i className="done" /> Evidence to review</li><li><i className="partial" /> Partially specified</li><li><i className="open" /> Decision still open</li></ul>
        <p className="br-visual-note">Readiness reflects reviewed specification coverage, not project success.</p>
      </div>
    );
  }
  return (
    <div className="br-story-visual br-brief-visual" role="img" aria-label="Illustrative structured project brief preview">
      <p className="br-visual-label">ILLUSTRATIVE PROJECT BRIEF</p>
      <div className="br-brief-paper"><span className="br-brief-overline">PROJECT OVERVIEW</span><i /><i className="short" /><span className="br-brief-overline">SCOPE &amp; DELIVERABLES</span><i /><i /><span className="br-brief-open">OPEN DECISIONS · REVIEW REQUIRED</span></div>
    </div>
  );
}

function StorySection({
  id,
  number,
  eyebrow,
  title,
  emphasis,
  copy,
  kind,
  direction,
  reverse = false,
}: {
  id?: string;
  number: string;
  eyebrow: string;
  title: string;
  emphasis: string;
  copy: string;
  kind: "fragments" | "analysis" | "evidence" | "sources" | "resolution" | "readiness" | "brief";
  direction: "left" | "right" | "center";
  reverse?: boolean;
}) {
  return (
    <article id={id} className={`br-story-row${reverse ? " is-reversed" : ""}`}>
      <div className="br-story-copy" data-reveal={direction}>
        <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> {number} · {eyebrow}</p>
        <h3>{title} <span>{emphasis}</span></h3>
        <p>{copy}</p>
      </div>
      <div className="br-story-visual-wrap" data-reveal={reverse ? "left" : "right"}>
        <StoryVisual kind={kind} />
      </div>
    </article>
  );
}

export function LandingPage() {
  useLandingScrollEnhancements();
  return (
    <div id="top" className="br-landing">
      <div className="br-landing-grain" aria-hidden="true" />
      <ScrollProgress />
      <header className="br-landing-header">
        <div className="br-landing-nav-wrap">
          <Brand currentPage />
          <nav className="br-landing-nav" aria-label="Landing page navigation">
            <a href="#product-overview">Product overview</a>
            <a href="#workflow">Workflow</a>
          </nav>
          <a className="br-nav-workspace" href="/workspace" onClick={(event) => handleRouteLink(event, "/workspace")}>
            Open workspace <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <main>
        <section className="br-landing-hero" aria-labelledby="landing-heading">
          <div className="br-hero-copy" data-reveal="left">
            <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> PROJECT CLARITY, FROM THE FIRST CONVERSATION</p>
            <h1 id="landing-heading">Turn Unclear Requests Into <em>Clear Project Plans.</em></h1>
            <p className="br-hero-description">BriefReady transforms informal client requests and project documents into structured, evidence-backed project briefs—so your team can see what’s agreed, what’s uncertain, and what needs a decision.</p>
            <div className="br-hero-actions">
              <a className="br-button-primary" href="/workspace" onClick={(event) => handleRouteLink(event, "/workspace")}>Open Live Workspace <span aria-hidden="true">↗</span></a>
              <a className="br-button-secondary" href="/workspace?tour=start" onClick={(event) => handleRouteLink(event, "/workspace?tour=start")}>Take a Tour <span aria-hidden="true">↗</span></a>
            </div>
            <div className="br-hero-trustline"><span className="br-status-mark" aria-hidden="true" /> Evidence-linked findings <span className="br-trust-divider">/</span> Human-reviewed decisions</div>
          </div>
          <div className="br-hero-visual-wrap" data-reveal="right">
            <div className="br-hero-orbit br-hero-orbit-one" aria-hidden="true" />
            <div className="br-hero-orbit br-hero-orbit-two" aria-hidden="true" />
            <div className="br-hero-art" aria-hidden="true">
              <div className="br-hero-paper br-hero-paper-back"><span /><span /><span /></div>
              <div className="br-hero-paper br-hero-paper-middle"><span /><span /><span /></div>
              <div className="br-hero-paper br-hero-paper-front">
                <span className="br-paper-kicker">PROJECT BRIEF</span>
                <span className="br-paper-title-line" />
                <span className="br-paper-line" /><span className="br-paper-line short" />
                <span className="br-paper-callout"><i /> EVIDENCE LINKED</span>
                <span className="br-paper-line" /><span className="br-paper-line medium" />
              </div>
              <span className="br-art-orbit-dot br-art-orbit-dot-one" />
              <span className="br-art-orbit-dot br-art-orbit-dot-two" />
            </div>
            <div className="br-hero-visual-caption"><span>ILLUSTRATIVE WORKFLOW</span><i /><span>REQUEST</span><i /><span>BRIEF</span></div>
          </div>
          <ScrollDiscoveryIndicator />
        </section>

        <div className="br-capability-ribbon" aria-label="BriefReady capabilities">
          <span>Confirmed requirements</span><i />
          <span>Unclear and missing details</span><i />
          <span>Possible cross-source conflicts</span><i />
          <span>Editable brief with PDF and DOCX export</span>
        </div>

        <section className="br-story-intro" aria-labelledby="story-heading">
          <div data-reveal="left">
            <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> THE COST OF UNCLEAR SCOPE</p>
            <h2 id="story-heading">Good projects begin with <span>shared understanding.</span></h2>
            <p>Important details arrive across conversations, documents, and follow-ups. BriefReady helps organize what was said, what remains uncertain, and what people still need to decide.</p>
          </div>
          <div data-reveal="right"><StoryVisual kind="fragments" /></div>
        </section>

        <ExplodedLayerVisualization />

        <section id="workflow" className="br-story-section" aria-labelledby="workflow-heading">
          <div className="br-story-heading" data-reveal="center">
            <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> FROM FIRST WORD TO WORKING PLAN</p>
            <h2 id="workflow-heading">A clearer path from request <span>to project brief.</span></h2>
            <p>Each step keeps source material, AI proposals, and human decisions distinct.</p>
          </div>
          <div className="br-story-list">
            <StorySection number="01" eyebrow="REQUIREMENT INTELLIGENCE" title="Separate what is clear from" emphasis="what still needs a decision." copy="Review confirmed, unclear, and missing proposals as separate items. AI output remains a proposal for a person to inspect." kind="analysis" direction="left" />
            <StorySection number="02" eyebrow="EVIDENCE VERIFICATION" title="Keep each finding close to" emphasis="the words that support it." copy="Inspect returned quotes and source context. Text matching supports traceability; it does not prove the interpretation is semantically correct." kind="evidence" direction="right" reverse />
            <StorySection number="03" eyebrow="MULTI-SOURCE INTELLIGENCE" title="Compare project sources without" emphasis="choosing a winner." copy="Review possible consistency and conflict suggestions while preserving each source and its findings for human review." kind="sources" direction="left" />
            <StorySection number="04" eyebrow="CLARIFICATION & RESOLUTION" title="Turn open questions into" emphasis="reviewed decisions." copy="Keep visitor or client answers distinct from original source evidence. Uncertain items remain open until a person can resolve them." kind="resolution" direction="right" reverse />
            <StorySection number="05" eyebrow="PROJECT READINESS" title="See which decisions are" emphasis="specified or still outstanding." copy="Review a project-type decision map and an explainable specification-coverage score. It is not a prediction of project success." kind="readiness" direction="left" />
            <StorySection number="06" eyebrow="FINAL PROJECT BRIEF" title="Bring the reviewed work into" emphasis="an editable plan." copy="Organize goals, scope, milestones, and unresolved decisions in a project brief that can be edited and exported as PDF or DOCX." kind="brief" direction="center" reverse />
          </div>
        </section>

        <section className="br-entry-section" aria-labelledby="entry-heading">
          <div className="br-entry-card" data-reveal="right">
            <div>
              <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> TWO WAYS TO EXPLORE</p>
              <h2 id="entry-heading">See the idea. <span>Try the real workspace.</span></h2>
            </div>
            <div className="br-entry-actions">
              <a className="br-button-primary" href="/workspace" onClick={(event) => handleRouteLink(event, "/workspace")}>Start Live Workspace <span aria-hidden="true">↗</span></a>
            </div>
          </div>
        </section>
      </main>

      <footer className="br-landing-footer">
        <Brand />
        <p>Turn Unclear Requests Into Clear Project Plans.</p>
        <span>Evidence-backed project planning, built for clearer conversations.</span>
      </footer>
    </div>
  );
}
