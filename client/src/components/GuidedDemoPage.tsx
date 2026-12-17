import { useReducer, type ChangeEvent, type MouseEvent } from "react";
import {
  canAcceptDemoDecision,
  createInitialGuidedDemoState,
  type DemoReviewOutcome,
  getGuidedDemoStepAnnouncement,
  GUIDED_DEMO_STEPS,
  guidedDemoReducer,
  hasIllustrativeUncertaintyCue,
} from "../lib/guidedDemoState";
import { navigateTo } from "../lib/router";

const CLIENT_REQUEST =
  "Hi! We’re putting together a website for a small neighborhood bakery. We need a home page, a menu page, and a contact form. Please make it work well on mobile and feel warm and welcoming. We’re hoping to launch next month. Online payment must not be included in the first release. It would also be helpful to show our opening hours once the schedule is finalized.";

const MEETING_NOTES =
  "For the first release, include online payment so customers can order bread online. The menu page should be easy to update. Keep the experience comfortable to use on phones.";

const QUESTIONS = [
  { id: "payment-decision", title: "Should online payment be in the first release?", why: "The client request excludes it, while the meeting notes request it." },
  { id: "launch-date", title: "What is the exact launch date?", why: "“Next month” does not identify a specific date." },
  { id: "opening-hours", title: "What opening hours should the site show?", why: "The client says to add hours after the schedule is finalized; no hours were supplied." },
  { id: "menu-updates", title: "How should the bakery update its menu?", why: "The meeting notes request an easy-to-update menu but do not describe who updates it or how." },
] as const;

const DEMO_NAV_LINKS = [
  { path: "/" as const, label: "Home" },
  { path: "/demo" as const, label: "Guided Demo" },
  { path: "/workspace" as const, label: "Live Workspace" },
];

function handleDemoNavigation(event: MouseEvent<HTMLAnchorElement>, path: "/" | "/demo" | "/workspace") {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) return;

  event.preventDefault();
  navigateTo(path);
}

function DemoBadge() {
  return (
    <div className="gd-demo-badge">
      <span aria-hidden="true" />
      <span>Guided Demo</span>
      <i aria-hidden="true">·</i>
      <strong>Simulated Data</strong>
    </div>
  );
}

function StepHeading({ eyebrow, title, instruction }: { eyebrow: string; title: string; instruction: string }) {
  return (
    <div className="gd-step-heading">
      <p className="gd-eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{instruction}</p>
    </div>
  );
}

function SourceQuote({ label, children }: { label: string; children: string }) {
  return (
    <figure className="gd-source-quote">
      <figcaption><span className="gd-source-mark" aria-hidden="true" />{label}</figcaption>
      <blockquote>{children}</blockquote>
    </figure>
  );
}

function Finding({ kind, title, text, evidence }: { kind: "confirmed" | "unclear" | "missing"; title: string; text: string; evidence?: { source: string; quote: string } }) {
  const label = kind === "confirmed" ? "Confirmed · source-supported" : kind === "unclear" ? "Unclear · needs a decision" : "Missing · not supplied";
  return (
    <article className={`gd-finding gd-finding-${kind}`}>
      <div className="gd-finding-top"><span className="gd-finding-kind">{label}</span><span className="gd-simulated-chip">SIMULATED</span></div>
      <h4>{title}</h4>
      <p>{text}</p>
      {evidence ? <blockquote><span>{evidence.source}</span>“{evidence.quote}”</blockquote> : <p className="gd-no-evidence">No original-source evidence supplied.</p>}
    </article>
  );
}

function RequestStep() {
  return (
    <>
      <StepHeading eyebrow="STEP 01 · SOURCE MATERIAL" title="Start with the original request." instruction="This fictional bakery scenario shows how an informal client message becomes information a team can inspect and discuss." />
      <SourceQuote label="Fictional client email · sample data">{CLIENT_REQUEST}</SourceQuote>
      <div className="gd-note"><strong>What to notice</strong><span>The client mixes concrete requests, preferences, a rough timeline, a restriction, and a detail that depends on a future decision.</span></div>
    </>
  );
}

