import type {
  CreativeVariant,
  CreativeVariantComplianceReport,
  CreativeVariantScore,
} from "@gameflow/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCampaignHandoffPdfFileName,
  createCreativeHandoffPdfBlob,
  createCreativeHandoffPdfFileName,
  createCreativeHandoffPngFileName,
  type CreativeHandoffReport,
} from "./creativeHandoffPdf";

const pdfMocks = vi.hoisted(() => ({
  addImage: vi.fn(),
  addPage: vi.fn(),
  output: vi.fn(() => new Blob(["%PDF-1.7"], { type: "application/pdf" })),
  setProperties: vi.fn(),
}));

vi.mock("jspdf", () => ({
  jsPDF: class MockJsPdf {
    addImage = pdfMocks.addImage;
    addPage = pdfMocks.addPage;
    output = pdfMocks.output;
    setProperties = pdfMocks.setProperties;
  },
}));

describe("creative handoff PDF", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("creates clear card-based file names for each approved creative", () => {
    const report = createReport();

    expect(createCreativeHandoffPdfFileName(report)).toBe(
      "gameflow-tiktok-vietnam-challenge-hook-9x16-creative-handoff.pdf",
    );
    expect(createCreativeHandoffPngFileName(report)).toBe(
      "gameflow-tiktok-vietnam-challenge-hook-9x16-approved.png",
    );
    expect(createCampaignHandoffPdfFileName("UA Launch Pack")).toBe(
      "gameflow-ua-launch-pack-approved-creative-handoffs.pdf",
    );
  });

  it("builds a multi-page PDF with the approved layout preview embedded", async () => {
    class FakeImage {
      height = 1920;
      naturalHeight = 1920;
      naturalWidth = 1080;
      onerror: (() => void) | null = null;
      onload: (() => void) | null = null;
      width = 1080;

      set src(_value: string) {
        this.onload?.();
      }
    }

    vi.stubGlobal("Image", FakeImage);
    const blob = await createCreativeHandoffPdfBlob(
      [createReport()],
      createFakeCanvas,
    );

    expect(blob.type).toBe("application/pdf");
    expect(pdfMocks.setProperties).toHaveBeenCalled();
    expect(pdfMocks.addImage.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(pdfMocks.addPage.mock.calls.length).toBe(
      pdfMocks.addImage.mock.calls.length - 1,
    );
  });
});

function createFakeCanvas(): HTMLCanvasElement {
  const context = {
    beginPath: vi.fn(),
    drawImage: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: "",
    fillText: vi.fn(),
    font: "",
    lineTo: vi.fn(),
    lineWidth: 0,
    measureText: vi.fn((value: string) => ({ width: value.length * 12 })),
    moveTo: vi.fn(),
    roundRect: vi.fn(),
    stroke: vi.fn(),
    strokeStyle: "",
    textAlign: "left",
    textBaseline: "alphabetic",
  } as unknown as CanvasRenderingContext2D;

  return {
    getContext: vi.fn(() => context),
    height: 0,
    toDataURL: vi.fn(() => "data:image/jpeg;base64,report-page"),
    width: 0,
  } as unknown as HTMLCanvasElement;
}

function createReport(): CreativeHandoffReport {
  return {
    approvalLabel: "July 11, 2026",
    campaignName: "UA Launch Pack",
    compliance: createCompliance(),
    exportedAt: "2026-07-11T10:00:00.000Z",
    layout: {
      id: "9:16",
      name: "Vertical",
      placement: "TikTok / Reels / Shorts",
    },
    miraRationale: "Strong channel fit and a clear first-second hook.",
    packName: "Approved pack",
    previewDataUrl: "data:image/png;base64,approved-layout",
    projectName: "GameFlow demo",
    score: createScore(),
    testCell: {
      id: "Cell A",
      kpiFocus: "CTR",
      productionNote: "Prepare the localized layout.",
      rank: 1,
      role: "Lead candidate",
    },
    variant: createVariant(),
  };
}

function createVariant(): CreativeVariant {
  return {
    abHypothesis: "The challenge hook should improve first-look engagement.",
    angle: "challenge hook",
    channel: "TikTok",
    comfyPromptDirection: "Create a polished arcade action key visual.",
    conceptBrief: "Keep the hero readable against the battlefield.",
    constraintsChecklist: ["Protect the hero identity"],
    cta: "Play now",
    formatNotes: "Use a mobile-first frame.",
    hook: "Can you survive?",
    localizationNotes: "Keep the CTA concise.",
    market: "Vietnam",
    marketNotes: "Localize for Vietnam.",
    name: "Challenge Hook",
    onScreenText: ["Can you survive?"],
    primaryCopy: "Arcade action returns with modern firepower.",
    renderDirection: "Use a clean action frame.",
    shotList: ["Open on the hero", "Reveal the CTA"],
  };
}

function createScore(): CreativeVariantScore {
  return {
    dimensions: [
      { id: "hook", label: "Hook", maxScore: 25, note: "Clear", score: 22 },
    ],
    label: "Strong",
    maxScore: 105,
    rationale: "Strong candidate.",
    total: 96,
  };
}

function createCompliance(): CreativeVariantComplianceReport {
  return {
    checks: [
      {
        id: "target",
        label: "Target match",
        note: "Matches the brief.",
        status: "pass",
      },
    ],
    label: "Ready",
    passed: 7,
    total: 7,
  };
}
