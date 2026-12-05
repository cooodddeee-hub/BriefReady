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
  EXAMPLE_CLIENT_REQUEST,
  RequestInputCard,
  type AnalysisErrorState,
} from "./components/RequestInputCard";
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

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      apiHealth={apiHealth}
      onCheckApiHealth={() => {
        void checkApiHealth();
      }}
    >
      <div className="space-y-10">
        {/* Main Workspace Header + Input Card */}
        <section id="workspace" className="scroll-mt-24 space-y-6">
          <div className="max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Turn your request into a clear project brief.
            </h1>
            <p className="mt-2.5 text-base leading-relaxed text-slate-600">
              Paste a client message to surface confirmed scope, identify
              unclear or missing requirements, and prepare an evidence-backed
              project plan.
            </p>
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
          />
        </section>

        {/* Product Explanation Cards */}
        <FeatureCards />

        {/* Live Analysis Results Workspace */}
        <div ref={analysisContainerRef}>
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
  );
}

export default App;
