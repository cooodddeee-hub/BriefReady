import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnalyzeRequestSchema,
  type AnalyzeResponse,
  type ProjectBrief,
  type QuestionsResponse,
} from "@briefready/shared";
import { AnalysisWorkspace } from "./components/AnalysisWorkspace";
import {
  AppShell,
  type ApiHealthState,
  type NavSectionId,
} from "./components/AppShell";
import { FeatureCards } from "./components/FeatureCards";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  RefreshIcon,
  SparklesIcon,
} from "./components/Icons";
import { IntroSplash, prefersReducedMotion } from "./components/IntroSplash";
import {
  EXAMPLE_CLIENT_REQUEST,
  RequestInputCard,
  type AnalysisErrorState,
} from "./components/RequestInputCard";

const WORKFLOW_STEPS = [
  "Paste Request",
  "Analyze",
  "Clarify",
  "Generate Brief",
  "Export",
] as const;

export function isAnalysisStale(
  requestText: string,
  analyzedRequest: string | null,
  analysis: AnalyzeResponse | null,
  isAnalyzing: boolean,
): boolean {
  if (!analysis || analyzedRequest === null || isAnalyzing) {
    return false;
  }
  return requestText.trim() !== analyzedRequest;
}

export function StaleAnalysisNotice({
  onReanalyze,
}: {
  onReanalyze: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="stale-analysis-notice"
      className="flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/12 px-5 py-3.5 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p className="leading-relaxed">
          The client request text has changed. The displayed analysis,
          clarification questions, and project brief still match the previously
          analyzed request — re-analyze to refresh the results.
        </p>
      </div>
      <button
        type="button"
        onClick={onReanalyze}
        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-amber-300/45 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer sm:self-auto"
      >
        <RefreshIcon className="h-3.5 w-3.5" />
        <span>Re-analyze Request</span>
      </button>
    </div>
  );
}
import {
  ApiClientError,
  analyzeClientRequest,
  fetchApiHealth,
  generateClarificationQuestions,
  generateEditableProjectBrief,
} from "./lib/api";

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("workspace");
  const [requestText, setRequestText] = useState("");
  const [analyzedRequest, setAnalyzedRequest] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<AnalysisErrorState | null>(
    null,
  );
  const [submissionNotice, setSubmissionNotice] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const [questionsData, setQuestionsData] = useState<QuestionsResponse | null>(
    null,
  );
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [questionsError, setQuestionsError] =
    useState<AnalysisErrorState | null>(null);

  const [generatedBrief, setGeneratedBrief] = useState<ProjectBrief | null>(
    null,
  );
  const [editedBrief, setEditedBrief] = useState<ProjectBrief | null>(null);
  const [hasUserEditedBrief, setHasUserEditedBrief] = useState(false);
  const [briefModel, setBriefModel] = useState<string | null>(null);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false);
  const [briefError, setBriefError] = useState<AnalysisErrorState | null>(null);
  const [pendingRegenerateBriefConfirm, setPendingRegenerateBriefConfirm] =
    useState(false);

  const [apiHealth, setApiHealth] = useState<ApiHealthState>("idle");
  const requestTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const analysisContainerRef = useRef<HTMLDivElement | null>(null);
  const analyzeEpochRef = useRef(0);
  const questionsEpochRef = useRef(0);
  const briefEpochRef = useRef(0);

  const checkApiHealth = useCallback(async () => {
    setApiHealth("checking");
    try {
      await fetchApiHealth();
      setApiHealth("online");
      return true;
    } catch {
      setApiHealth("offline");
      return false;
    }
  }, []);

  useEffect(() => {
    void checkApiHealth();
  }, [checkApiHealth]);

  function handleRequestChange(nextValue: string) {
    setRequestText(nextValue);
    if (validationError) {
      setValidationError(null);
    }
    if (analysisError) {
      setAnalysisError(null);
    }
    if (submissionNotice) {
      setSubmissionNotice(null);
    }
  }

  function handleInsertExample() {
    setRequestText(EXAMPLE_CLIENT_REQUEST);
    setValidationError(null);
    setAnalysisError(null);
    setSubmissionNotice(null);
  }

  function handleClear() {
    analyzeEpochRef.current += 1;
    questionsEpochRef.current += 1;
    briefEpochRef.current += 1;
    setRequestText("");
    setAnalyzedRequest(null);
    setAnalysis(null);
    setValidationError(null);
    setAnalysisError(null);
    setSubmissionNotice(null);
    setIsAnalyzing(false);
    setQuestionsData(null);
    setQuestionsError(null);
    setIsGeneratingQuestions(false);
    setGeneratedBrief(null);
    setEditedBrief(null);
    setHasUserEditedBrief(false);
    setBriefModel(null);
    setBriefError(null);
    setIsGeneratingBrief(false);
    setPendingRegenerateBriefConfirm(false);
  }

  async function handleAnalyze() {
    if (isAnalyzing) {
      return;
    }

    if (requestText.trim().length === 0) {
      setValidationError(
        "Please enter or paste a client project request before analyzing.",
      );
      setAnalysisError(null);
      setSubmissionNotice(null);
      return;
    }

    const parsed = AnalyzeRequestSchema.safeParse({
      request: requestText,
    });

    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ??
          "Please review your project request input.",
      );
      setAnalysisError(null);
      setSubmissionNotice(null);
      return;
    }

    analyzeEpochRef.current += 1;
    questionsEpochRef.current += 1;
    briefEpochRef.current += 1;
    const requestEpoch = analyzeEpochRef.current;

    setValidationError(null);
    setAnalysisError(null);
    setSubmissionNotice(null);
    setQuestionsData(null);
    setQuestionsError(null);
    setGeneratedBrief(null);
    setEditedBrief(null);
    setHasUserEditedBrief(false);
    setBriefModel(null);
    setBriefError(null);
    setPendingRegenerateBriefConfirm(false);
    setIsAnalyzing(true);

    try {
      const result = await analyzeClientRequest(parsed.data.request);
      if (analyzeEpochRef.current !== requestEpoch) {
        return;
      }
      setAnalysis(result);
      setAnalyzedRequest(parsed.data.request);
      setApiHealth("online");
      setActiveSection("analysis");
      setSubmissionNotice(
        result.verification.requiresHumanReview
          ? "Analysis complete. Some findings require human review in the workspace below."
          : "Analysis complete and all extracted quotes passed verification.",
      );

      requestAnimationFrame(() => {
        analysisContainerRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      if (analyzeEpochRef.current !== requestEpoch) {
        return;
      }
      if (error instanceof ApiClientError) {
        if (error.code === "NETWORK_ERROR") {
          setApiHealth("offline");
        }
        setAnalysisError({
          message: error.message,
          retryable: error.retryable,
        });
      } else {
        setAnalysisError({
          message: "An unexpected error occurred while analyzing the request.",
          retryable: true,
        });
      }
    } finally {
      if (analyzeEpochRef.current === requestEpoch) {
        setIsAnalyzing(false);
      }
    }
  }

  async function handleGenerateQuestions() {
    if (isGeneratingQuestions || !analysis || !analyzedRequest) {
      return;
    }

    questionsEpochRef.current += 1;
    const requestEpoch = questionsEpochRef.current;

    setQuestionsError(null);
    setIsGeneratingQuestions(true);

    try {
      const result = await generateClarificationQuestions(
        analyzedRequest,
        analysis,
      );
      if (questionsEpochRef.current !== requestEpoch) {
        return;
      }
      setQuestionsData(result);
      setApiHealth("online");
    } catch (error) {
      if (questionsEpochRef.current !== requestEpoch) {
        return;
      }
      if (error instanceof ApiClientError) {
        if (error.code === "NETWORK_ERROR") {
          setApiHealth("offline");
        }
        setQuestionsError({
          message: error.message,
          retryable: error.retryable,
        });
      } else {
        setQuestionsError({
          message:
            "An unexpected error occurred while generating clarification questions.",
          retryable: true,
        });
      }
    } finally {
      if (questionsEpochRef.current === requestEpoch) {
        setIsGeneratingQuestions(false);
      }
    }
  }

  async function runGenerateBrief() {
    if (isGeneratingBrief || !analysis || !analyzedRequest) {
      return;
    }

    briefEpochRef.current += 1;
    const requestEpoch = briefEpochRef.current;

    setPendingRegenerateBriefConfirm(false);
    setBriefError(null);
    setIsGeneratingBrief(true);

    try {
      const result = await generateEditableProjectBrief(
        analyzedRequest,
        analysis,
      );
      if (briefEpochRef.current !== requestEpoch) {
        return;
      }
      setGeneratedBrief(result.brief);
      setEditedBrief(structuredClone(result.brief));
      setHasUserEditedBrief(false);
      setBriefModel(result.meta.model);
      setApiHealth("online");
    } catch (error) {
      if (briefEpochRef.current !== requestEpoch) {
        return;
      }
      if (error instanceof ApiClientError) {
        if (error.code === "NETWORK_ERROR") {
          setApiHealth("offline");
        }
        setBriefError({
          message: error.message,
          retryable: error.retryable,
        });
      } else {
        setBriefError({
          message:
            "An unexpected error occurred while generating the project brief.",
          retryable: true,
        });
      }
    } finally {
      if (briefEpochRef.current === requestEpoch) {
        setIsGeneratingBrief(false);
      }
    }
  }

  function handleGenerateBriefClick() {
    if (hasUserEditedBrief && editedBrief) {
      setPendingRegenerateBriefConfirm(true);
      return;
    }
    void runGenerateBrief();
  }

  function handleUpdateBrief(nextBrief: ProjectBrief) {
    setEditedBrief(nextBrief);
    setHasUserEditedBrief(true);
    setPendingRegenerateBriefConfirm(false);
  }

  function handleRestoreGeneratedBrief() {
    if (!generatedBrief) {
      return;
    }
    setEditedBrief(structuredClone(generatedBrief));
    setHasUserEditedBrief(false);
    setPendingRegenerateBriefConfirm(false);
  }

  function handleStartBuilding() {
    setActiveSection("workspace");
    const textarea = requestTextareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center",
    });
    textarea.focus({ preventScroll: true });
  }

  return (
    <>
      <IntroSplash />
      <AppShell
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        apiHealth={apiHealth}
        onCheckApiHealth={() => {
          void checkApiHealth();
        }}
      >
        <div className="space-y-10">
          {/* Premium SaaS Hero + Workflow Strip + Input Card */}
          <section id="workspace" className="scroll-mt-24 space-y-6">
            <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#151F38]/95 via-[#111A30]/95 to-[#0E1529] p-6 shadow-2xl shadow-black/40 sm:p-8">
              {/* Decorative floating 3D geometric orb accent (desktop, non-blocking) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 right-6 hidden h-48 w-48 items-center justify-center md:flex"
              >
                <div className="animate-brief-hero-float relative flex h-36 w-36 items-center justify-center rounded-3xl border border-[#7657F6]/30 bg-gradient-to-br from-[#7657F6]/15 to-[#27C6D9]/10 rotate-12 backdrop-blur-xs">
                  <div className="h-20 w-20 rounded-2xl border border-[#27C6D9]/35 bg-[#0B1020]/50 -rotate-12" />
                </div>
              </div>

              <div className="relative z-10 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7657F6]/40 bg-[#7657F6]/15 px-3 py-1 text-xs font-semibold text-[#E1DCFF]">
                    <SparklesIcon className="h-3.5 w-3.5 text-[#27C6D9]" />
                    Evidence-Backed AI Workspace
                  </span>
                  <span className="inline-flex items-center rounded-full border border-white/12 bg-white/5 px-3 py-1 text-xs font-medium text-[#A6B1C9]">
                    CodeAstra India 2026 • Team S8UL
                  </span>
                </div>

                <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#F5F7FF] sm:text-4xl lg:text-[2.5rem] lg:leading-[1.15]">
                  Turn Client Requests Into{" "}
                  <span className="bg-gradient-to-r from-[#A694FF] via-[#7657F6] to-[#27C6D9] bg-clip-text text-transparent">
                    Clear Project Plans.
                  </span>
                </h1>

                <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-[#A6B1C9] sm:text-base">
                  BriefReady analyzes unstructured client emails and notes to
                  separate confirmed commitments from ambiguous wishes and missing
                  requirements—verifying every claim against exact source quotes
                  before you draft clarification questions and export a final brief.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartBuilding}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7657F6] to-[#27C6D9] px-5 py-2.5 text-sm font-semibold text-[#F5F7FF] shadow-lg shadow-[#7657F6]/30 transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27C6D9] cursor-pointer"
                  >
                    <span>Start Building Your Brief</span>
                    <ArrowRightIcon className="h-4 w-4" />
                  </button>

                  <a
                    href="#features"
                    onClick={() => setActiveSection("features")}
                    className="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-[#F5F7FF] transition hover:border-white/25 hover:bg-white/10"
                  >
                    Explore Workflow
                  </a>
                </div>

                {/* Concise 5-step workflow strip */}
                <ol
                  aria-label="BriefReady workflow steps"
                  className="mt-7 flex flex-wrap items-center gap-2 border-t border-white/10 pt-5"
                >
                  {WORKFLOW_STEPS.map((step, index) => (
                    <li
                      key={step}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0B1020]/70 px-2.5 py-1.5 text-xs font-medium text-[#F5F7FF]"
                    >
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#7657F6]/25 text-[10px] font-semibold text-[#B9A7FF]">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                      {index < WORKFLOW_STEPS.length - 1 && (
                        <span aria-hidden="true" className="text-[#A6B1C9]/50">
                          →
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <RequestInputCard
              value={requestText}
              onChange={handleRequestChange}
              onInsertExample={handleInsertExample}
              onClear={handleClear}
              onAnalyze={() => {
                void handleAnalyze();
              }}
              onRetry={() => {
                void handleAnalyze();
              }}
              validationError={validationError}
              analysisError={analysisError}
              submissionNotice={submissionNotice}
              isAnalyzing={isAnalyzing}
              textareaRef={requestTextareaRef}
            />
          </section>

          {/* Product Explanation Cards */}
          <FeatureCards />

          {/* Live Analysis Results Workspace */}
          <div ref={analysisContainerRef} className="space-y-4">
            {isAnalysisStale(
              requestText,
              analyzedRequest,
              analysis,
              isAnalyzing,
            ) && (
              <StaleAnalysisNotice
                onReanalyze={() => {
                  void handleAnalyze();
                }}
              />
            )}

            <AnalysisWorkspace
              analysis={analysis}
              analyzedRequest={analyzedRequest}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              questionsData={questionsData}
              isGeneratingQuestions={isGeneratingQuestions}
              questionsError={questionsError}
              onGenerateQuestions={() => {
                void handleGenerateQuestions();
              }}
              generatedBrief={generatedBrief}
              editedBrief={editedBrief}
              hasUserEditedBrief={hasUserEditedBrief}
              briefModel={briefModel}
              isGeneratingBrief={isGeneratingBrief}
              briefError={briefError}
              pendingRegenerateBriefConfirm={pendingRegenerateBriefConfirm}
              onGenerateBrief={handleGenerateBriefClick}
              onConfirmRegenerateBrief={() => {
                void runGenerateBrief();
              }}
              onCancelRegenerateBrief={() => {
                setPendingRegenerateBriefConfirm(false);
              }}
              onUpdateBrief={handleUpdateBrief}
              onRestoreGeneratedBrief={handleRestoreGeneratedBrief}
            />
          </div>
        </div>
      </AppShell>
    </>
  );
}

export default App;
