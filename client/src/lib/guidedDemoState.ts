export const GUIDED_DEMO_STEPS = [
  "Original Request",
  "Requirement Analysis",
  "Multi-Source Intelligence",
  "Clarification Questions",
  "Requirement Resolution",
  "Final Project Brief",
] as const;

export type GuidedDemoStep = (typeof GUIDED_DEMO_STEPS)[number];
export type DemoReviewOutcome = "accepted" | "leave-unresolved";

export function getGuidedDemoStepAnnouncement(stepIndex: number): string {
  const boundedIndex = Math.max(0, Math.min(Math.trunc(stepIndex), GUIDED_DEMO_STEPS.length - 1));
  return `Step ${boundedIndex + 1} of ${GUIDED_DEMO_STEPS.length}: ${GUIDED_DEMO_STEPS[boundedIndex]}`;
}

export interface GuidedDemoState {
  stepIndex: number;
  answers: Record<string, string>;
  reviewOutcomes: Record<string, DemoReviewOutcome>;
}

export type GuidedDemoAction =
  | { type: "next" }
  | { type: "previous" }
  | { type: "go-to"; index: number }
  | { type: "answer"; questionId: string; value: string }
  | { type: "review-outcome"; questionId: string; outcome: DemoReviewOutcome }
  | { type: "restart" };

export function createInitialGuidedDemoState(): GuidedDemoState {
  return { stepIndex: 0, answers: {}, reviewOutcomes: {} };
}

export function guidedDemoReducer(
  state: GuidedDemoState,
  action: GuidedDemoAction,
): GuidedDemoState {
  switch (action.type) {
    case "next":
      return { ...state, stepIndex: Math.min(state.stepIndex + 1, GUIDED_DEMO_STEPS.length - 1) };
    case "previous":
      return { ...state, stepIndex: Math.max(state.stepIndex - 1, 0) };
    case "go-to":
      return { ...state, stepIndex: Math.max(0, Math.min(Math.trunc(action.index), GUIDED_DEMO_STEPS.length - 1)) };
    case "answer":
      {
        const reviewOutcomes = { ...state.reviewOutcomes };
        delete reviewOutcomes[action.questionId];
        return {
          ...state,
          answers: { ...state.answers, [action.questionId]: action.value },
          reviewOutcomes,
        };
      }
    case "review-outcome":
      if (action.outcome === "accepted" && !canAcceptDemoDecision(action.questionId, state.answers)) {
        return state;
      }
      return {
        ...state,
        reviewOutcomes: { ...state.reviewOutcomes, [action.questionId]: action.outcome },
      };
    case "restart":
      return createInitialGuidedDemoState();
  }
}

export function hasIllustrativeUncertaintyCue(answer: string): boolean {
  return /\b(?:maybe|perhaps|possibly|probably|might|could be|not sure|unsure|uncertain|not certain|i think|i guess|i do not know|i don't know|don't know|unknown|tbd|undecided|pending|not decided|not finalized|depends(?: on)?|subject to|need to confirm|to be confirmed|tentative|provisional)\b|\?/i.test(answer.trim());
}

export function canAcceptDemoDecision(
  questionId: string,
  answers: Record<string, string>,
): boolean {
  const answer = answers[questionId]?.trim() ?? "";
  if (!answer || hasIllustrativeUncertaintyCue(answer)) return false;
  return questionId !== "payment-decision" || answer === "include" || answer === "exclude";
}
