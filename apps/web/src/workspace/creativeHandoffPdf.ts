import type {
  CreativeVariant,
  CreativeVariantComplianceReport,
  CreativeVariantScore,
  CreativeVariantTestCell,
} from "@gameflow/core";

export type CreativeHandoffLayout = {
  id: "9:16" | "4:5" | "1:1" | "16:9";
  name: string;
  placement: string;
};

export type CreativeHandoffReport = {
  approvalLabel: string;
  campaignName: string;
  compliance: CreativeVariantComplianceReport;
  exportedAt: string;
  layout: CreativeHandoffLayout;
  miraRationale?: string;
  packName: string;
  previewDataUrl: string;
  projectName: string;
  score: CreativeVariantScore;
  testCell?: Pick<
    CreativeVariantTestCell,
    "id" | "kpiFocus" | "productionNote" | "rank" | "role"
  >;
  variant: CreativeVariant;
};

type ReportCanvasFactory = () => HTMLCanvasElement;

const pageWidth = 1240;
const pageHeight = 1754;
const pdfPageWidth = 595.28;
const pdfPageHeight = 841.89;
const pageMargin = 72;
const palette = {
  background: "#071018",
  card: "#0d1a25",
  cardSoft: "#10232d",
  line: "#24404a",
  mint: "#6fe2c5",
  muted: "#91a8b7",
  text: "#f4f8fb",
  warning: "#ffc857",
};

export async function createCreativeHandoffPdfBlob(
  reports: CreativeHandoffReport[],
  canvasFactory: ReportCanvasFactory = createReportCanvas,
): Promise<Blob> {
  if (!reports.length) {
    throw new Error("Choose at least one approved creative before exporting a PDF.");
  }

  const { jsPDF } = await import("jspdf");
  const document = new jsPDF({
    compress: true,
    format: "a4",
    orientation: "portrait",
    unit: "pt",
  });
  let isFirstPage = true;

  document.setProperties({
    author: "GameFlow AI Director",
    creator: "GameFlow AI Director",
    subject: "Approved creative production handoff",
    title:
      reports.length === 1
        ? reports[0].variant.name
        : `${reports[0].campaignName} approved creative handoffs`,
  });

  for (const report of reports) {
    const pages = await renderCreativeHandoffPages(report, canvasFactory);

    for (const page of pages) {
      if (!isFirstPage) {
        document.addPage("a4", "portrait");
      }

      document.addImage(
        page.toDataURL("image/jpeg", 0.94),
        "JPEG",
        0,
        0,
        pdfPageWidth,
        pdfPageHeight,
        undefined,
        "FAST",
      );
      isFirstPage = false;
    }
  }

  return document.output("blob");
}

export async function renderCreativeHandoffPages(
  report: CreativeHandoffReport,
  canvasFactory: ReportCanvasFactory = createReportCanvas,
): Promise<HTMLCanvasElement[]> {
  const preview = await loadReportImage(report.previewDataUrl);
  const cover = canvasFactory();
  const coverContext = getReportContext(cover);

  drawPageBackground(coverContext);
  drawCoverPage(coverContext, preview, report);

  return [cover, ...drawDetailPages(report, canvasFactory)];
}

export function createCreativeHandoffPdfFileName(
  report: Pick<CreativeHandoffReport, "layout" | "variant">,
): string {
  const { variant, layout } = report;

  return `gameflow-${toFileSegment(variant.channel)}-${toFileSegment(
    variant.market,
  )}-${toFileSegment(variant.name)}-${layout.id.replace(":", "x")}-creative-handoff.pdf`;
}

export function createCreativeHandoffPngFileName(
  report: Pick<CreativeHandoffReport, "layout" | "variant">,
): string {
  const { variant, layout } = report;

  return `gameflow-${toFileSegment(variant.channel)}-${toFileSegment(
    variant.market,
  )}-${toFileSegment(variant.name)}-${layout.id.replace(":", "x")}-approved.png`;
}

export function createCampaignHandoffPdfFileName(campaignName: string): string {
  return `gameflow-${toFileSegment(campaignName)}-approved-creative-handoffs.pdf`;
}

