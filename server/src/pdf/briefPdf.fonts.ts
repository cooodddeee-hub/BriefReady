import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

export type PdfTextStyle = "regular" | "bold" | "italic";

export type BriefFontId =
  | "NotoSans-Regular"
  | "NotoSans-Bold"
  | "NotoSans-Italic"
  | "NotoSansDevanagari-Regular"
  | "NotoSansDevanagari-Bold"
  | "NotoSansBengali-Regular"
  | "NotoSansGurmukhi-Regular"
  | "NotoSansGujarati-Regular"
  | "NotoSansTamil-Regular"
  | "NotoSansTelugu-Regular"
  | "NotoSansKannada-Regular"
  | "NotoSansMalayalam-Regular";

export interface PdfFontRun {
  font: BriefFontId;
  text: string;
}

interface FontkitLike {
  hasGlyphForCodePoint(codePoint: number): boolean;
}

interface IndicScriptSpec {
  regularFont: BriefFontId;
  boldFont?: BriefFontId;
  ranges: ReadonlyArray<readonly [number, number]>;
}

const FONT_FILES: Record<BriefFontId, string> = {
  "NotoSans-Regular": "NotoSans-Regular.ttf",
  "NotoSans-Bold": "NotoSans-Bold.ttf",
  "NotoSans-Italic": "NotoSans-Italic.ttf",
  "NotoSansDevanagari-Regular": "NotoSansDevanagari-Regular.ttf",
  "NotoSansDevanagari-Bold": "NotoSansDevanagari-Bold.ttf",
  "NotoSansBengali-Regular": "NotoSansBengali-Regular.ttf",
  "NotoSansGurmukhi-Regular": "NotoSansGurmukhi-Regular.ttf",
  "NotoSansGujarati-Regular": "NotoSansGujarati-Regular.ttf",
  "NotoSansTamil-Regular": "NotoSansTamil-Regular.ttf",
  "NotoSansTelugu-Regular": "NotoSansTelugu-Regular.ttf",
  "NotoSansKannada-Regular": "NotoSansKannada-Regular.ttf",
  "NotoSansMalayalam-Regular": "NotoSansMalayalam-Regular.ttf",
};

const INDIC_SCRIPTS: readonly IndicScriptSpec[] = [
  {
    regularFont: "NotoSansDevanagari-Regular",
    boldFont: "NotoSansDevanagari-Bold",
    ranges: [
      [0x0900, 0x097f],
      [0x1cd0, 0x1cff],
      [0xa8e0, 0xa8ff],
    ],
  },
  {
    regularFont: "NotoSansBengali-Regular",
    ranges: [[0x0980, 0x09ff]],
  },
  {
    regularFont: "NotoSansGurmukhi-Regular",
    ranges: [[0x0a00, 0x0a7f]],
  },
  {
    regularFont: "NotoSansGujarati-Regular",
    ranges: [[0x0a80, 0x0aff]],
  },
  {
    regularFont: "NotoSansTamil-Regular",
    ranges: [[0x0b80, 0x0bff]],
  },
  {
    regularFont: "NotoSansTelugu-Regular",
    ranges: [[0x0c00, 0x0c7f]],
  },
  {
    regularFont: "NotoSansKannada-Regular",
    ranges: [[0x0c80, 0x0cff]],
  },
  {
    regularFont: "NotoSansMalayalam-Regular",
    ranges: [[0x0d00, 0x0d7f]],
  },
];

const ALL_FONT_IDS = Object.keys(FONT_FILES) as BriefFontId[];
const GRAPHEME_SEGMENTER = new Intl.Segmenter("en", { granularity: "grapheme" });
const REPLACEMENT_GLYPH = "\uFFFD";

let cachedFontsDir: string | null = null;
let cachedFontkitMap: Record<BriefFontId, FontkitLike> | null = null;

/**
 * Resolves the bundled local fonts directory across both `tsx` source runs and compiled `dist/` builds.
 */
