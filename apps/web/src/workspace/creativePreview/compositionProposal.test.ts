import { describe, expect, it } from "vitest";
import {
  adaptMiraVisionAnalysisForLayout,
  createCompositionProposal,
  createLocalFallbackCompositionAnalysis,
  createMiraVisionCompositionProposal,
  getCharacterAwareTextPlacement,
} from "./compositionProposal";

const miraVisionAnalysis = {
  summary: "The action hero is on the left, leaving clear copy space on the right.",
  confidence: "high" as const,
  recommendedPlacement: "right" as const,
  textTone: "light" as const,
  subjectBox: { x: 0.08, y: 0.16, width: 0.42, height: 0.68 },
  focalBox: { x: 0.17, y: 0.17, width: 0.2, height: 0.23 },
  cropBox: { x: 0, y: 0, width: 1, height: 1 },
  headlineSafeBox: { x: 0.61, y: 0.24, width: 0.29, height: 0.21 },
  ctaSafeBox: { x: 0.65, y: 0.56, width: 0.23, height: 0.08 },
  logoSafeBox: { x: 0.05, y: 0.05, width: 0.2, height: 0.08 },
  metaSafeBox: { x: 0.6, y: 0.9, width: 0.32, height: 0.05 },
  safetyNotes: ["Keep UI-safe margins clear."],
};

