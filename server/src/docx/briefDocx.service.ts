import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from "docx";
import type {
  BriefItemStatus,
  BriefMilestone,
  BriefSectionItem,
  BriefUnresolvedDecision,
  ProjectBrief,
} from "@briefready/shared";

export const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DOC_FONT = {
  ascii: "Noto Sans",
  hAnsi: "Noto Sans",
  cs: "Noto Sans Devanagari",
  eastAsia: "Noto Sans",
} as const;

const COLORS = {
  navy: "0F172A",
  slate: "334155",
  muted: "64748B",
  border: "CBD5E1",
  tableHeaderBg: "F1F5F9",
  surface: "F8FAFC",
  indigo: "4F46E5",
  confirmed: "059669",
  confirmedBg: "ECFDF5",
  proposed: "4338CA",
  proposedBg: "EEF2FF",
  tbc: "B45309",
  tbcBg: "FFFBEB",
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

// A4 (210mm) minus 18mm left and 18mm right margins = 174mm (~9864 twips/DXA)
const MARGIN_LR_TWIP = convertMillimetersToTwip(18);
const MARGIN_TB_TWIP = convertMillimetersToTwip(18);
const CONTENT_WIDTH_DXA = 9800;

const CELL_MARGINS = {
  top: 110,
  bottom: 110,
  left: 140,
  right: 140,
} as const;

const LIGHT_CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: COLORS.border },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: COLORS.border },
  left: { style: BorderStyle.SINGLE, size: 4, color: COLORS.border },
  right: { style: BorderStyle.SINGLE, size: 4, color: COLORS.border },
} as const;

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
} as const;

/**
 * Normalizes text for OOXML Word documents:
 * - Preserves currency signs (including ₹ U+20B9) and all printable Unicode text in NFC form.
 * - Strips ASCII control bytes disallowed by XML 1.0 while keeping `\n` and `\t`.
 */
export function sanitizeDocxText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function makeTextParagraphs(
  text: string,
  options: {
    sizeHalfPt?: number;
    color?: string;
    bold?: boolean;
    italics?: boolean;
    spacingAfter?: number;
  } = {},
): Paragraph[] {
  const {
    sizeHalfPt = 20,
    color = COLORS.slate,
    bold = false,
    italics = false,
    spacingAfter = 60,
  } = options;

  const safe = sanitizeDocxText(text) || "-";
  const lines = safe.split("\n");

  return lines.map(
    (line, idx) =>
      new Paragraph({
        spacing: {
          before: 0,
          after: idx === lines.length - 1 ? spacingAfter : 40,
          line: 276,
        },
        children: [
          new TextRun({
            text: line,
            font: DOC_FONT,
            size: sizeHalfPt,
            color,
            bold,
            italics,
          }),
        ],
      }),
  );
}

function makeSectionHeading(numberLabel: string, title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 240, after: 100 },
    border: {
      bottom: {
        style: BorderStyle.SINGLE,
        size: 6,
        color: COLORS.border,
        space: 4,
      },
    },
    children: [
      new TextRun({
        text: `${numberLabel}. ${sanitizeDocxText(title)}`,
        font: DOC_FONT,
        size: 24,
        bold: true,
        color: COLORS.navy,
      }),
    ],
  });
}

function makeStatusCell(
  status: BriefItemStatus,
  widthDxa: number,
  relatedRequirementId?: string | null,
): TableCell {
  const meta = STATUS_META[status];
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { before: 0, after: relatedRequirementId ? 40 : 0 },
      children: [
        new TextRun({
          text: `[${meta.label}]`,
          font: DOC_FONT,
          size: 16,
          bold: true,
          color: meta.accent,
        }),
      ],
    }),
  ];

  if (relatedRequirementId) {
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: `Ref: ${sanitizeDocxText(relatedRequirementId)}`,
            font: DOC_FONT,
            size: 16,
            color: COLORS.muted,
          }),
        ],
      }),
    );
  }

  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    verticalAlign: VerticalAlign.TOP,
    margins: CELL_MARGINS,
    shading: {
      type: ShadingType.CLEAR,
      color: "auto",
      fill: meta.bg,
    },
    borders: {
      ...LIGHT_CELL_BORDERS,
      left: { style: BorderStyle.SINGLE, size: 24, color: meta.accent },
    },
    children,
  });
}

function makeHeaderCell(label: string, widthDxa: number): TableCell {
  return new TableCell({
    width: { size: widthDxa, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 140, right: 140 },
    shading: {
      type: ShadingType.CLEAR,
      color: "auto",
      fill: COLORS.tableHeaderBg,
    },
    borders: LIGHT_CELL_BORDERS,
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: label,
            font: DOC_FONT,
            size: 17,
            bold: true,
            color: COLORS.navy,
          }),
        ],
      }),
    ],
  });
}