export function resolveBundledFontsDir(): string {
  if (cachedFontsDir) {
    return cachedFontsDir;
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, "../assets/fonts"),
    path.resolve(currentDir, "../../assets/fonts"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, FONT_FILES["NotoSans-Regular"]))) {
      cachedFontsDir = candidate;
      return candidate;
    }
  }

  throw new Error(
    `Bundled PDF fonts directory not found. Checked: ${candidates.join(", ")}`,
  );
}

function getFontkitMap(): Record<BriefFontId, FontkitLike> {
  if (cachedFontkitMap) {
    return cachedFontkitMap;
  }

  const fontsDir = resolveBundledFontsDir();
  const probeDoc = new PDFDocument({ autoFirstPage: false });
  const map = {} as Record<BriefFontId, FontkitLike>;

  for (const fontId of ALL_FONT_IDS) {
    const filePath = path.join(fontsDir, FONT_FILES[fontId]);
    probeDoc.registerFont(fontId, filePath);
    const fontWrapper = probeDoc.font(fontId) as unknown as {
      _font?: { font?: FontkitLike };
    };
    const fontkitFont = fontWrapper._font?.font;
    if (!fontkitFont) {
      throw new Error(`Failed to load font metrics for ${fontId}`);
    }
    map[fontId] = fontkitFont;
  }

  cachedFontkitMap = map;
  return map;
}

/**
 * Registers all locally bundled SIL OFL Noto Sans fonts on a PDFDocument instance.
 */
export function registerBriefFonts(doc: PDFKit.PDFDocument): void {
  const fontsDir = resolveBundledFontsDir();
  for (const fontId of ALL_FONT_IDS) {
    doc.registerFont(fontId, path.join(fontsDir, FONT_FILES[fontId]));
  }
}

function getBaseFontForStyle(style: PdfTextStyle): BriefFontId {
  if (style === "bold") return "NotoSans-Bold";
  if (style === "italic") return "NotoSans-Italic";
  return "NotoSans-Regular";
}

function matchIndicFontForCodePoint(
  codePoint: number,
  style: PdfTextStyle,
): BriefFontId | null {
  for (const spec of INDIC_SCRIPTS) {
    for (const [start, end] of spec.ranges) {
      if (codePoint >= start && codePoint <= end) {
        if (style === "bold" && spec.boldFont) {
          return spec.boldFont;
        }
        return spec.regularFont;
      }
    }
  }
  return null;
}

function isIndicFont(font: BriefFontId): boolean {
  return font !== "NotoSans-Regular" && font !== "NotoSans-Bold" && font !== "NotoSans-Italic";
}

function resolveFontForCodePoint(
  codePoint: number,
  style: PdfTextStyle,
): BriefFontId | null {
  const fontkitMap = getFontkitMap();

  const indicFont = matchIndicFontForCodePoint(codePoint, style);
  if (indicFont && fontkitMap[indicFont].hasGlyphForCodePoint(codePoint)) {
    return indicFont;
  }

  const baseFont = getBaseFontForStyle(style);
  if (fontkitMap[baseFont].hasGlyphForCodePoint(codePoint)) {
    return baseFont;
  }

  // Fallback to NotoSans-Regular (for example bold/italic missing a rare symbol present in Regular)
  if (
    baseFont !== "NotoSans-Regular" &&
    fontkitMap["NotoSans-Regular"].hasGlyphForCodePoint(codePoint)
  ) {
    return "NotoSans-Regular";
  }

  for (const spec of INDIC_SCRIPTS) {
    if (fontkitMap[spec.regularFont].hasGlyphForCodePoint(codePoint)) {
      return spec.regularFont;
    }
  }

  return null;
}

/**
 * Normalizes text safely for Unicode PDF rendering:
 * - Preserves currency signs (including ₹ U+20B9) and supported Indian-language Unicode scripts.
 * - Replaces unsupported printable glyphs (such as unbundled scripts or emojis) with `\uFFFD`
 *   so missing characters are flagged visibly instead of silently disappearing.
 */