describe("createCompositionProposal", () => {
  it("turns local image analysis into editable safe-area boxes", () => {
    const proposal = createCompositionProposal({
      confidence: "high",
      recommendedPlacement: "right",
      summary: "Right has the cleanest readable area.",
      textTone: "light",
      zones: [],
    });

    expect(proposal).toMatchObject({
      confidence: "high",
      recommendedPlacement: "right",
      textTone: "light",
      headlineSafeBox: { x: 0.63, y: 0.3 },
      ctaSafeBox: { x: 0.65, y: 0.56 },
    });
  });

  it("uses a transparent lower-safe-area fallback before image analysis finishes", () => {
    const proposal = createCompositionProposal(null);

    expect(proposal.confidence).toBe("low");
    expect(proposal.recommendedPlacement).toBe("bottom");
    expect(proposal.headlineSafeBox.y).toBe(0.67);
  });

  it("creates a complete editable composition when vision is unavailable", () => {
    const fallback = createLocalFallbackCompositionAnalysis({
      confidence: "high",
      recommendedPlacement: "right",
      summary: "Right has the cleanest readable area.",
      textTone: "light",
      zones: [],
    });

    expect(fallback.recommendedPlacement).toBe("right");
    expect(fallback.focalBox).toBeDefined();
    expect(fallback.headlineSafeBox.width).toBeGreaterThan(0);
    expect(fallback.ctaSafeBox.width).toBeGreaterThan(0);
    expect(fallback.safetyNotes[0]).toContain("fallback");
  });

  it("keeps a validated Mira vision proposal distinct from the local fallback", () => {
    const proposal = createMiraVisionCompositionProposal({
      summary: "The hero occupies the left half, leaving a clean right-side message zone.",
      confidence: "high",
      recommendedPlacement: "right",
      textTone: "light",
      subjectBox: { x: 0.1, y: 0.16, width: 0.44, height: 0.68 },
      cropBox: { x: 0.08, y: 0, width: 0.84, height: 1 },
      headlineSafeBox: { x: 0.62, y: 0.28, width: 0.3, height: 0.2 },
      ctaSafeBox: { x: 0.65, y: 0.58, width: 0.24, height: 0.08 },
      logoSafeBox: { x: 0.06, y: 0.05, width: 0.2, height: 0.08 },
      metaSafeBox: { x: 0.62, y: 0.9, width: 0.32, height: 0.05 },
      safetyNotes: [],
    });

    expect(proposal.source).toBe("mira-vision");
    expect(proposal.subjectBox.width).toBe(0.44);
    expect(proposal.headlineSafeBox.x).toBe(0.62);
  });

  it("places responsive copy opposite the cropped character", () => {
    expect(
      getCharacterAwareTextPlacement(
        { x: 0.08, y: 0.18, width: 0.34, height: 0.68 },
        { x: 0, y: 0, width: 1, height: 1 },
        "1:1",
      ),
    ).toBe("right");

    expect(
      getCharacterAwareTextPlacement(
        { x: 0.58, y: 0.18, width: 0.34, height: 0.68 },
        { x: 0, y: 0, width: 1, height: 1 },
        "16:9",
      ),
    ).toBe("left");
  });

  it("uses an edge copy region for a wide central subject in square format", () => {
    expect(
      getCharacterAwareTextPlacement(
        { x: 0.18, y: 0.12, width: 0.7, height: 0.76 },
        { x: 0, y: 0, width: 1, height: 1 },
        "1:1",
      ),
    ).toBe("left");
  });

  it("keeps inspected copy boxes and relocates a peripheral mark near the face buffer", () => {
    const proposal = adaptMiraVisionAnalysisForLayout(
      miraVisionAnalysis,
      { x: 0, y: 0, width: 1, height: 1 },
      "9:16",
      true,
    );

    expect(proposal.cropBox).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(proposal.headlineSafeBox).toEqual(
      miraVisionAnalysis.headlineSafeBox,
    );
    expect(proposal.ctaSafeBox).toEqual(miraVisionAnalysis.ctaSafeBox);
    expect(proposal.logoSafeBox.x).toBeGreaterThan(0.7);
    expect(proposal.metaSafeBox).toEqual(miraVisionAnalysis.metaSafeBox);
    expect(proposal.safetyNotes).toEqual(["Keep UI-safe margins clear."]);
  });

  it("derives a compact right-side layout for a wide crop instead of reusing portrait boxes", () => {
    const proposal = adaptMiraVisionAnalysisForLayout(
      miraVisionAnalysis,
      { x: 0, y: 0.1, width: 1, height: 0.35 },
      "16:9",
      false,
    );

    expect(proposal.recommendedPlacement).toBe("right");
    expect(proposal.cropBox).toEqual({ x: 0, y: 0.1, width: 1, height: 0.35 });
    expect(proposal.headlineSafeBox).toMatchObject({
      y: 0.18,
      width: 0.26,
      height: 0.22,
    });
    expect(proposal.headlineSafeBox.x).toBeCloseTo(0.68, 5);
    expect(proposal.ctaSafeBox).toMatchObject({
      y: 0.43,
      width: 0.22,
      height: 0.08,
    });
    expect(proposal.ctaSafeBox.x).toBeCloseTo(0.7, 5);
    expect(proposal.logoSafeBox).toEqual({
      x: 0.06,
      y: 0.06,
      width: 0.18,
      height: 0.09,
    });
    expect(proposal.metaSafeBox).toEqual({
      x: 0.7,
      y: 0.9,
      width: 0.24,
      height: 0.05,
    });
  });

  it("repairs model boxes that cover the detected face or overlap each other", () => {
    const proposal = adaptMiraVisionAnalysisForLayout(
      {
        ...miraVisionAnalysis,
        subjectBox: { x: 0.32, y: 0.28, width: 0.36, height: 0.66 },
        focalBox: { x: 0.42, y: 0.29, width: 0.16, height: 0.2 },
        headlineSafeBox: { x: 0.35, y: 0.25, width: 0.3, height: 0.24 },
        ctaSafeBox: { x: 0.4, y: 0.37, width: 0.24, height: 0.1 },
      },
      { x: 0, y: 0, width: 1, height: 1 },
      "9:16",
      true,
    );

    expect(proposal.focalBox).toBeDefined();
    expect(intersectionArea(proposal.headlineSafeBox, proposal.focalBox!)).toBe(0);
    expect(intersectionArea(proposal.ctaSafeBox, proposal.focalBox!)).toBe(0);
    expect(intersectionArea(proposal.headlineSafeBox, proposal.ctaSafeBox)).toBe(0);
  });
});

function intersectionArea(
  left: { x: number; y: number; width: number; height: number },
  right: { x: number; y: number; width: number; height: number },
): number {
  return (
    Math.max(
      0,
      Math.min(left.x + left.width, right.x + right.width) -
        Math.max(left.x, right.x),
    ) *
    Math.max(
      0,
      Math.min(left.y + left.height, right.y + right.height) -
        Math.max(left.y, right.y),
    )
  );
}
