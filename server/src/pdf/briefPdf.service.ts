import PDFDocument from "pdfkit";
import type {
  BriefItemStatus,
  BriefSectionItem,
  ProjectBrief,
} from "@briefready/shared";
import {
  drawStyledText,
  measureStyledTextHeight,
  measureStyledTextWidth,
  registerBriefFonts,
  sanitizePdfText,
} from "./briefPdf.fonts.js";

export { sanitizePdfText };

const COLORS = {
  navy: "#0F172A",
  slate: "#334155",
  muted: "#64748B",
  border: "#CBD5E1",
  surface: "#F8FAFC",
  indigo: "#4F46E5",
  confirmed: "#059669",
  confirmedBg: "#ECFDF5",
  proposed: "#4338CA",
  proposedBg: "#EEF2FF",
  tbc: "#B45309",
  tbcBg: "#FFFBEB",
} as const;

const STATUS_META: Record<
  BriefItemStatus,
  { label: string; accent: string; bg: string }
> = {
  confirmed: {
    label: "CONFIRMED",
    accent: COLORS.confirmed,
    bg: COLORS.confirmedBg,
  },
  proposed: {
    label: "PROPOSED",
    accent: COLORS.proposed,
    bg: COLORS.proposedBg,
  },
  to_be_confirmed: {
    label: "TO BE CONFIRMED",
    accent: COLORS.tbc,
    bg: COLORS.tbcBg,
  },
};

export interface GeneratedPdfResult {
  buffer: Buffer;
  pageCount: number;
}

/**
 * Generates a formatted multi-page Unicode PDF buffer from a validated ProjectBrief
 * using locally bundled SIL OFL Noto Sans fonts.
 */
