import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnalyzeRequestSchema,
  type AnalyzeResponse,
  type ProjectBrief,
  type QuestionsResponse,
  type ClarificationQuestion,
  type QuestionResolutionRecord,
  type MultiSourceAnalyzeRequest,
  type MultiSourceAnalyzeResponse,
} from "@briefready/shared";
import { AnalysisWorkspace } from "./AnalysisWorkspace";
import { MultiSourceInput } from "./MultiSourceInput";
import { MultiSourceResults } from "./MultiSourceResults";
import { ProjectReadinessSection } from "./ProjectReadinessSection";
import { LiveWorkspaceTour } from "./LiveWorkspaceTour";
import { areQuestionResolutionsStale, reconcileQuestionResolutions, replaceQuestionResolution } from "../lib/resolutionState";
import { selectBriefAfterRegeneration } from "../lib/briefRegeneration";
import { observeRepeatedScrollReveals } from "../lib/scrollReveals";
import {
  AppShell,
  type ApiHealthState,
  type NavSectionId,
} from "./AppShell";
import { FeatureCards } from "./FeatureCards";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  LayersIcon,
  RefreshIcon,
  SparklesIcon,
} from "./Icons";
import { IntroSplash, prefersReducedMotion } from "./IntroSplash";
import {
  EXAMPLE_CLIENT_REQUEST,
  RequestInputCard,
  type AnalysisErrorState,
} from "./RequestInputCard";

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
  analyzeMultipleSources,
  fetchApiHealth,
  generateClarificationQuestions,
  generateEditableProjectBrief,
  resolveClarificationAnswer,
} from "../lib/api";
import { createSourceDraft, isLatestRequest, type SourceDraft } from "../lib/multiSourceDrafts";