function AnalysisStep() {
  return (
    <>
      <StepHeading eyebrow="STEP 02 · LOCAL SIMULATION" title="Separate facts from open questions." instruction="These fixed sample classifications illustrate the analysis view. No AI provider or backend is contacted." />
      <div className="gd-finding-columns">
        <section className="gd-finding-group" aria-labelledby="gd-confirmed-heading">
          <h3 id="gd-confirmed-heading">Confirmed in sample source</h3>
          <Finding kind="confirmed" title="Home page" text="The request explicitly asks for a home page." evidence={{ source: "Client email", quote: "We need a home page" }} />
          <Finding kind="confirmed" title="Menu page and contact form" text="Both are directly requested in the client message." evidence={{ source: "Client email", quote: "a menu page, and a contact form" }} />
          <Finding kind="confirmed" title="Mobile-friendly experience" text="The request directly asks for mobile support." evidence={{ source: "Client email", quote: "work well on mobile" }} />
        </section>
        <section className="gd-finding-group" aria-labelledby="gd-unclear-heading">
          <h3 id="gd-unclear-heading">Unclear in sample source</h3>
          <Finding kind="unclear" title="“Warm and welcoming”" text="The design preference is subjective and needs examples or direction." evidence={{ source: "Client email", quote: "feel warm and welcoming" }} />
          <Finding kind="unclear" title="Launch timing" text="“Next month” is relative; no exact date or year is stated." evidence={{ source: "Client email", quote: "hoping to launch next month" }} />
        </section>
        <section className="gd-finding-group gd-finding-group-missing" aria-labelledby="gd-missing-heading">
          <h3 id="gd-missing-heading">Missing detail</h3>
          <Finding kind="missing" title="Opening-hours schedule" text="The request mentions showing hours only after the schedule is finalized. The actual hours are not present." />
        </section>
      </div>
      <p className="gd-integrity-note">Sample evidence is shown as quoted in the fictional source. Missing details have no fabricated quotation.</p>
    </>
  );
}

function MultiSourceStep() {
  return (
    <>
      <StepHeading eyebrow="STEP 03 · COMPARE SOURCES" title="Keep conflicting statements visible." instruction="The sample meeting notes add context. BriefReady can surface possible relationships; a person decides how to handle them." />
      <div className="gd-source-grid">
        <SourceQuote label="Client email · Source A">{CLIENT_REQUEST}</SourceQuote>
        <SourceQuote label="Meeting notes · Source B">{MEETING_NOTES}</SourceQuote>
      </div>
      <div className="gd-relationship-list">
        <article className="gd-relationship gd-relationship-conflict">
          <div><span className="gd-relationship-label">POSSIBLE CONFLICT</span><span className="gd-simulated-chip">REVIEW BOTH SOURCES</span></div>
          <h3>Online payment in the first release</h3>
          <div className="gd-relationship-quotes">
            <p><strong>Client email · exclude</strong><q>Online payment must not be included in the first release.</q></p>
            <p><strong>Meeting notes · include</strong><q>For the first release, include online payment so customers can order bread online.</q></p>
          </div>
          <p className="gd-integrity-note">No source is selected as authoritative. The disagreement remains open until someone clarifies it.</p>
        </article>
        <article className="gd-relationship gd-relationship-compatible">
          <span className="gd-relationship-label">POSSIBLY COMPATIBLE</span>
          <h3>Mobile-friendly experience</h3>
          <div className="gd-relationship-quotes">
            <p><strong>Client email</strong><q>work well on mobile</q></p>
            <p><strong>Meeting notes</strong><q>comfortable to use on phones</q></p>
          </div>
          <p className="gd-integrity-note">Similar intent can be reviewed together, while each statement stays tied to its own source.</p>
        </article>
      </div>
    </>
  );
}

function AnswerInput({ id, title, why, value, onChange, payment = false }: {
  id: string;
  title: string;
  why: string;
  value: string;
  onChange: (value: string) => void;
  payment?: boolean;
}) {
  return (
    <div className="gd-answer-card">
      <label htmlFor={`gd-answer-${id}`}>{title}</label>
      <p>{why}</p>
      {payment ? (
        <select id={`gd-answer-${id}`} value={value} onChange={(event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value)}>
          <option value="">Choose a sample response…</option>
          <option value="include">Include online payment in the first release</option>
          <option value="exclude">Exclude online payment from the first release</option>
          <option value="undecided">Leave this undecided for now</option>
        </select>
      ) : (
        <textarea id={`gd-answer-${id}`} value={value} maxLength={500} rows={2} placeholder="Enter a sample answer, or leave it blank…" onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)} />
      )}
    </div>
  );
}