export function sanitizePdfText(input: string): string {
  const normalized = input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ");

  let output = "";

  for (const { segment } of GRAPHEME_SEGMENTER.segment(normalized)) {
    if (segment === "\n" || segment === "\t" || segment === " ") {
      output += segment;
      continue;
    }

    // Strip isolated BOM or non-printing zero-width marks when standalone
    if (/^[\u200B\uFEFF\uFE0E\uFE0F]+$/.test(segment)) {
      continue;
    }

    let clusterSupported = true;
    for (const char of segment) {
      const cp = char.codePointAt(0);
      if (cp === undefined) continue;
      if (cp === 0x200c || cp === 0x200d || cp === 0xfe0e || cp === 0xfe0f) {
        continue;
      }
      if (!resolveFontForCodePoint(cp, "regular")) {
        clusterSupported = false;
        break;
      }
    }

    output += clusterSupported ? segment : REPLACEMENT_GLYPH;
  }

  return output.replace(/[ \t]{2,}/g, " ").trim();
}

/**
 * Splits already-sanitized single-line text into contiguous font runs so Latin, currency (₹),
 * and supported Indian-language scripts each render with a matching Noto Sans typeface.
 */
export function splitLineIntoFontRuns(
  line: string,
  style: PdfTextStyle,
): PdfFontRun[] {
  const baseFont = getBaseFontForStyle(style);
  const runs: PdfFontRun[] = [];
  let activeFont: BriefFontId | null = null;
  let buffer = "";

  const chars = Array.from(line);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const cp = ch.codePointAt(0)!;

    let targetFont: BriefFontId;

    if (cp === 0x200c || cp === 0x200d) {
      targetFont = activeFont ?? baseFont;
    } else if (ch === " " || ch === "\t") {
      // Keep spaces inside an Indic phrase in the Indic font only if another Indic char immediately follows.
      let nextIndic = false;
      if (activeFont && isIndicFont(activeFont)) {
        for (let j = i + 1; j < chars.length; j++) {
          const nextCh = chars[j]!;
          if (nextCh === " " || nextCh === "\t") continue;
          const nextCp = nextCh.codePointAt(0)!;
          const nextResolved = resolveFontForCodePoint(nextCp, style);
          nextIndic = nextResolved === activeFont;
          break;
        }
      }
      targetFont = nextIndic && activeFont ? activeFont : baseFont;
    } else {
      targetFont = resolveFontForCodePoint(cp, style) ?? baseFont;
    }

    if (activeFont === null) {
      activeFont = targetFont;
      buffer = ch;
    } else if (targetFont === activeFont) {
      buffer += ch;
    } else {
      runs.push({ font: activeFont, text: buffer });
      activeFont = targetFont;
      buffer = ch;
    }
  }

  if (buffer.length > 0 && activeFont !== null) {
    runs.push({ font: activeFont, text: buffer });
  }

  return runs;
}

function measureLineHeightWithRuns(
  doc: PDFKit.PDFDocument,
  runs: PdfFontRun[],
  style: PdfTextStyle,
  fontSize: number,
  width: number,
  lineGap: number,
): number {
  if (runs.length === 0) {
    return doc
      .font(getBaseFontForStyle(style))
      .fontSize(fontSize)
      .currentLineHeight(true);
  }

  if (runs.length === 1) {
    const only = runs[0]!;
    return doc.font(only.font).fontSize(fontSize).heightOfString(only.text, {
      width,
      lineGap,
    });
  }

  let wrappedLineCount = 1;
  let currentLineWidth = 0;
  let maxSingleLineHeight = 0;

  for (const run of runs) {
    doc.font(run.font).fontSize(fontSize);
    const singleH = doc.currentLineHeight(true);
    if (singleH > maxSingleLineHeight) {
      maxSingleLineHeight = singleH;
    }

    const tokens = run.text.split(/(\s+)/).filter((t) => t.length > 0);
    for (const token of tokens) {
      const tokenWidth = doc.widthOfString(token);
      if (token.trim().length === 0) {
        if (currentLineWidth + tokenWidth <= width) {
          currentLineWidth += tokenWidth;
        }
        continue;
      }

      if (currentLineWidth > 0 && currentLineWidth + tokenWidth > width) {
        wrappedLineCount += 1;
        currentLineWidth = 0;
      }

      if (tokenWidth > width) {
        const extraLines = Math.floor(tokenWidth / Math.max(width, 1));
        wrappedLineCount += extraLines;
        currentLineWidth = tokenWidth % Math.max(width, 1);
      } else {
        currentLineWidth += tokenWidth;
      }
    }
  }

  return wrappedLineCount * (maxSingleLineHeight + lineGap);
}

