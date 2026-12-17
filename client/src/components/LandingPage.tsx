import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { navigateTo } from "../lib/router";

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

const WORKFLOW = [
  { number: "01", title: "Bring the request together", copy: "Start with an informal client message or separate project sources." },
  { number: "02", title: "Review what the words support", copy: "Inspect proposed requirements, supporting evidence, gaps, and possible conflicts." },
  { number: "03", title: "Resolve the open decisions", copy: "Answer clarification questions while keeping your input distinct from source evidence." },
  { number: "04", title: "Shape a usable brief", copy: "Generate and edit a project plan, then export it as PDF or DOCX." },
];

function handleRouteLink(
  event: MouseEvent<HTMLAnchorElement>,
  path: "/" | "/demo" | "/workspace",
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

export function LandingPage() {
  return (
    <div id="top" className="br-landing">
      <div className="br-landing-grain" aria-hidden="true" />
      <header className="br-landing-header">
        <div className="br-landing-nav-wrap">
          <Brand currentPage />
          <nav className="br-landing-nav" aria-label="Landing page navigation">
            <a href="#product-overview">Product overview</a>
            <a href="#workflow">Workflow</a>
            <a href="/demo" onClick={(event) => handleRouteLink(event, "/demo")}>Guided Demo</a>
          </nav>
          <a className="br-nav-workspace" href="/workspace" onClick={(event) => handleRouteLink(event, "/workspace")}>
            Open workspace <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <main>
        <section className="br-landing-hero" aria-labelledby="landing-heading">
          <div className="br-hero-copy">
            <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> PROJECT CLARITY, FROM THE FIRST CONVERSATION</p>
            <h1 id="landing-heading">Turn unclear requests into <em>clear project plans.</em></h1>
            <p className="br-hero-description">BriefReady transforms informal client requests and project documents into structured, evidence-backed project briefs—so your team can see what’s agreed, what’s uncertain, and what needs a decision.</p>
            <div className="br-hero-actions">
              <a className="br-button-primary" href="#product-overview">Explore the workflow <span aria-hidden="true">↓</span></a>
              <a className="br-button-secondary" href="/workspace" onClick={(event) => handleRouteLink(event, "/workspace")}>Open Live Workspace <span aria-hidden="true">↗</span></a>
            </div>
            <div className="br-hero-trustline"><span className="br-status-mark" aria-hidden="true" /> Evidence-linked findings <span className="br-trust-divider">/</span> Human-reviewed decisions</div>
          </div>
          <div className="br-hero-visual-wrap">
            <div className="br-hero-orbit br-hero-orbit-one" aria-hidden="true" />
            <div className="br-hero-orbit br-hero-orbit-two" aria-hidden="true" />
            <div className="br-hero-art" aria-hidden="true">
              <div className="br-hero-paper br-hero-paper-back"><span /><span /><span /></div>
              <div className="br-hero-paper br-hero-paper-middle"><span /><span /><span /></div>
              <div className="br-hero-paper br-hero-paper-front">
                <span className="br-paper-kicker">PROJECT BRIEF</span>
                <span className="br-paper-title-line" />
                <span className="br-paper-line" /><span className="br-paper-line short" />
                <span className="br-paper-callout"><i /> REQUIREMENT VERIFIED</span>
                <span className="br-paper-line" /><span className="br-paper-line medium" />
              </div>
              <span className="br-art-orbit-dot br-art-orbit-dot-one" />
              <span className="br-art-orbit-dot br-art-orbit-dot-two" />
            </div>
            <div className="br-hero-visual-caption"><span>REQUEST</span><i /><span>STRUCTURE</span><i /><span>CLARITY</span></div>
          </div>
        </section>

        <div className="br-capability-ribbon" aria-label="BriefReady capabilities">
          <span>Confirmed requirements</span><i />
          <span>Unclear and missing details</span><i />
          <span>Possible cross-source conflicts</span><i />
          <span>Editable brief with PDF and DOCX export</span>
        </div>

        <ExplodedLayerVisualization />

        <section id="workflow" className="br-workflow-section" aria-labelledby="workflow-heading">
          <div className="br-workflow-heading">
            <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> FROM FIRST WORD TO WORKING PLAN</p>
            <h2 id="workflow-heading">Clarity is built <span>step by step.</span></h2>
            <p>Keep source material, proposed interpretations, and human decisions distinct throughout the process.</p>
          </div>
          <ol className="br-workflow-grid">
            {WORKFLOW.map((step) => (
              <li key={step.number} className="br-workflow-card">
                <span className="br-workflow-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="br-entry-section" aria-labelledby="entry-heading">
          <div className="br-entry-card">
            <div>
              <p className="br-landing-eyebrow"><span className="br-eyebrow-dot" /> TWO WAYS TO EXPLORE</p>
              <h2 id="entry-heading">See the idea. <span>Try the real workspace.</span></h2>
            </div>
            <div className="br-entry-actions">
              <a className="br-button-secondary" href="/demo" onClick={(event) => handleRouteLink(event, "/demo")}>Explore Guided Demo <span aria-hidden="true">↗</span></a>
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