function QuestionsStep({ answers, onAnswer }: { answers: Record<string, string>; onAnswer: (questionId: string, value: string) => void }) {
  return (
    <>
      <StepHeading eyebrow="STEP 04 · VISITOR INPUT" title="Answer the questions—or leave them open." instruction="Try a sample response or type your own. Answers stay in this browser’s demo state, remain separate from source evidence, and are not sent to the backend." />
      <div className="gd-answer-list">
        {QUESTIONS.map((question) => (
          <AnswerInput key={question.id} id={question.id} title={question.title} why={question.why} value={answers[question.id] ?? ""} onChange={(value) => onAnswer(question.id, value)} payment={question.id === "payment-decision"} />
        ))}
      </div>
      <p className="gd-provenance-note"><strong>Provenance stays separate.</strong> These are simulated visitor answers. They never replace or become quotations from the original client email or meeting notes.</p>
    </>
  );
}

function ResolutionStep({ state, onReviewOutcome }: { state: ReturnType<typeof createInitialGuidedDemoState>; onReviewOutcome: (questionId: string, outcome: DemoReviewOutcome) => void }) {
  return (
    <>
      <StepHeading eyebrow="STEP 05 · REVIEW DECISIONS" title="Choose what happens to each answer." instruction="For every question, either accept the answer as a simulated decision or explicitly leave it unresolved. The demo flags some obvious uncertainty cues using illustrative rules; this is not a live AI assessment or a complete uncertainty detector. Read each answer and leave it unresolved if it is uncertain." />
      <div className="gd-resolution-list">
        {QUESTIONS.map((question) => {
          const answer = state.answers[question.id] ?? "";
          const acceptable = canAcceptDemoDecision(question.id, state.answers);
          const outcome = state.reviewOutcomes[question.id];
          const accepted = outcome === "accepted" && acceptable;
          const explicitlyUnresolved = outcome === "leave-unresolved";
          const isUncertain = hasIllustrativeUncertaintyCue(answer);
          const status = accepted ? "Accepted as a simulated decision" : explicitlyUnresolved ? "Explicitly left unresolved" : "Not reviewed yet";
          return (
            <article key={question.id} className={`gd-resolution-card${accepted ? " is-resolved" : ""}`}>
              <div className="gd-resolution-top"><span className={`gd-resolution-status${accepted ? " is-resolved" : ""}`}>{status}</span><span className="gd-simulated-chip">DEMO ONLY</span></div>
              <h3>{question.title}</h3>
              <p className="gd-original-context"><strong>Why this needs review:</strong> {question.why}</p>
              <p className="gd-resolution-answer"><strong>Visitor-provided answer:</strong> {answer ? question.id === "payment-decision" ? answer === "include" ? "Include online payment in the first release" : answer === "exclude" ? "Exclude online payment from the first release" : "Leave this undecided for now" : `“${answer}”` : "No answer entered."}</p>
              {isUncertain && <p className="gd-uncertain-note">An illustrative demo rule flagged uncertainty in this answer, so it cannot be accepted. These rules catch only some obvious wording; they cannot identify every uncertain or incomplete answer.</p>}
              {!answer && <p className="gd-review-help">Enter a definite answer before accepting it, or choose “Leave unresolved” without an answer.</p>}
              <fieldset className="gd-review-outcomes">
                <legend>Choose a review outcome</legend>
                <label className={`${!acceptable ? "is-unavailable " : ""}${outcome === "accepted" && accepted ? "is-selected" : ""}`}>
                  <input type="radio" name={`gd-review-${question.id}`} checked={outcome === "accepted" && accepted} disabled={!acceptable} onChange={() => onReviewOutcome(question.id, "accepted")} />
                  <span>Accept as a simulated decision</span>
                </label>
                <label className={explicitlyUnresolved ? "is-selected" : undefined}>
                  <input type="radio" name={`gd-review-${question.id}`} checked={explicitlyUnresolved} onChange={() => onReviewOutcome(question.id, "leave-unresolved")} />
                  <span>Leave unresolved</span>
                </label>
              </fieldset>
            </article>
          );
        })}
      </div>
      <p className="gd-integrity-note">A simulated review choice is not client approval. The demo applies limited illustrative checks, not a reliable or complete test for uncertainty. Use your judgment and leave any doubtful answer unresolved.</p>
    </>
  );
}