function drawCoverPage(
  context: CanvasRenderingContext2D,
  preview: HTMLImageElement,
  report: CreativeHandoffReport,
) {
  drawDocumentHeader(context, report, "Approved creative handoff");

  const titleLines = wrapText(
    context,
    report.variant.name,
    pageWidth - pageMargin * 2,
    54,
    800,
  ).slice(0, 2);
  drawLines(context, titleLines, pageMargin, 182, 64, palette.text, 54, 800);

  const tagY = 182 + titleLines.length * 64 + 20;
  let tagX = pageMargin;
  [
    report.variant.channel,
    report.variant.market,
    report.layout.id,
    report.variant.angle,
  ].forEach((tag) => {
    tagX += drawTag(context, tag, tagX, tagY) + 12;
  });

  const contentTop = tagY + 76;
  const previewWidth = 490;
  const previewHeight = 1030;
  drawPanel(context, pageMargin, contentTop, previewWidth, previewHeight);
  drawImageContained(
    context,
    preview,
    pageMargin + 24,
    contentTop + 24,
    previewWidth - 48,
    previewHeight - 82,
  );
  drawText(
    context,
    `${report.layout.name} · ${report.layout.placement}`,
    pageMargin + 24,
    contentTop + previewHeight - 28,
    20,
    600,
    palette.muted,
  );

  const summaryX = pageMargin + previewWidth + 34;
  const summaryWidth = pageWidth - pageMargin - summaryX;
  let summaryY = contentTop;
  summaryY = drawReadinessCard(context, report, summaryX, summaryY, summaryWidth);
  summaryY = drawCoverSection(
    context,
    "Opening hook",
    report.variant.hook,
    summaryX,
    summaryY + 24,
    summaryWidth,
    3,
  );
  summaryY = drawCoverSection(
    context,
    "Call to action",
    report.variant.cta,
    summaryX,
    summaryY + 20,
    summaryWidth,
    2,
  );
  summaryY = drawCoverSection(
    context,
    "Test role",
    report.testCell
      ? `${report.testCell.role} · ${report.testCell.kpiFocus}`
      : "Approved A/B test candidate",
    summaryX,
    summaryY + 20,
    summaryWidth,
    4,
  );
  drawCoverSection(
    context,
    "A/B learning goal",
    report.variant.abHypothesis,
    summaryX,
    summaryY + 20,
    summaryWidth,
    6,
  );

  drawApprovalFooter(context, report, 1);
}

function drawDetailPages(
  report: CreativeHandoffReport,
  canvasFactory: ReportCanvasFactory,
): HTMLCanvasElement[] {
  const sections = createDetailSections(report);
  const pages: HTMLCanvasElement[] = [];
  let canvas = canvasFactory();
  let context = getReportContext(canvas);
  let pageNumber = 2;
  let y = startDetailPage(context, report);

  sections.forEach((section) => {
    const requiredHeight = measureSectionHeight(
      context,
      section.content,
      pageWidth - pageMargin * 2,
    );

    if (y + requiredHeight > pageHeight - 150) {
      drawApprovalFooter(context, report, pageNumber);
      pages.push(canvas);
      pageNumber += 1;
      canvas = canvasFactory();
      context = getReportContext(canvas);
      y = startDetailPage(context, report);
    }

    y = drawDetailSection(
      context,
      section.title,
      section.content,
      y,
    );
  });

  drawApprovalFooter(context, report, pageNumber);
  pages.push(canvas);
  return pages;
}

function createDetailSections(report: CreativeHandoffReport) {
  const warningChecks = report.compliance.checks.filter(
    (check) => check.status !== "pass",
  );
  const complianceText = warningChecks.length
    ? warningChecks
        .map((check) => `• ${check.label}: ${check.note}`)
        .join("\n")
    : "All automated production checks passed. Final local and brand review remains required.";

  return [
    {
      title: "Primary campaign copy",
      content: `${report.variant.primaryCopy}\n\nCTA: ${report.variant.cta}`,
    },
    {
      title: "On-screen copy",
      content: report.variant.onScreenText.map((line) => `• ${line}`).join("\n"),
    },
    { title: "Concept brief", content: report.variant.conceptBrief },
    {
      title: "Shot list",
      content: report.variant.shotList.map((shot) => `• ${shot}`).join("\n"),
    },
    {
      title: "Production direction",
      content: `${report.variant.renderDirection}\n\nProduction prompt direction: ${report.variant.comfyPromptDirection}\n\nFormat: ${report.variant.formatNotes}`,
    },
    {
      title: "Market and localization",
      content: `${report.variant.marketNotes}\n\n${report.variant.localizationNotes}`,
    },
    { title: "A/B hypothesis", content: report.variant.abHypothesis },
    {
      title: "Compliance and guardrails",
      content: `${report.compliance.label} · ${report.compliance.passed}/${report.compliance.total} checks passed\n${complianceText}\n\n${report.variant.constraintsChecklist.map((item) => `• ${item}`).join("\n")}`,
    },
    ...(report.miraRationale
      ? [{ title: "Mira recommendation", content: report.miraRationale }]
      : []),
    {
      title: "Handoff record",
      content: `Approved: ${report.approvalLabel}\nExported: ${formatExportDate(report.exportedAt)}\nPack: ${report.packName}\nProject: ${report.projectName}`,
    },
  ];
}

