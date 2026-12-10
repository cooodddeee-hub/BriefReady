import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ClarificationQuestion, QuestionResolutionRecord } from "@briefready/shared";
import { QuestionAnswerStateSchema } from "@briefready/shared";
import { areQuestionResolutionsStale, reconcileQuestionResolutions, replaceQuestionResolution } from "../src/lib/resolutionState.js";

const question: ClarificationQuestion = {
  id: "q-scope", question: "Should ordering be included?", relatedRequirementId: "uncl-1",
  category: "scope", priority: "high", whyItMatters: "It affects delivery scope.", suggestedOptions: null,
};
const record: QuestionResolutionRecord = {
  questionId: "q-scope", questionText: question.question, relatedRequirementId: "uncl-1",
  answer: "Defer ordering.", answerStatus: "answered", resolutionStatus: "resolved", disposition: "defer",
  interpretation: "Defer online ordering.", followUpQuestion: null, source: "user_answer", updatedAt: "2026-12-10T00:00:00.000Z",
};

describe("interactive clarification state", () => {
  it("validates unanswered separately from answered unresolved and partially resolved states", () => {
    assert.equal(QuestionAnswerStateSchema.safeParse({ questionId: "q-1", answerStatus: "unanswered", resolutionStatus: null, disposition: null }).success, true);
    assert.equal(QuestionAnswerStateSchema.safeParse({ questionId: "q-1", answerStatus: "unanswered", resolutionStatus: "resolved", disposition: "include" }).success, false);
    assert.equal(QuestionAnswerStateSchema.safeParse({ questionId: "q-1", answerStatus: "answered", resolutionStatus: "partially_resolved", disposition: "undecided" }).success, true);
    assert.equal(QuestionAnswerStateSchema.safeParse({ questionId: "q-1", answerStatus: "answered", resolutionStatus: "unresolved", disposition: "exclude" }).success, true);
    assert.equal(QuestionAnswerStateSchema.safeParse({ questionId: "q-1", answerStatus: "answered", resolutionStatus: "resolved", disposition: "undecided" }).success, false);
  });

  it("marks accepted answer edits stale and replaces the record without mutating prior state", () => {
    assert.equal(areQuestionResolutionsStale([record], [record]), false);
    const edited = { ...record, answer: "Include ordering." };
    assert.equal(areQuestionResolutionsStale([record], [edited]), true);
    assert.equal(record.answer, "Defer ordering.");
    assert.equal(replaceQuestionResolution({ [record.questionId]: record }, edited)[record.questionId]?.answer, "Include ordering.");
  });

  it("retains an answer across question regeneration only when ID, wording, and requirement match", () => {
    const saved = { [record.questionId]: record };
    assert.deepEqual(reconcileQuestionResolutions([question], saved), saved);
    assert.deepEqual(reconcileQuestionResolutions([{ ...question, question: "Different question?" }], saved), {});
    assert.deepEqual(reconcileQuestionResolutions([{ ...question, relatedRequirementId: "miss-2" }], saved), {});
    assert.deepEqual(reconcileQuestionResolutions([{ ...question, id: "q-new" }], saved), {});
  });

  it("allows separate questions to resolve the same requirement independently", () => {
    const second = { ...record, questionId: "q-scope-detail", questionText: "Which checkout method?", answer: "Card checkout." };
    const records = { [record.questionId]: record, [second.questionId]: second };
    assert.equal(Object.values(records).filter((item) => item.relatedRequirementId === "uncl-1").length, 2);
    assert.equal(areQuestionResolutionsStale([], Object.values(records)), true);
  });
});