/**
 * Measures rendered height for sanitized text across single or mixed-script Noto fonts.
 */
export function measureStyledTextHeight(
  doc: PDFKit.PDFDocument,
  sanitizedText: string,
  options: {
    style: PdfTextStyle;
    fontSize: number;
    width: number;
    lineGap?: number;
  },
): number {
  const { style, fontSize, width, lineGap = 0 } = options;
  const lines = sanitizedText.split("\n");
  let totalHeight = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const runs = splitLineIntoFontRuns(line, style);
    totalHeight += measureLineHeightWithRuns(
      doc,
      runs,
      style,
      fontSize,
      width,
      lineGap,
    );
    if (i < lines.length - 1) {
      totalHeight += lineGap;
    }
  }

  return totalHeight;
}

/**
 * Draws sanitized text at (x, y) using matched Noto Sans Latin and Indian-script fonts.
 */
export function drawStyledText(
  doc: PDFKit.PDFDocument,
  sanitizedText: string,
  options: {
    style: PdfTextStyle;
    fontSize: number;
    color: string;
    x: number;
    y: number;
    width?: number;
    lineGap?: number;
    lineBreak?: boolean;
  },
): void {
  const {
    style,
    fontSize,
    color,
    x,
    y,
    width,
    lineGap = 0,
    lineBreak,
  } = options;

  const lines = sanitizedText.split("\n");
  let cursorY = y;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx] ?? "";
    const runs = splitLineIntoFontRuns(line, style);

    if (runs.length === 0) {
      doc
        .font(getBaseFontForStyle(style))
        .fontSize(fontSize)
        .fillColor(color)
        .text("", x, cursorY, { width, lineGap, lineBreak });
      cursorY = doc.y + lineGap;
      continue;
    }

    if (runs.length === 1) {
      const only = runs[0]!;
      doc
        .font(only.font)
        .fontSize(fontSize)
        .fillColor(color)
        .text(only.text, x, cursorY, { width, lineGap, lineBreak });
      cursorY = doc.y + lineGap;
      continue;
    }

    for (let i = 0; i < runs.length; i++) {
      const run = runs[i]!;
      const isFirst = i === 0;
      const isLast = i === runs.length - 1;

      doc.font(run.font).fontSize(fontSize).fillColor(color);
      const textOpts: PDFKit.Mixins.TextOptions = {
        width,
        lineGap,
        lineBreak,
        continued: !isLast,
      };

      if (isFirst) {
        doc.text(run.text, x, cursorY, textOpts);
      } else {
        doc.text(run.text, textOpts);
      }
    }

    cursorY = doc.y + lineGap;
  }
}

/**
 * Measures the single-line width of sanitized text using matched Noto fonts.
 */
export function measureStyledTextWidth(
  doc: PDFKit.PDFDocument,
  sanitizedText: string,
  style: PdfTextStyle,
  fontSize: number,
): number {
  const runs = splitLineIntoFontRuns(sanitizedText, style);
  let totalWidth = 0;
  for (const run of runs) {
    totalWidth += doc.font(run.font).fontSize(fontSize).widthOfString(run.text);
  }
  return totalWidth;
}