function buildEvidenceParagraph(evidence: string | null): Paragraph | null {
  const clean = evidence ? sanitizeDocxText(evidence) : "";
  if (!clean) {
    return null;
  }

  return new Paragraph({
    spacing: { before: 40, after: 0, line: 252 },
    children: [
      new TextRun({
        text: `Evidence: "${clean}"`,
        font: DOC_FONT,
        size: 17,
        italics: true,
        color: COLORS.muted,
      }),
    ],
  });
}

function buildSectionItemsTable(
  items: BriefSectionItem[],
  itemHeaderLabel: string,
): Table {
  const statusColWidth = 2200;
  const detailColWidth = CONTENT_WIDTH_DXA - statusColWidth;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeHeaderCell("Status & Ref", statusColWidth),
      makeHeaderCell(itemHeaderLabel, detailColWidth),
    ],
  });

  const rows = items.map((item) => {
    const bodyParagraphs = makeTextParagraphs(item.text, {
      sizeHalfPt: 19,
      color: COLORS.slate,
      spacingAfter: item.evidence ? 40 : 0,
    });

    const evidenceParagraph = buildEvidenceParagraph(item.evidence);
    if (evidenceParagraph) {
      bodyParagraphs.push(evidenceParagraph);
    }

    const combinedLen = item.text.length + (item.evidence?.length ?? 0);

    return new TableRow({
      cantSplit: combinedLen < 1200,
      children: [
        makeStatusCell(item.status, statusColWidth, item.relatedRequirementId),
        new TableCell({
          width: { size: detailColWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: CELL_MARGINS,
          borders: LIGHT_CELL_BORDERS,
          children: bodyParagraphs,
        }),
      ],
    });
  });

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [statusColWidth, detailColWidth],
    layout: TableLayoutType.FIXED,
    rows: [headerRow, ...rows],
  });
}

function buildMilestonesTable(milestones: BriefMilestone[]): Table {
  const statusColWidth = 2100;
  const titleColWidth = 4900;
  const timingColWidth = CONTENT_WIDTH_DXA - statusColWidth - titleColWidth;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeHeaderCell("Status & Ref", statusColWidth),
      makeHeaderCell("Milestone", titleColWidth),
      makeHeaderCell("Target Timing", timingColWidth),
    ],
  });

  const rows = milestones.map((milestone) => {
    const titleParagraphs = makeTextParagraphs(milestone.title, {
      sizeHalfPt: 19,
      color: COLORS.navy,
      bold: true,
      spacingAfter: milestone.evidence ? 40 : 0,
    });
    const evidenceParagraph = buildEvidenceParagraph(milestone.evidence);
    if (evidenceParagraph) {
      titleParagraphs.push(evidenceParagraph);
    }

    return new TableRow({
      cantSplit:
        milestone.title.length + milestone.targetTiming.length < 1200,
      children: [
        makeStatusCell(
          milestone.status,
          statusColWidth,
          milestone.relatedRequirementId,
        ),
        new TableCell({
          width: { size: titleColWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: CELL_MARGINS,
          borders: LIGHT_CELL_BORDERS,
          children: titleParagraphs,
        }),
        new TableCell({
          width: { size: timingColWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: CELL_MARGINS,
          borders: LIGHT_CELL_BORDERS,
          children: makeTextParagraphs(milestone.targetTiming, {
            sizeHalfPt: 19,
            color: COLORS.slate,
            spacingAfter: 0,
          }),
        }),
      ],
    });
  });

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [statusColWidth, titleColWidth, timingColWidth],
    layout: TableLayoutType.FIXED,
    rows: [headerRow, ...rows],
  });
}

function buildUnresolvedDecisionsTable(
  decisions: BriefUnresolvedDecision[],
): Table {
  const statusColWidth = 2100;
  const topicColWidth = 2700;
  const detailColWidth = CONTENT_WIDTH_DXA - statusColWidth - topicColWidth;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeHeaderCell("Status & Ref", statusColWidth),
      makeHeaderCell("Decision Topic", topicColWidth),
      makeHeaderCell("Clarification Needed", detailColWidth),
    ],
  });

  const rows = decisions.map((decision) => {
    const detailParagraphs = makeTextParagraphs(decision.detail, {
      sizeHalfPt: 19,
      color: COLORS.slate,
      spacingAfter: decision.evidence ? 40 : 0,
    });
    const evidenceParagraph = buildEvidenceParagraph(decision.evidence);
    if (evidenceParagraph) {
      detailParagraphs.push(evidenceParagraph);
    }

    return new TableRow({
      cantSplit: decision.topic.length + decision.detail.length < 1200,
      children: [
        makeStatusCell(
          decision.status,
          statusColWidth,
          decision.relatedRequirementId,
        ),
        new TableCell({
          width: { size: topicColWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: CELL_MARGINS,
          borders: LIGHT_CELL_BORDERS,
          children: makeTextParagraphs(decision.topic, {
            sizeHalfPt: 19,
            color: COLORS.navy,
            bold: true,
            spacingAfter: 0,
          }),
        }),
        new TableCell({
          width: { size: detailColWidth, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: CELL_MARGINS,
          borders: LIGHT_CELL_BORDERS,
          children: detailParagraphs,
        }),
      ],
    });
  });

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [statusColWidth, topicColWidth, detailColWidth],
    layout: TableLayoutType.FIXED,
    rows: [headerRow, ...rows],
  });
}

