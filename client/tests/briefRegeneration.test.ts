import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ProjectBrief } from "@briefready/shared";
import { selectBriefAfterRegeneration } from "../src/lib/briefRegeneration.js";

const generatedBrief: ProjectBrief = {
  projectTitle: "Newly Generated Title",
  projectOverview: "Newly generated overview.",
  clientGoals: [],
  confirmedRequirements: [],
  proposedDeliverables: [],
  scopeIncluded: [],
  scopeExcluded: [],
  timelineAndMilestones: [],
  budget: { mentionedInRequest: false, summary: "To Be Confirmed", status: "to_be_confirmed", evidence: null },
  technicalRequirements: [],
  unresolvedDecisions: [],
  acceptanceCriteria: [],
  generatedDate: "2026-12-10T00:00:00.000Z",
};

describe("brief regeneration editor reconciliation", () => {
  it("preserves repeated edits made while regeneration is pending", () => {
    const editedBeforeRegeneration = {
      ...generatedBrief,
      projectTitle: "Earlier manual title",
    };
    const editedWhilePending = {
      ...editedBeforeRegeneration,
      projectTitle: "Latest manual title",
      projectOverview: "The latest manual overview.",
    };

    const result = selectBriefAfterRegeneration(
      generatedBrief,
      editedWhilePending,
      3,
      5,
    );

    assert.equal(result.editedBrief.projectTitle, "Latest manual title");
    assert.equal(result.editedBrief.projectOverview, "The latest manual overview.");
    assert.equal(result.hasUserEditedBrief, true);
  });

  it("uses the generated brief when the editor was not changed during regeneration", () => {
    const editedBeforeRegeneration = {
      ...generatedBrief,
      projectTitle: "Earlier manual title",
    };

    const result = selectBriefAfterRegeneration(
      generatedBrief,
      editedBeforeRegeneration,
      3,
      3,
    );

    assert.deepEqual(result.editedBrief, generatedBrief);
    assert.notEqual(result.editedBrief, generatedBrief);
    assert.equal(result.hasUserEditedBrief, false);
  });
});
