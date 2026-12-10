import type {
  ClarificationQuestion,
  QuestionResolutionRecord,
} from "@briefready/shared";

/** Keep an accepted answer only when both its question identity and target match. */
export function reconcileQuestionResolutions(
  questions: ClarificationQuestion[],
  resolutions: Record<string, QuestionResolutionRecord>,
): Record<string, QuestionResolutionRecord> {
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  return Object.fromEntries(
    Object.entries(resolutions).filter(([id, answer]) => {
      const question = questionsById.get(id);
      return question?.question === answer.questionText &&
        question.relatedRequirementId === answer.relatedRequirementId;
    }),
  );
}

/** Compare accepted answers by identity and content, independent of object order. */
export function areQuestionResolutionsStale(
  generated: QuestionResolutionRecord[] | undefined,
  current: QuestionResolutionRecord[],
): boolean {
  const stable = (records: QuestionResolutionRecord[] = []) =>
    records
      .map(({ questionId, questionText, relatedRequirementId, answer, resolutionStatus, disposition, interpretation, followUpQuestion }) => ({
        questionId, questionText, relatedRequirementId, answer, resolutionStatus, disposition, interpretation, followUpQuestion,
      }))
      .sort((a, b) => a.questionId.localeCompare(b.questionId));
  return JSON.stringify(stable(generated)) !== JSON.stringify(stable(current));
}

export function replaceQuestionResolution(
  current: Record<string, QuestionResolutionRecord>,
  next: QuestionResolutionRecord,
): Record<string, QuestionResolutionRecord> {
  return { ...current, [next.questionId]: next };
}