function startDetailPage(
  context: CanvasRenderingContext2D,
  report: CreativeHandoffReport,
): number {
  drawPageBackground(context);
  drawDocumentHeader(context, report, "Production brief");
  drawText(context, report.variant.name, pageMargin, 176, 42, 800, palette.text);
  drawText(
    context,
    `${report.variant.channel} · ${report.variant.market} · ${report.variant.angle}`,
    pageMargin,
    220,
    22,
    500,
    palette.muted,
  );
  return 272;
}

function drawDocumentHeader(
  context: CanvasRenderingContext2D,
  report: CreativeHandoffReport,
  pageLabel: string,
) {
  context.fillStyle = palette.mint;
  context.fillRect(0, 0, pageWidth, 10);
  drawText(context, "GameFlow", pageMargin, 72, 30, 800, palette.text);
  drawText(context, "AI", pageMargin + 150, 72, 30, 800, palette.mint);
  drawText(
    context,
    pageLabel.toUpperCase(),
    pageWidth - pageMargin,
    66,
    17,
    700,
    palette.muted,
    "right",
  );
  drawText(
    context,
    report.campaignName,
    pageWidth - pageMargin,
    96,
    19,
    600,
    palette.text,
    "right",
  );
  context.strokeStyle = palette.line;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(pageMargin, 122);
  context.lineTo(pageWidth - pageMargin, 122);
  context.stroke();
}

function drawReadinessCard(
  context: CanvasRenderingContext2D,
  report: CreativeHandoffReport,
  x: number,
  y: number,
  width: number,
): number {
  const height = 190;
  drawPanel(context, x, y, width, height, palette.cardSoft);
  const percentage = Math.round(
    (report.score.total / Math.max(1, report.score.maxScore)) * 100,
  );
  drawText(context, `${percentage}%`, x + 28, y + 75, 56, 800, palette.mint);
  drawText(context, "creative readiness", x + 30, y + 112, 20, 600, palette.muted);
  drawText(
    context,
    report.compliance.label,
    x + width - 28,
    y + 62,
    24,
    800,
    report.compliance.label === "Ready" ? palette.mint : palette.warning,
    "right",
  );
  drawText(
    context,
    `${report.compliance.passed}/${report.compliance.total} checks passed`,
    x + width - 28,
    y + 98,
    18,
    500,
    palette.muted,
    "right",
  );
  drawText(
    context,
    report.testCell?.id ?? "Approved candidate",
    x + 28,
    y + 158,
    18,
    700,
    palette.text,
  );
  return y + height;
}

function drawCoverSection(
  context: CanvasRenderingContext2D,
  label: string,
  content: string,
  x: number,
  y: number,
  width: number,
  maximumLines: number,
): number {
  drawText(context, label.toUpperCase(), x, y + 20, 17, 800, palette.mint);
  const lines = wrapText(context, content, width, 26, 600).slice(0, maximumLines);
  drawLines(context, lines, x, y + 60, 36, palette.text, 26, 600);
  return y + 60 + lines.length * 36;
}

function drawDetailSection(
  context: CanvasRenderingContext2D,
  title: string,
  content: string,
  y: number,
): number {
  const width = pageWidth - pageMargin * 2;
  const lines = wrapText(context, content, width - 56, 24, 500);
  const height = 72 + lines.length * 34 + 28;
  drawPanel(context, pageMargin, y, width, height);
  drawText(
    context,
    title.toUpperCase(),
    pageMargin + 28,
    y + 40,
    17,
    800,
    palette.mint,
  );
  drawLines(
    context,
    lines,
    pageMargin + 28,
    y + 82,
    34,
    palette.text,
    24,
    500,
  );
  return y + height + 18;
}

function measureSectionHeight(
  context: CanvasRenderingContext2D,
  content: string,
  width: number,
): number {
  return 72 + wrapText(context, content, width - 56, 24, 500).length * 34 + 46;
}