export function LiveWorkspace() {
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
  const [isMultiSourceMode, setIsMultiSourceMode] = useState(false);
  const [sourceDrafts, setSourceDrafts] = useState<SourceDraft[]>([
    createSourceDraft("Client email"),
    createSourceDraft("Meeting notes"),
  ]);
  const [multiSourceResult, setMultiSourceResult] = useState<MultiSourceAnalyzeResponse | null>(null);
  const [analyzedSourceSnapshot, setAnalyzedSourceSnapshot] = useState<string | null>(null);
  const [isAnalyzingSources, setIsAnalyzingSources] = useState(false);
  const [multiSourceError, setMultiSourceError] = useState<AnalysisErrorState | null>(null);

  const [questionsData, setQuestionsData] = useState<QuestionsResponse | null>(
    null,
  );
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [questionsError, setQuestionsError] =
    useState<AnalysisErrorState | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, QuestionResolutionRecord>>({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [resolvingQuestionIds, setResolvingQuestionIds] = useState<string[]>([]);
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});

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
  const editedBriefRef = useRef<ProjectBrief | null>(null);
  const briefEditRevisionRef = useRef(0);

  const [apiHealth, setApiHealth] = useState<ApiHealthState>("idle");
  const scrollRevealRootRef = useRef<HTMLDivElement | null>(null);
  const requestTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const analysisContainerRef = useRef<HTMLDivElement | null>(null);
  const analyzeEpochRef = useRef(0);
  const multiSourceEpochRef = useRef(0);
  const multiSourceInFlightRef = useRef(false);
  const questionsEpochRef = useRef(0);
  const briefEpochRef = useRef(0);
  const resolutionContextEpochRef = useRef(0);
  const answerSubmissionEpochsRef = useRef(new Map<string, number>());
  const inFlightAnswerIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const root = scrollRevealRootRef.current;
    return root
      ? observeRepeatedScrollReveals(root, "[data-workspace-reveal]", "br-workspace-scroll-enabled")
      : undefined;
  }, []);

  function setCurrentEditedBrief(brief: ProjectBrief | null) {
    editedBriefRef.current = brief;
    setEditedBrief(brief);
  }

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
    if (nextValue !== requestText) {
      resolutionContextEpochRef.current += 1;
      inFlightAnswerIdsRef.current.clear();
      setResolutions({});
      setAnswerDrafts({});
      setResolvingQuestionIds([]);
      setAnswerErrors({});
    }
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
    handleRequestChange(EXAMPLE_CLIENT_REQUEST);
    setValidationError(null);
    setAnalysisError(null);
    setSubmissionNotice(null);
  }

  function handleClear() {
    resolutionContextEpochRef.current += 1;
    inFlightAnswerIdsRef.current.clear();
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
    setResolutions({});
    setAnswerDrafts({});
    setResolvingQuestionIds([]);
    setAnswerErrors({});
    setQuestionsError(null);
    setIsGeneratingQuestions(false);
    setGeneratedBrief(null);
    setCurrentEditedBrief(null);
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
    resolutionContextEpochRef.current += 1;
    inFlightAnswerIdsRef.current.clear();
    const requestEpoch = analyzeEpochRef.current;

    setValidationError(null);
    setAnalysisError(null);
    setSubmissionNotice(null);
    setQuestionsData(null);
    setResolutions({});
    setAnswerDrafts({});
    setResolvingQuestionIds([]);
    setAnswerErrors({});
    setQuestionsError(null);
    setGeneratedBrief(null);
    setCurrentEditedBrief(null);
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

  async function handleAnalyzeSources(sources: MultiSourceAnalyzeRequest["sources"]) {
    if (multiSourceInFlightRef.current) return;
    multiSourceInFlightRef.current = true;
    multiSourceEpochRef.current += 1;
    const requestEpoch = multiSourceEpochRef.current;
    const submittedSnapshot = JSON.stringify(sources);
    setMultiSourceError(null);
    setIsAnalyzingSources(true);
    try {
      const result = await analyzeMultipleSources(sources);
      if (!isLatestRequest(requestEpoch, multiSourceEpochRef.current)) return;
      setMultiSourceResult(result);
      setAnalyzedSourceSnapshot(submittedSnapshot);
      setApiHealth("online");
      requestAnimationFrame(() => {
        analysisContainerRef.current?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      });
    } catch (error) {
      if (!isLatestRequest(requestEpoch, multiSourceEpochRef.current)) return;
      if (error instanceof ApiClientError) {
        if (error.code === "NETWORK_ERROR") setApiHealth("offline");
        setMultiSourceError({ message: error.message, retryable: error.retryable });
      } else {
        setMultiSourceError({ message: "An unexpected error occurred while analyzing the sources.", retryable: true });
      }
    } finally {
      if (isLatestRequest(requestEpoch, multiSourceEpochRef.current)) {
        multiSourceInFlightRef.current = false;
        setIsAnalyzingSources(false);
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
      resolutionContextEpochRef.current += 1;
      inFlightAnswerIdsRef.current.clear();
      setResolutions((previous) => reconcileQuestionResolutions(result.questions, previous));
      setAnswerDrafts({});
      setResolvingQuestionIds([]);
      setAnswerErrors({});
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

  function handleAnswerDraftChange(questionId: string, value: string) {
    setAnswerDrafts((previous) => ({ ...previous, [questionId]: value }));
    setAnswerErrors((previous) => {
      const next = { ...previous };
      delete next[questionId];
      return next;
    });
  }

  async function handleSubmitAnswer(question: ClarificationQuestion) {
    if (!analysis || !analyzedRequest || isAnalyzing || isAnalysisStale(requestText, analyzedRequest, analysis, isAnalyzing) || inFlightAnswerIdsRef.current.has(question.id)) return;
    const answer = answerDrafts[question.id] ?? resolutions[question.id]?.answer ?? "";
    if (!answer.trim() || answer.length > 4000) {
      setAnswerErrors((previous) => ({ ...previous, [question.id]: "Enter an answer between 1 and 4,000 characters." }));
      return;
    }
    const contextEpoch = resolutionContextEpochRef.current;
    inFlightAnswerIdsRef.current.add(question.id);
    const submissionEpoch = (answerSubmissionEpochsRef.current.get(question.id) ?? 0) + 1;
    answerSubmissionEpochsRef.current.set(question.id, submissionEpoch);
    setResolvingQuestionIds((previous) => [...previous, question.id]);
    setAnswerErrors((previous) => ({ ...previous, [question.id]: "" }));
    try {
      const result = await resolveClarificationAnswer({ request: analyzedRequest, analysis, questions: questionsData?.questions ?? [], question, answer });
      const latestQuestion = questionsData?.questions.find((item) => item.id === question.id);
      if (contextEpoch !== resolutionContextEpochRef.current || submissionEpoch !== answerSubmissionEpochsRef.current.get(question.id) || latestQuestion?.question !== question.question || latestQuestion.relatedRequirementId !== question.relatedRequirementId) return;
      setResolutions((previous) => replaceQuestionResolution(previous, result.resolution));
      setAnswerDrafts((previous) => ({ ...previous, [question.id]: result.resolution.answer }));
      setApiHealth("online");
    } catch (error) {
      if (contextEpoch !== resolutionContextEpochRef.current || submissionEpoch !== answerSubmissionEpochsRef.current.get(question.id)) return;
      setAnswerErrors((previous) => ({
        ...previous,
        [question.id]: error instanceof ApiClientError ? error.message : "Could not interpret this answer. Your draft and previous answer are still available; retry when ready.",
      }));
    } finally {
      if (contextEpoch === resolutionContextEpochRef.current && submissionEpoch === answerSubmissionEpochsRef.current.get(question.id)) {
        inFlightAnswerIdsRef.current.delete(question.id);
        setResolvingQuestionIds((previous) => previous.filter((id) => id !== question.id));
      }
    }
  }

  async function runGenerateBrief() {
    if (isGeneratingBrief || !analysis || !analyzedRequest) {
      return;
    }

    briefEpochRef.current += 1;
    const requestEpoch = briefEpochRef.current;
    const editRevisionAtStart = briefEditRevisionRef.current;

    setPendingRegenerateBriefConfirm(false);
    setBriefError(null);
    setIsGeneratingBrief(true);

    try {
      const result = await generateEditableProjectBrief(
        analyzedRequest,
        analysis,
        fetch,
        Object.values(resolutions),
        questionsData?.questions ?? [],
      );
      if (briefEpochRef.current !== requestEpoch) {
        return;
      }
      setGeneratedBrief(result.brief);
      const editorState = selectBriefAfterRegeneration(
        result.brief,
        editedBriefRef.current,
        editRevisionAtStart,
        briefEditRevisionRef.current,
      );
      setCurrentEditedBrief(editorState.editedBrief);
      setHasUserEditedBrief(editorState.hasUserEditedBrief);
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
    briefEditRevisionRef.current += 1;
    setCurrentEditedBrief(nextBrief);
    setHasUserEditedBrief(true);
    setPendingRegenerateBriefConfirm(false);
  }

  function handleRestoreGeneratedBrief() {
    if (!generatedBrief) {
      return;
    }
    setCurrentEditedBrief(structuredClone(generatedBrief));
    setHasUserEditedBrief(false);
    setPendingRegenerateBriefConfirm(false);
  }

  const currentResolutionRecords = Object.values(resolutions);
  const resolutionsAreStale = Boolean(generatedBrief && areQuestionResolutionsStale(generatedBrief.userProvidedAnswers, currentResolutionRecords));
  const analysisIsStale = isAnalysisStale(requestText, analyzedRequest, analysis, isAnalyzing);
  const multiSourceAnalysisIsStale = Boolean(
    multiSourceResult &&
    analyzedSourceSnapshot !== JSON.stringify(sourceDrafts.map(({ label, text }) => ({ label: label.trim(), text }))),
  );
  const readinessSingleAnalysis = analysis && analyzedRequest && !isAnalyzing && requestText.trim() === analyzedRequest
    ? analysis
    : null;
  const readinessMultiSourceAnalysis = multiSourceResult && !multiSourceAnalysisIsStale
    ? multiSourceResult
    : null;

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
        <div ref={scrollRevealRootRef} className="br-workspace-scroll-root space-y-10">
          {/* Editorial introduction + the primary request action */}
          <section id="workspace" className="scroll-mt-24 space-y-6">
            <div data-workspace-reveal="left" className="relative overflow-hidden rounded-[1.75rem] border border-[#D5CFC1] bg-[#FFFCF5] p-6 shadow-[0_2px_3px_rgba(34,37,31,0.04),0_20px_38px_-30px_rgba(34,37,31,0.55)] sm:p-9 lg:p-11">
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
                  <span className="text-xs font-medium text-[#53594F]">Live workspace</span>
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
                  <LiveWorkspaceTour
                    analysisAvailable={Boolean(analysis && !analysisIsStale)}
                    questionsAvailable={Boolean(questionsData)}
                  />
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

            <div data-workspace-reveal="right" data-workspace-reveal-order="1">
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
            </div>
            <section data-tour="multi-source-analysis" data-workspace-reveal="left" data-workspace-reveal-order="2" aria-labelledby="multi-source-entry-heading" className="overflow-hidden rounded-2xl border border-[#C9BCA9] bg-[#F8F4EB] p-5 shadow-[0_10px_28px_rgba(34,37,31,0.06)] sm:p-7">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 gap-4">
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D66A3A]/25 bg-[#FFFCF5] text-[#A54827] shadow-sm sm:h-14 sm:w-14">
                    <LayersIcon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#8A4B31]">Multi-source analysis</p>
                      <span className="rounded-full border border-[#D5CFC1] bg-[#FFFCF5] px-2.5 py-1 text-xs font-semibold text-[#4C5148]">2–4 text sources</span>
                    </div>
                    <h2 id="multi-source-entry-heading" className="br-editorial-heading mt-1.5 text-2xl text-[#22251F] sm:text-3xl">Analyze Multiple Sources</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#53594F] sm:text-base">Bring together client emails, meeting notes and project documents to identify consistent requirements, missing information and potential conflicts.</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={isMultiSourceMode}
                  aria-controls="multi-source-input-panel"
                  onClick={() => setIsMultiSourceMode((open) => !open)}
                  className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl border border-[#A54827] bg-[#A54827] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:border-[#813D25] hover:bg-[#813D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A54827] sm:w-auto"
                >{isMultiSourceMode ? "Hide source inputs" : "Add project sources"}</button>
              </div>
              <ul className="mt-5 grid gap-2 border-t border-[#D5CFC1] pt-4 text-sm text-[#3F463B] sm:grid-cols-2 xl:grid-cols-4">
                <li className="rounded-lg bg-[#FFFCF5]/75 px-3 py-2"><span className="font-semibold">Compare</span> requirements across sources</li>
                <li className="rounded-lg bg-[#FFFCF5]/75 px-3 py-2"><span className="font-semibold">Identify</span> possible conflicts</li>
                <li className="rounded-lg bg-[#FFFCF5]/75 px-3 py-2"><span className="font-semibold">Preserve</span> source attribution and evidence</li>
                <li className="rounded-lg bg-[#FFFCF5]/75 px-3 py-2"><span className="font-semibold">Review</span> every conflict with a person</li>
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-[#53594F]">Conflicting instructions stay separate for human review. BriefReady does not choose which source is correct.</p>
            </section>
            {isMultiSourceMode && (
              <div id="multi-source-input-panel" className="space-y-5">
                <MultiSourceInput
                  sources={sourceDrafts}
                  onSourcesChange={setSourceDrafts}
                  onAnalyze={(sources) => { void handleAnalyzeSources(sources); }}
                  isLoading={isAnalyzingSources}
                  error={multiSourceError}
                  isStale={multiSourceAnalysisIsStale}
                />
                {multiSourceResult && analyzedSourceSnapshot && (
                  <MultiSourceResults
                    result={multiSourceResult}
                    isStale={multiSourceAnalysisIsStale}
                  />
                )}
              </div>
            )}
          </section>

          {/* Live Analysis Results Workspace */}
          <div ref={analysisContainerRef} data-workspace-reveal="right" data-workspace-reveal-order="1" className="space-y-4">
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

            <ProjectReadinessSection
              analysis={readinessSingleAnalysis}
              multiSourceAnalysis={readinessMultiSourceAnalysis}
              questionsData={analysisIsStale ? null : questionsData}
              isGeneratingQuestions={isGeneratingQuestions}
              onGenerateQuestions={() => { void handleGenerateQuestions(); }}
              onNavigateToQuestions={(questionId) => {
                const target = questionId ? document.getElementById(`answer-${questionId}`) : document.getElementById("clarification-questions-heading");
                target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
                if (target instanceof HTMLElement) target.focus({ preventScroll: true });
              }}
              onNavigateToFinding={(findingId, sourceId) => {
                const target = document.getElementById(sourceId ? `multi-finding-${findingId}` : `finding-${findingId}`);
                target?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
                if (target instanceof HTMLElement) target.focus({ preventScroll: true });
              }}
            />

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
              resolutions={resolutions}
              answerDrafts={answerDrafts}
              resolvingQuestionIds={resolvingQuestionIds}
              answerErrors={answerErrors}
              answersDisabled={analysisIsStale || isAnalyzing}
              onAnswerDraftChange={handleAnswerDraftChange}
              onSubmitAnswer={(question) => { void handleSubmitAnswer(question); }}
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
              resolutionsAreStale={resolutionsAreStale}
            />
          </div>

          {/* Product explanation follows the live workflow. */}
          <div data-workspace-reveal="center" data-workspace-reveal-order="2">
            <FeatureCards />
          </div>
        </div>
      </AppShell>
    </>
  );
}

export default LiveWorkspace;