function buildBudgetTable(brief: ProjectBrief): Table {
  const statusColWidth = 2200;
  const summaryColWidth = CONTENT_WIDTH_DXA - statusColWidth;

  const summaryParagraphs = makeTextParagraphs(brief.budget.summary, {
    sizeHalfPt: 19,
    color: COLORS.slate,
    spacingAfter: brief.budget.evidence ? 40 : 0,
  });
  const evidenceParagraph = buildEvidenceParagraph(brief.budget.evidence);
  if (evidenceParagraph) {
    summaryParagraphs.push(evidenceParagraph);
  }

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [statusColWidth, summaryColWidth],
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: brief.budget.summary.length < 1200,
        children: [
          makeStatusCell(brief.budget.status, statusColWidth, null),
          new TableCell({
            width: { size: summaryColWidth, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: CELL_MARGINS,
            borders: LIGHT_CELL_BORDERS,
            children: summaryParagraphs,
          }),
        ],
      }),
    ],
  });
}

function buildSectionContent(
  items: BriefSectionItem[],
  headerLabel: string,
  emptyMessage: string,
): Array<Paragraph | Table> {
  if (items.length === 0) {
    return makeTextParagraphs(emptyMessage, {
      sizeHalfPt: 19,
      color: COLORS.muted,
      italics: true,
      spacingAfter: 100,
    });
  }
  return [buildSectionItemsTable(items, headerLabel)];
}

