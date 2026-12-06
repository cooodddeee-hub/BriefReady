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
      className="flex flex-col gap-3 rounded-2xl border border-[#D99B78] bg-[#F5E5D9] px-5 py-3.5 text-xs text-[#77391F] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#77391F]" />
        <p className="leading-relaxed">
          The client request text has changed. The displayed analysis,
          clarification questions, and project brief still match the previously
          analyzed request — re-analyze to refresh the results.
        </p>
      </div>
      <button
        type="button"
        onClick={onReanalyze}
        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#D99B78] bg-[#F5E5D9] px-3 py-1.5 text-xs font-semibold text-[#77391F] transition hover:bg-[#EDD1C0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8C5A2] cursor-pointer sm:self-auto"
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
          behavior: prefersReducedMotion() ? "auto" : "smooth",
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
          {/* Editorial introduction + the primary request action */}
          <section id="workspace" className="scroll-mt-24 space-y-6">
            <div className="relative overflow-hidden rounded-[1.75rem] border border-[#D5CFC1] bg-[#FFFCF5] p-6 shadow-[0_2px_3px_rgba(34,37,31,0.04),0_20px_38px_-30px_rgba(34,37,31,0.55)] sm:p-9 lg:p-11">
              <div aria-hidden="true" className="br-hero-paper-art pointer-events-none absolute right-12 top-12 hidden h-52 w-48 lg:block">
                <span className="br-hero-sheet br-hero-sheet-back" />
                <span className="br-hero-sheet br-hero-sheet-middle" />
                <span className="br-hero-sheet br-hero-sheet-front">
                  <i /><i /><i /><i />
                </span>
              </div>

              <div className="relative z-10 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#D66A3A]/35 bg-[#F5E5D9] px-3 py-1.5 text-xs font-semibold text-[#77391F]">
                    <SparklesIcon className="h-3.5 w-3.5 text-[#A54827]" />
                    Evidence-backed project planning
                  </span>
                  <span className="text-xs font-medium text-[#53594F]">CodeAstra India 2026 · Team S8UL</span>
                </div>

                <h1 className="br-editorial-heading mt-6 max-w-3xl text-4xl leading-[1.05] text-[#22251F] sm:text-5xl lg:text-6xl">
                  Turn a vague request into a <span className="text-[#A54827]">clear first brief.</span>
                </h1>

                <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4C5148] sm:text-lg">
                  Separate what is confirmed from what still needs a conversation. Keep every finding connected to the client&apos;s words, then shape the result into an editable project brief.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartBuilding}
                    className="br-primary-button inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
                  >
                    <span>Start with a request</span>
                    <ArrowRightIcon className="h-4 w-4" />
                  </button>

                  <a
                    href="#features"
                    onClick={() => setActiveSection("features")}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D5CFC1] bg-[#F3EFE6] px-4 text-sm font-medium text-[#22251F] transition-colors hover:border-[#A54827]/45 hover:bg-[#EEE8DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827]"
                  >
                    See how it works
                  </a>
                </div>

                <ol aria-label="BriefReady workflow steps" className="mt-8 flex flex-wrap items-center gap-2 border-t border-[#D5CFC1] pt-5">
                  {WORKFLOW_STEPS.map((step, index) => (
                    <li key={step} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#D5CFC1] bg-[#F7F3EA] px-3 text-xs font-medium text-[#4C5148]">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#B8C5A2]/50 text-[10px] font-semibold text-[#3D4D37]">{index + 1}</span>
                      <span>{step}</span>
                      {index < WORKFLOW_STEPS.length - 1 && <span aria-hidden="true" className="text-[#A54827]">·</span>}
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

          {/* Product explanation follows the live workflow. */}
          <FeatureCards />
        </div>
      </AppShell>
    </>
  );
}

export default App;