function BriefStep({ state }: { state: ReturnType<typeof createInitialGuidedDemoState> }) {
  const resolvedAnswers = QUESTIONS.filter((question) => state.reviewOutcomes[question.id] === "accepted" && canAcceptDemoDecision(question.id, state.answers));
  const unresolved = QUESTIONS.filter((question) => !resolvedAnswers.includes(question));

  return (
    <>
      <StepHeading eyebrow="STEP 06 · STRUCTURED OUTPUT" title="Bring the reviewed picture into a brief." instruction="This fixed sample brief illustrates how source facts, unresolved items, and simulated visitor decisions can be presented separately." />
      <article className="gd-brief-sheet">
        <header className="gd-brief-sheet-header"><span>BRIEFREADY · SIMULATED DATA</span><span>DEMO PROJECT</span></header>
        <div className="gd-brief-sheet-body">
          <p className="gd-eyebrow">PROJECT BRIEF</p>
          <h3>Neighborhood Bakery Website</h3>
          <section><h4>Original-source facts</h4><ul><li>Client email: home page, menu page, and contact form requested.</li><li>Client email: mobile-friendly experience requested; meeting notes also mention phone use.</li><li>Client email: opening hours should be shown after the schedule is finalized.</li></ul><p className="gd-source-attribution">These facts come from the fictional original sources. Visitor answers below do not change them.</p></section>
          <section><h4>Source conflict · no winner selected</h4><p>The two source statements remain in conflict even if a visitor enters a simulated decision.</p><blockquote><strong>Client email · exclusion</strong> “Online payment must not be included in the first release.”</blockquote><blockquote><strong>Meeting notes · inclusion</strong> “For the first release, include online payment so customers can order bread online.”</blockquote></section>
          <section><h4>Visitor answers accepted as simulated decisions</h4>{resolvedAnswers.length ? <ul>{resolvedAnswers.map((question) => <li key={question.id}><strong>{question.title}</strong> — {question.id === "payment-decision" ? state.answers[question.id] === "include" ? "Include in first release" : "Exclude from first release" : state.answers[question.id]}<span className="gd-source-attribution">Visitor-provided answer · accepted for this simulation only; not original-source evidence or client approval.</span></li>)}</ul> : <p>No visitor answers have been accepted as simulated decisions.</p>}</section>
          <section><h4>Unresolved questions and requirements</h4>{unresolved.length ? <ul>{unresolved.map((question) => {
            const answer = state.answers[question.id]?.trim();
            const outcome = state.reviewOutcomes[question.id];
            const explanation = outcome === "leave-unresolved" ? "explicitly left unresolved" : answer ? "answer recorded but no decision accepted" : "no answer provided";
            return <li key={question.id}><strong>{question.title}</strong> — {explanation}{answer ? <span className="gd-source-attribution">Visitor-provided answer, not source evidence: “{answer}”</span> : null}</li>;
          })}</ul> : <p>Every sample question has an accepted simulated decision. Confirm all decisions with the real client before treating them as approved scope.</p>}</section>
          <section><h4>Deliverables to confirm</h4><ul><li>Home page, menu page, and contact form</li><li>Mobile-friendly presentation</li><li>Opening-hours content after the schedule is supplied</li><li>Online payment scope after the source conflict is clarified</li></ul></section>
          <section><h4>Next steps requiring real client confirmation</h4><ol><li>Ask the client and meeting-note participants to resolve whether online payment belongs in the first release; do not choose a source automatically.</li><li>Confirm the exact launch date and provide the opening-hours schedule.</li><li>Agree on the menu update process and what “warm and welcoming” means for the design.</li></ol></section>
        </div>
        <footer className="gd-brief-sheet-footer">Illustrative brief · not generated by an AI service · no export is created in this demo</footer>
      </article>
    </>
  );
}

export function GuidedDemoStepContent({ stepIndex, state, onAnswer, onReviewOutcome }: {
  stepIndex: number;
  state: ReturnType<typeof createInitialGuidedDemoState>;
  onAnswer: (questionId: string, value: string) => void;
  onReviewOutcome: (questionId: string, outcome: DemoReviewOutcome) => void;
}) {
  switch (stepIndex) {
    case 0: return <RequestStep />;
    case 1: return <AnalysisStep />;
    case 2: return <MultiSourceStep />;
    case 3: return <QuestionsStep answers={state.answers} onAnswer={onAnswer} />;
    case 4: return <ResolutionStep state={state} onReviewOutcome={onReviewOutcome} />;
    default: return <BriefStep state={state} />;
  }
}