function makeFooterTable(): Table {
  const leftWidth = 5600;
  const rightWidth = CONTENT_WIDTH_DXA - leftWidth;

  return new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [leftWidth, rightWidth],
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: COLORS.border },
      bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftWidth, type: WidthType.DXA },
            margins: { top: 80, bottom: 0, left: 0, right: 0 },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: "BriefReady — Project Brief",
                    font: DOC_FONT,
                    size: 16,
                    color: COLORS.muted,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightWidth, type: WidthType.DXA },
            margins: { top: 80, bottom: 0, left: 0, right: 0 },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: "Page ",
                    font: DOC_FONT,
                    size: 16,
                    color: COLORS.muted,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: DOC_FONT,
                    size: 16,
                    color: COLORS.muted,
                  }),
                  new TextRun({
                    text: " of ",
                    font: DOC_FONT,
                    size: 16,
                    color: COLORS.muted,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: DOC_FONT,
                    size: 16,
                    color: COLORS.muted,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

/**
 * Generates a formatted multi-page Word (.docx) buffer from a validated ProjectBrief.
 */
export async function generateBriefDocx(brief: ProjectBrief): Promise<Buffer> {
  const safeTitle =
    sanitizeDocxText(brief.projectTitle) || "Untitled Project Brief";
  const formattedDate = sanitizeDocxText(brief.generatedDate.slice(0, 10));

  const titleBlockTable = new Table({
    width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
    columnWidths: [CONTENT_WIDTH_DXA],
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
            margins: { top: 160, bottom: 160, left: 180, right: 180 },
            shading: {
              type: ShadingType.CLEAR,
              color: "auto",
              fill: COLORS.surface,
            },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 24, color: COLORS.indigo },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: COLORS.border },
              left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 80 },
                children: [
                  new TextRun({
                    text: "BRIEFREADY  |  EDITABLE PROJECT BRIEF",
                    font: DOC_FONT,
                    size: 17,
                    bold: true,
                    color: COLORS.indigo,
                  }),
                ],
              }),
              new Paragraph({
                heading: HeadingLevel.TITLE,
                spacing: { before: 0, after: 100 },
                children: [
                  new TextRun({
                    text: safeTitle,
                    font: DOC_FONT,
                    size: 38,
                    bold: true,
                    color: COLORS.navy,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `Generated: ${formattedDate}   |   Labels: [CONFIRMED]  •  [PROPOSED]  •  [TO BE CONFIRMED]`,
                    font: DOC_FONT,
                    size: 18,
                    color: COLORS.muted,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const runningHeader = new Header({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 80 },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: 4,
            color: COLORS.border,
            space: 4,
          },
        },
        children: [
          new TextRun({
            text: `BriefReady  |  ${safeTitle}`,
            font: DOC_FONT,
            size: 16,
            color: COLORS.muted,
          }),
        ],
      }),
    ],
  });

  const docFooter = new Footer({
    children: [makeFooterTable()],
  });

  const sectionChildren: Array<Paragraph | Table> = [
    titleBlockTable,

    makeSectionHeading("1", "Project Overview"),
    ...makeTextParagraphs(brief.projectOverview, {
      sizeHalfPt: 20,
      color: COLORS.slate,
      spacingAfter: 120,
    }),

    makeSectionHeading("2", "Client Goals"),
    ...buildSectionContent(
      brief.clientGoals,
      "Client Goal & Traceability",
      "No client goals specified.",
    ),

    makeSectionHeading("3", "Confirmed Requirements"),
    ...buildSectionContent(
      brief.confirmedRequirements,
      "Verified Requirement & Evidence",
      "No verified confirmed requirements listed.",
    ),

    makeSectionHeading("4", "Proposed Deliverables"),
    ...buildSectionContent(
      brief.proposedDeliverables,
      "Proposed Deliverable & Traceability",
      "No proposed deliverables listed.",
    ),

    makeSectionHeading("5", "Scope Included"),
    ...buildSectionContent(
      brief.scopeIncluded,
      "Included Scope & Evidence",
      "No in-scope items specified.",
    ),

    makeSectionHeading("6", "Scope Excluded"),
    ...buildSectionContent(
      brief.scopeExcluded,
      "Excluded / Deferred Item",
      "To Be Confirmed — no explicit exclusions specified.",
    ),

    makeSectionHeading("7", "Timeline & Milestones"),
    ...(brief.timelineAndMilestones.length === 0
      ? makeTextParagraphs(
          "To Be Confirmed — timeline and milestones pending confirmation.",
          {
            sizeHalfPt: 19,
            color: COLORS.muted,
            italics: true,
            spacingAfter: 100,
          },
        )
      : [buildMilestonesTable(brief.timelineAndMilestones)]),

    makeSectionHeading("8", "Budget"),
    buildBudgetTable(brief),

    makeSectionHeading("9", "Technical Requirements"),
    ...buildSectionContent(
      brief.technicalRequirements,
      "Technical Specification",
      "No technical requirements specified.",
    ),

    makeSectionHeading("10", "Unresolved Decisions"),
    ...(brief.unresolvedDecisions.length === 0
      ? makeTextParagraphs("No unresolved decisions flagged.", {
          sizeHalfPt: 19,
          color: COLORS.muted,
          italics: true,
          spacingAfter: 100,
        })
      : [buildUnresolvedDecisionsTable(brief.unresolvedDecisions)]),

    makeSectionHeading("11", "Acceptance Criteria"),
    ...buildSectionContent(
      brief.acceptanceCriteria,
      "Acceptance Criterion & Traceability",
      "No acceptance criteria specified.",
    ),
    ...((brief.userProvidedAnswers ?? []).length > 0
      ? [
          makeSectionHeading("12", "User-Provided Answers & Resolved Decisions"),
          ...(brief.userProvidedAnswers ?? []).flatMap((item) => [
            ...makeTextParagraphs(`Question: ${item.questionText}`, { bold: true }),
            ...makeTextParagraphs(`User-provided answer: ${item.answer}`),
            ...makeTextParagraphs(`Answer status: ${item.answerStatus}; Resolution status: ${item.resolutionStatus}; Scope disposition: ${item.disposition}`),
            ...makeTextParagraphs(`Interpretation: ${item.interpretation}`),
            ...(item.followUpQuestion
              ? makeTextParagraphs(`Follow-up still needed: ${item.followUpQuestion}`)
              : []),
            ...makeTextParagraphs("Source: User-provided answer; not original client request evidence.", { italics: true }),
          ]),
        ]
      : []),
  ];

  const doc = new Document({
    creator: "BriefReady",
    title: safeTitle,
    description: "Structured, evidence-backed Project Brief generated by BriefReady",
    styles: {
      default: {
        document: {
          run: {
            font: DOC_FONT,
            size: 20,
            color: COLORS.slate,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: MARGIN_TB_TWIP,
              bottom: MARGIN_TB_TWIP,
              left: MARGIN_LR_TWIP,
              right: MARGIN_LR_TWIP,
            },
          },
        },
        headers: {
          first: new Header({ children: [] }),
          default: runningHeader,
        },
        footers: {
          first: docFooter,
          default: docFooter,
        },
        children: sectionChildren,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
