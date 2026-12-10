import type { ProjectBrief } from "@briefready/shared";

export function selectBriefAfterRegeneration(
  generatedBrief: ProjectBrief,
  currentEditedBrief: ProjectBrief | null,
  editRevisionAtStart: number,
  currentEditRevision: number,
): { editedBrief: ProjectBrief; hasUserEditedBrief: boolean } {
  const preserveInFlightEdits =
    currentEditedBrief !== null && currentEditRevision !== editRevisionAtStart;

  return preserveInFlightEdits
    ? { editedBrief: currentEditedBrief, hasUserEditedBrief: true }
    : { editedBrief: structuredClone(generatedBrief), hasUserEditedBrief: false };
}