export function GuidedDemoControls({
  stepIndex,
  onPrevious,
  onRestart,
  onNext,
  onFirstStep,
}: {
  stepIndex: number;
  onPrevious: () => void;
  onRestart: () => void;
  onNext: () => void;
  onFirstStep: () => void;
}) {
  const atFirstStep = stepIndex === 0;
  const atLastStep = stepIndex === GUIDED_DEMO_STEPS.length - 1;

  return (
    <nav className="gd-step-controls" aria-label="Walkthrough controls">
      <button className="gd-control-secondary" type="button" aria-disabled={atFirstStep} onClick={() => { if (!atFirstStep) onPrevious(); }}>Previous</button>
      <button className="gd-restart-button" type="button" onClick={onRestart}>Restart demo</button>
      <button className="gd-control-primary" type="button" onClick={atLastStep ? onFirstStep : onNext}>
        {atLastStep ? "Back to first step" : `Next: ${GUIDED_DEMO_STEPS[stepIndex + 1]}`} <span aria-hidden="true">→</span>
      </button>
    </nav>
  );
}

export function GuidedDemoPage() {
  const [state, dispatch] = useReducer(guidedDemoReducer, undefined, createInitialGuidedDemoState);
  const currentStep = GUIDED_DEMO_STEPS[state.stepIndex]!;

  return (
    <main className="gd-demo-page">
      <div className="gd-demo-shell">
        <header className="gd-demo-header">
          <div className="gd-demo-heading-brand"><span className="gd-brand-glyph" aria-hidden="true">B</span><div><p className="gd-product-name">BriefReady <span>Guided Walkthrough</span></p><p className="gd-demo-subtitle">A fictional bakery website project</p></div></div>
          <nav className="gd-route-nav" aria-label="Primary navigation">
            {DEMO_NAV_LINKS.map(({ path, label }) => (
              <a
                key={path}
                href={path}
                aria-current={path === "/demo" ? "page" : undefined}
                onClick={(event) => handleDemoNavigation(event, path)}
              >
                {label}
              </a>
            ))}
          </nav>
          <DemoBadge />
        </header>

        <section className="gd-progress-region" aria-label="Demo progress">
          <div className="gd-progress-copy"><p>YOUR WALKTHROUGH</p><span>Step {state.stepIndex + 1} of {GUIDED_DEMO_STEPS.length}</span></div>
          <div className="gd-progress-track" role="progressbar" aria-label="Guided Demo progress" aria-valuemin={1} aria-valuemax={GUIDED_DEMO_STEPS.length} aria-valuenow={state.stepIndex + 1} aria-valuetext={`${currentStep}, step ${state.stepIndex + 1} of ${GUIDED_DEMO_STEPS.length}`}><span style={{ width: `${((state.stepIndex + 1) / GUIDED_DEMO_STEPS.length) * 100}%` }} /></div>
          <ol className="gd-step-list" aria-label="Guided Demo steps">
            {GUIDED_DEMO_STEPS.map((step, index) => (
              <li key={step}>
                <button type="button" aria-current={state.stepIndex === index ? "step" : undefined} onClick={() => dispatch({ type: "go-to", index })}>
                  <span>{String(index + 1).padStart(2, "0")}</span><span>{step}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {getGuidedDemoStepAnnouncement(state.stepIndex)}
        </p>

        <section className="gd-step-panel" aria-labelledby="guided-demo-current-step">
          <div className="gd-step-topline"><span className="gd-step-count">STEP {String(state.stepIndex + 1).padStart(2, "0")} / 06</span><span className="gd-fictitious-note">FICTIONAL SAMPLE PROJECT</span></div>
          <div id="guided-demo-current-step" className="gd-step-content" key={state.stepIndex}>
            <GuidedDemoStepContent stepIndex={state.stepIndex} state={state} onAnswer={(questionId, value) => dispatch({ type: "answer", questionId, value })} onReviewOutcome={(questionId, outcome) => dispatch({ type: "review-outcome", questionId, outcome })} />
          </div>
          <GuidedDemoControls
            stepIndex={state.stepIndex}
            onPrevious={() => dispatch({ type: "previous" })}
            onRestart={() => dispatch({ type: "restart" })}
            onNext={() => dispatch({ type: "next" })}
            onFirstStep={() => dispatch({ type: "go-to", index: 0 })}
          />
        </section>

        <footer className="gd-demo-footer"><DemoBadge /><p>All scenario content and interactions are simulated locally. Nothing is submitted or saved to the live workspace.</p></footer>
      </div>
    </main>
  );
}

export { CLIENT_REQUEST, MEETING_NOTES, QUESTIONS };