export async function generateBriefPdf(
  brief: ProjectBrief,
): Promise<GeneratedPdfResult> {
  return new Promise<GeneratedPdfResult>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 54, bottom: 60, left: 50, right: 50 },
      bufferPages: true,
      info: {
        Title: sanitizePdfText(brief.projectTitle),
        Author: "BriefReady",
        Subject: "Structured Project Brief",
      },
    });

    registerBriefFonts(doc);

    const chunks: Buffer[] = [];
    let finalPageCount = 0;
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => {
      resolve({
        buffer: Buffer.concat(chunks),
        pageCount: finalPageCount,
      });
    });
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.margins.right;
    const contentWidth = doc.page.width - left - right;
    const maxContentY = doc.page.height - doc.page.margins.bottom - 12;
    const fullPageHeight = maxContentY - doc.page.margins.top;

    function ensureSpace(requiredHeight: number): void {
      if (doc.y + requiredHeight > maxContentY) {
        doc.addPage();
      }
    }

    function drawSectionHeading(numberLabel: string, title: string): void {
      ensureSpace(56);
      doc.moveDown(0.55);
      const headingY = doc.y;
      drawStyledText(doc, `${numberLabel}. ${sanitizePdfText(title)}`, {
        style: "bold",
        fontSize: 12,
        color: COLORS.navy,
        x: left,
        y: headingY,
        width: contentWidth,
      });

      const ruleY = doc.y + 3;
      doc
        .strokeColor(COLORS.border)
        .lineWidth(0.75)
        .moveTo(left, ruleY)
        .lineTo(left + contentWidth, ruleY)
        .stroke();

      doc.y = ruleY + 8;
    }

    function drawParagraph(text: string): void {
      const safe = sanitizePdfText(text) || "-";
      drawStyledText(doc, safe, {
        style: "regular",
        fontSize: 10,
        color: COLORS.slate,
        x: left,
        y: doc.y,
        width: contentWidth,
        lineGap: 3,
      });
      doc.moveDown(0.4);
    }

    function drawItemCard(options: {
      status: BriefItemStatus;
      heading?: string;
      body: string;
      evidence?: string | null;
      refId?: string | null;
    }): void {
      const meta = STATUS_META[options.status];
      const safeBody = sanitizePdfText(options.body) || "-";
      const safeHeading = options.heading
        ? sanitizePdfText(options.heading)
        : null;
      const safeEvidence = options.evidence
        ? sanitizePdfText(options.evidence)
        : null;

      const padX = 12;
      const padY = 8;
      const innerWidth = contentWidth - padX * 2 - 4;

      const badgeLineHeight = 12;

      const headingHeight = safeHeading
        ? measureStyledTextHeight(doc, safeHeading, {
            style: "bold",
            fontSize: 10,
            width: innerWidth,
            lineGap: 2,
          }) + 3
        : 0;

      const bodyHeight = measureStyledTextHeight(doc, safeBody, {
        style: "regular",
        fontSize: 9.5,
        width: innerWidth,
        lineGap: 2.5,
      });

      const evidenceText = safeEvidence
        ? `Evidence: "${safeEvidence}"${options.refId ? ` (Ref: ${sanitizePdfText(options.refId)})` : ""}`
        : options.refId
          ? `Ref: ${sanitizePdfText(options.refId)}`
          : null;

      const evidenceHeight = evidenceText
        ? measureStyledTextHeight(doc, evidenceText, {
            style: "italic",
            fontSize: 8.5,
            width: innerWidth,
            lineGap: 2,
          }) + 4
        : 0;

      const totalHeight =
        padY * 2 + badgeLineHeight + 4 + headingHeight + bodyHeight + evidenceHeight;

      // If an individual item exceeds an entire page height, flow text without a fixed box
      // so long user-edited content paginates cleanly without clipping.
      if (totalHeight > fullPageHeight - 20) {
        ensureSpace(40);
        drawStyledText(doc, `[${meta.label}]`, {
          style: "bold",
          fontSize: 8,
          color: meta.accent,
          x: left,
          y: doc.y,
          width: contentWidth,
        });
        if (safeHeading) {
          drawStyledText(doc, safeHeading, {
            style: "bold",
            fontSize: 10,
            color: COLORS.navy,
            x: left,
            y: doc.y + 2,
            width: contentWidth,
          });
        }
        drawStyledText(doc, safeBody, {
          style: "regular",
          fontSize: 9.5,
          color: COLORS.slate,
          x: left,
          y: doc.y + 2,
          width: contentWidth,
          lineGap: 2.5,
        });
        if (evidenceText) {
          drawStyledText(doc, evidenceText, {
            style: "italic",
            fontSize: 8.5,
            color: COLORS.muted,
            x: left,
            y: doc.y + 3,
            width: contentWidth,
            lineGap: 2,
          });
        }
        doc.moveDown(0.5);
        return;
      }

      ensureSpace(totalHeight + 6);

      const startY = doc.y;
      doc
        .save()
        .roundedRect(left, startY, contentWidth, totalHeight, 5)
        .fillColor(COLORS.surface)
        .fill()
        .restore();

      doc
        .save()
        .rect(left, startY, 3.5, totalHeight)
        .fillColor(meta.accent)
        .fill()
        .restore();

      const textX = left + padX + 2;
      let cursorY = startY + padY;

      drawStyledText(doc, `[${meta.label}]`, {
        style: "bold",
        fontSize: 7.5,
        color: meta.accent,
        x: textX,
        y: cursorY,
        width: innerWidth,
      });
      cursorY += badgeLineHeight + 2;

      if (safeHeading) {
        drawStyledText(doc, safeHeading, {
          style: "bold",
          fontSize: 10,
          color: COLORS.navy,
          x: textX,
          y: cursorY,
          width: innerWidth,
          lineGap: 2,
        });
        cursorY = doc.y + 3;
      }

      drawStyledText(doc, safeBody, {
        style: "regular",
        fontSize: 9.5,
        color: COLORS.slate,
        x: textX,
        y: cursorY,
        width: innerWidth,
        lineGap: 2.5,
      });
      cursorY = doc.y;

      if (evidenceText) {
        drawStyledText(doc, evidenceText, {
          style: "italic",
          fontSize: 8.5,
          color: COLORS.muted,
          x: textX,
          y: cursorY + 4,
          width: innerWidth,
          lineGap: 2,
        });
      }

      doc.y = startY + totalHeight + 7;
    }

    function drawSectionItemList(
      items: BriefSectionItem[],
      emptyMessage: string,
    ): void {
      if (items.length === 0) {
        drawParagraph(emptyMessage);
        return;
      }
      for (const item of items) {
        drawItemCard({
          status: item.status,
          body: item.text,
          evidence: item.evidence,
          refId: item.relatedRequirementId,
        });
      }
    }

    // --- Document Header ---
    doc
      .rect(left, doc.y, contentWidth, 3)
      .fillColor(COLORS.indigo)
      .fill();

    doc.y += 12;
    drawStyledText(doc, "BRIEFREADY  |  EDITABLE PROJECT BRIEF", {
      style: "bold",
      fontSize: 8.5,
      color: COLORS.indigo,
      x: left,
      y: doc.y,
      width: contentWidth,
    });

    doc.moveDown(0.35);
    drawStyledText(doc, sanitizePdfText(brief.projectTitle) || "Untitled Project Brief", {
      style: "bold",
      fontSize: 20,
      color: COLORS.navy,
      x: left,
      y: doc.y,
      width: contentWidth,
      lineGap: 2,
    });

    const formattedDate = sanitizePdfText(brief.generatedDate.slice(0, 10));
    doc.moveDown(0.3);
    drawStyledText(
      doc,
      `Generated: ${formattedDate}   |   Labels: [CONFIRMED]  •  [PROPOSED]  •  [TO BE CONFIRMED]`,
      {
        style: "regular",
        fontSize: 9,
        color: COLORS.muted,
        x: left,
        y: doc.y,
        width: contentWidth,
      },
    );

    const headerRuleY = doc.y + 8;
    doc
      .strokeColor(COLORS.border)
      .lineWidth(1)
      .moveTo(left, headerRuleY)
      .lineTo(left + contentWidth, headerRuleY)
      .stroke();
    doc.y = headerRuleY + 12;

    // --- 1. Project Overview ---
    drawSectionHeading("1", "Project Overview");
    drawParagraph(brief.projectOverview);

    // --- 2. Client Goals ---
    drawSectionHeading("2", "Client Goals");
    drawSectionItemList(brief.clientGoals, "No client goals specified.");

    // --- 3. Confirmed Requirements ---
    drawSectionHeading("3", "Confirmed Requirements");
    drawSectionItemList(
      brief.confirmedRequirements,
      "No verified confirmed requirements listed.",
    );

    // --- 4. Proposed Deliverables ---
    drawSectionHeading("4", "Proposed Deliverables");
    drawSectionItemList(
      brief.proposedDeliverables,
      "No proposed deliverables listed.",
    );

    // --- 5. Scope Included ---
    drawSectionHeading("5", "Scope Included");
    drawSectionItemList(brief.scopeIncluded, "No in-scope items specified.");

    // --- 6. Scope Excluded ---
    drawSectionHeading("6", "Scope Excluded");
    drawSectionItemList(
      brief.scopeExcluded,
      "To Be Confirmed — no explicit exclusions specified.",
    );

    // --- 7. Timeline & Milestones ---
    drawSectionHeading("7", "Timeline & Milestones");
    if (brief.timelineAndMilestones.length === 0) {
      drawParagraph("To Be Confirmed — timeline and milestones pending confirmation.");
    } else {
      for (const milestone of brief.timelineAndMilestones) {
        drawItemCard({
          status: milestone.status,
          heading: milestone.title,
          body: `Target Timing: ${milestone.targetTiming}`,
          evidence: milestone.evidence,
          refId: milestone.relatedRequirementId,
        });
      }
    }

    // --- 8. Budget ---
    drawSectionHeading("8", "Budget");
    drawItemCard({
      status: brief.budget.status,
      body: brief.budget.summary,
      evidence: brief.budget.evidence,
    });

    // --- 9. Technical Requirements ---
    drawSectionHeading("9", "Technical Requirements");
    drawSectionItemList(
      brief.technicalRequirements,
      "No technical requirements specified.",
    );

    // --- 10. Unresolved Decisions ---
    drawSectionHeading("10", "Unresolved Decisions");
    if (brief.unresolvedDecisions.length === 0) {
      drawParagraph("No unresolved decisions flagged.");
    } else {
      for (const decision of brief.unresolvedDecisions) {
        drawItemCard({
          status: "to_be_confirmed",
          heading: decision.topic,
          body: decision.detail,
          evidence: decision.evidence,
          refId: decision.relatedRequirementId,
        });
      }
    }

    // --- 11. Acceptance Criteria ---
    drawSectionHeading("11", "Acceptance Criteria");
    drawSectionItemList(
      brief.acceptanceCriteria,
      "No acceptance criteria specified.",
    );

    if ((brief.userProvidedAnswers ?? []).length > 0) {
      drawSectionHeading("12", "User-Provided Answers & Resolved Decisions");
      for (const item of brief.userProvidedAnswers ?? []) {
        drawParagraph(`Question: ${item.questionText}`);
        drawParagraph(`User-provided answer: ${item.answer}`);
        drawParagraph(`Answer status: ${item.answerStatus}`);
        drawParagraph(`Resolution status: ${item.resolutionStatus}`);
        drawParagraph(`Scope disposition: ${item.disposition}`);
        drawParagraph(`Interpretation: ${item.interpretation}`);
        if (item.followUpQuestion) {
          drawParagraph(`Follow-up still needed: ${item.followUpQuestion}`);
        }
        drawParagraph("Source: User-provided answer; not original client request evidence.");
      }
    }

    // --- Page Numbers & Footer on Every Buffered Page ---
    const pageRange = doc.bufferedPageRange();
    finalPageCount = pageRange.count;
    for (let i = 0; i < pageRange.count; i++) {
      doc.switchToPage(pageRange.start + i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      const footerY = doc.page.height - 36;
      doc
        .strokeColor(COLORS.border)
        .lineWidth(0.5)
        .moveTo(left, footerY - 8)
        .lineTo(left + contentWidth, footerY - 8)
        .stroke();

      drawStyledText(doc, "BriefReady — Project Brief", {
        style: "regular",
        fontSize: 8,
        color: COLORS.muted,
        x: left,
        y: footerY,
        lineBreak: false,
      });

      const pageLabel = `Page ${i + 1} of ${pageRange.count}`;
      const pageLabelWidth = measureStyledTextWidth(doc, pageLabel, "regular", 8);
      drawStyledText(doc, pageLabel, {
        style: "regular",
        fontSize: 8,
        color: COLORS.muted,
        x: left + contentWidth - pageLabelWidth,
        y: footerY,
        lineBreak: false,
      });

      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}