function drawApprovalFooter(
  context: CanvasRenderingContext2D,
  report: CreativeHandoffReport,
  pageNumber: number,
) {
  const y = pageHeight - 80;
  context.strokeStyle = palette.line;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(pageMargin, y - 28);
  context.lineTo(pageWidth - pageMargin, y - 28);
  context.stroke();
  drawText(
    context,
    `APPROVED · ${report.approvalLabel}`,
    pageMargin,
    y,
    16,
    800,
    palette.mint,
  );
  drawText(
    context,
    `${report.variant.channel} / ${report.variant.market} · Page ${pageNumber}`,
    pageWidth - pageMargin,
    y,
    16,
    600,
    palette.muted,
    "right",
  );
}

function drawTag(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
): number {
  setCanvasFont(context, 18, 700);
  const width = Math.min(310, context.measureText(value).width + 34);
  drawRoundedRectangle(context, x, y, width, 42, 12, palette.cardSoft, palette.line);
  drawText(context, value, x + 17, y + 27, 18, 700, palette.text);
  return width;
}

function drawPanel(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = palette.card,
) {
  drawRoundedRectangle(context, x, y, width, height, 18, fill, palette.line);
}

function drawRoundedRectangle(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fillStyle = fill;
  context.fill();

  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawImageContained(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const scale = Math.min(width / imageWidth, height / imageHeight);
  const renderWidth = imageWidth * scale;
  const renderHeight = imageHeight * scale;
  const renderX = x + (width - renderWidth) / 2;
  const renderY = y + (height - renderHeight) / 2;

  context.fillStyle = "#04090d";
  context.fillRect(x, y, width, height);
  context.drawImage(image, renderX, renderY, renderWidth, renderHeight);
}

function drawPageBackground(context: CanvasRenderingContext2D) {
  context.fillStyle = palette.background;
  context.fillRect(0, 0, pageWidth, pageHeight);
}

function drawText(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  color: string,
  align: CanvasTextAlign = "left",
) {
  setCanvasFont(context, size, weight);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = "alphabetic";
  context.fillText(value, x, y);
}

function drawLines(
  context: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
  color: string,
  size: number,
  weight: number,
) {
  lines.forEach((line, index) => {
    drawText(context, line, x, y + index * lineHeight, size, weight, color);
  });
}

function wrapText(
  context: CanvasRenderingContext2D,
  value: string,
  maximumWidth: number,
  size: number,
  weight: number,
): string[] {
  setCanvasFont(context, size, weight);
  return value.split(/\r?\n/).flatMap((paragraph) => {
    if (!paragraph.trim()) {
      return [""];
    }

    const words = paragraph.trim().split(/\s+/);
    const lines: string[] = [];
    let currentLine = "";

    words.forEach((word) => {
      const candidate = currentLine ? `${currentLine} ${word}` : word;

      if (context.measureText(candidate).width <= maximumWidth) {
        currentLine = candidate;
        return;
      }

      if (currentLine) {
        lines.push(currentLine);
      }

      if (context.measureText(word).width <= maximumWidth) {
        currentLine = word;
        return;
      }

      const pieces = breakLongToken(context, word, maximumWidth);
      lines.push(...pieces.slice(0, -1));
      currentLine = pieces.at(-1) ?? "";
    });

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  });
}

function breakLongToken(
  context: CanvasRenderingContext2D,
  value: string,
  maximumWidth: number,
): string[] {
  const pieces: string[] = [];
  let current = "";

  Array.from(value).forEach((character) => {
    const candidate = `${current}${character}`;

    if (current && context.measureText(candidate).width > maximumWidth) {
      pieces.push(current);
      current = character;
      return;
    }

    current = candidate;
  });

  if (current) {
    pieces.push(current);
  }

  return pieces;
}

function setCanvasFont(
  context: CanvasRenderingContext2D,
  size: number,
  weight: number,
) {
  context.font = `${weight} ${size}px Inter, "Segoe UI", "Noto Sans Thai", Arial, sans-serif`;
}

function createReportCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  return canvas;
}

function getReportContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("The browser could not prepare the creative handoff document.");
  }

  return context;
}

function loadReportImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("The approved layout preview could not be added to the PDF."));
    image.src = dataUrl;
  });
}

function formatExportDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function toFileSegment(value: string): string {
  const withoutControlCharacters = Array.from(value, (character) =>
    character.charCodeAt(0) < 32 ? "-" : character,
  ).join("");
  const normalized = withoutControlCharacters
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return normalized || "creative";
}
