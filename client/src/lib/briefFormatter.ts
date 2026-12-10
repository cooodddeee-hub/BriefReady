import type {
  BriefItemStatus,
  BriefSectionItem,
  ProjectBrief,
} from "@briefready/shared";

const STATUS_TEXT: Record<BriefItemStatus, string> = {
  confirmed: "Confirmed",
  proposed: "Proposed",
  to_be_confirmed: "To Be Confirmed",
};

function formatSectionItems(items: BriefSectionItem[]): string[] {
  if (items.length === 0) {
    return ["- None specified"];
  }
  return items.map((item) => {
    const evidenceSuffix = item.evidence ? ` (Evidence: "${item.evidence}")` : "";
    return `- [${STATUS_TEXT[item.status]}] ${item.text}${evidenceSuffix}`;
  });
}

/**
 * Formats the current (potentially user-edited) Project Brief as clean,
 * structured plain text suitable for copying into emails, docs, or proposals.
 */
export function formatBriefAsText(brief: ProjectBrief): string {
  const formattedDate = brief.generatedDate.slice(0, 10);

  const lines: string[] = [
    `PROJECT BRIEF: ${brief.projectTitle}`,
    `Generated: ${formattedDate}`,
    "",
    "1. PROJECT OVERVIEW",
    brief.projectOverview,
    "",
    "2. CLIENT GOALS",
    ...formatSectionItems(brief.clientGoals),
    "",
    "3. CONFIRMED REQUIREMENTS",
    ...formatSectionItems(brief.confirmedRequirements),
    "",
    "4. PROPOSED DELIVERABLES",
    ...formatSectionItems(brief.proposedDeliverables),
    "",
    "5. SCOPE INCLUDED",
    ...formatSectionItems(brief.scopeIncluded),
    "",
    "6. SCOPE EXCLUDED",
    ...formatSectionItems(brief.scopeExcluded),
    "",
    "7. TIMELINE & MILESTONES",
    ...(brief.timelineAndMilestones.length > 0
      ? brief.timelineAndMilestones.map(
          (m) =>
            `- [${STATUS_TEXT[m.status]}] ${m.title} — ${m.targetTiming}${
              m.evidence ? ` (Evidence: "${m.evidence}")` : ""
            }`,
        )
      : ["- [To Be Confirmed] Timeline and milestones pending confirmation."]),
    "",
    "8. BUDGET",
    `- [${STATUS_TEXT[brief.budget.status]}] ${brief.budget.summary}${
      brief.budget.evidence ? ` (Evidence: "${brief.budget.evidence}")` : ""
    }`,
    "",
    "9. TECHNICAL REQUIREMENTS",
    ...formatSectionItems(brief.technicalRequirements),
    "",
    "10. UNRESOLVED DECISIONS (TO BE CONFIRMED)",
    ...(brief.unresolvedDecisions.length > 0
      ? brief.unresolvedDecisions.map(
          (d) =>
            `- [To Be Confirmed] ${d.topic}: ${d.detail}${
              d.evidence ? ` (Evidence: "${d.evidence}")` : ""
            }`,
        )
      : ["- None"]),
    "",
    "11. ACCEPTANCE CRITERIA",
    ...formatSectionItems(brief.acceptanceCriteria),
    ...((brief.userProvidedAnswers ?? []).length > 0
      ? [
          "",
          "12. USER-PROVIDED ANSWERS & RESOLVED DECISIONS",
          ...(brief.userProvidedAnswers ?? []).flatMap((item) => [
            `- Question: ${item.questionText}`,
            `  User-provided answer: ${item.answer}`,
            `  Answer: ${item.answerStatus}; Resolution: ${item.resolutionStatus}; Disposition: ${item.disposition}`,
            `  Interpretation: ${item.interpretation}`,
            ...(item.followUpQuestion ? [`  Follow-up still needed: ${item.followUpQuestion}`] : []),
            "  Source: User-provided answer; not original client request evidence.",
          ]),
        ]
      : []),
  ];

  return lines.join("\n");
}
