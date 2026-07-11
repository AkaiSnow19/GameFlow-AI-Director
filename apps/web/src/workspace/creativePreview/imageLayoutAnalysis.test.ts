import { describe, expect, it, vi } from "vitest";
import {
  createCompactVisionImageDataUrl,
  fitNormalizedCropBox,
  recommendTextLayoutFromZones,
} from "./imageLayoutAnalysis";

describe("recommendTextLayoutFromZones", () => {
  it("chooses the calm high-contrast zone for text placement", () => {
    const analysis = recommendTextLayoutFromZones([
      { placement: "top", luminance: 122, detail: 42 },
      { placement: "bottom", luminance: 28, detail: 6 },
      { placement: "left", luminance: 138, detail: 60 },
      { placement: "right", luminance: 170, detail: 44 },
    ]);

    expect(analysis.recommendedPlacement).toBe("bottom");
    expect(analysis.textTone).toBe("light");
    expect(analysis.confidence).toBe("high");
  });

  it("uses dark text when the best area is bright", () => {
    const analysis = recommendTextLayoutFromZones([
      { placement: "top", luminance: 232, detail: 8 },
      { placement: "bottom", luminance: 78, detail: 48 },
      { placement: "left", luminance: 142, detail: 20 },
      { placement: "right", luminance: 125, detail: 18 },
    ]);

    expect(analysis.recommendedPlacement).toBe("top");
    expect(analysis.textTone).toBe("dark");
  });

  it("falls back to bottom placement when there are no zones", () => {
    const analysis = recommendTextLayoutFromZones([]);

    expect(analysis.recommendedPlacement).toBe("bottom");
    expect(analysis.confidence).toBe("low");
  });
});

describe("fitNormalizedCropBox", () => {
  it("creates an exact 9:16 crop in normalized landscape-source coordinates", () => {
    const crop = fitNormalizedCropBox({
      cropBox: { x: 0.2, y: 0, width: 0.5, height: 1 },
      sourceHeight: 1080,
      sourceWidth: 1920,
      subjectBox: { x: 0.34, y: 0.16, width: 0.2, height: 0.72 },
      targetHeight: 1920,
      targetWidth: 1080,
    });

    const sourcePixelAspect =
      (crop.width * 1920) / (crop.height * 1080);

    expect(sourcePixelAspect).toBeCloseTo(9 / 16, 4);
    expect(crop.x).toBeLessThanOrEqual(0.34);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(0.54);
  });

  it("keeps a subject near the edge inside a square crop when possible", () => {
    const crop = fitNormalizedCropBox({
      cropBox: { x: 0.6, y: 0.1, width: 0.35, height: 0.8 },
      sourceHeight: 1200,
      sourceWidth: 1600,
      subjectBox: { x: 0.68, y: 0.2, width: 0.2, height: 0.62 },
      targetHeight: 1080,
      targetWidth: 1080,
    });

    expect((crop.width * 1600) / (crop.height * 1200)).toBeCloseTo(1, 4);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(0.88);
    expect(crop.y).toBeLessThanOrEqual(0.2);
  });

  it("prioritizes the character's upper body when a landscape crop cannot fit the full silhouette", () => {
    const crop = fitNormalizedCropBox({
      cropBox: { x: 0, y: 0, width: 1, height: 1 },
      sourceHeight: 1600,
      sourceWidth: 1000,
      subjectBox: { x: 0.26, y: 0.16, width: 0.5, height: 0.72 },
      targetHeight: 1080,
      targetWidth: 1920,
    });

    const faceAndChestY = 0.16 + 0.72 * 0.22;

    expect((crop.width * 1000) / (crop.height * 1600)).toBeCloseTo(16 / 9, 4);
    expect(crop.y).toBeLessThanOrEqual(faceAndChestY);
    expect(crop.y + crop.height).toBeGreaterThan(faceAndChestY);
    expect(crop.y).toBeLessThan(0.25);
    expect(crop.y + crop.height).toBeLessThan(0.88);
  });

  it("uses Mira's detected face and upper body as the hard anchor for a wide crop", () => {
    const focalBox = { x: 0.66, y: 0.18, width: 0.16, height: 0.2 };
    const crop = fitNormalizedCropBox({
      cropBox: { x: 0, y: 0, width: 1, height: 1 },
      focalBox,
      sourceHeight: 1600,
      sourceWidth: 1000,
      subjectBox: { x: 0.45, y: 0.16, width: 0.48, height: 0.76 },
      targetHeight: 1080,
      targetWidth: 1920,
    });

    expect(crop.x).toBeLessThanOrEqual(focalBox.x);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(
      focalBox.x + focalBox.width,
    );
    expect(crop.y).toBeLessThanOrEqual(focalBox.y);
    expect(crop.y + crop.height).toBeGreaterThanOrEqual(
      focalBox.y + focalBox.height,
    );
  });
});

describe("createCompactVisionImageDataUrl", () => {
  it("re-encodes imported images as JPEG for the local vision model", async () => {
    class FakeImage {
      height = 480;
      naturalHeight = 480;
      naturalWidth = 640;
      onerror: (() => void) | null = null;
      onload: (() => void) | null = null;
      width = 640;

      set src(_value: string) {
        this.onload?.();
      }
    }

    const context = {
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      getContext: vi.fn(() => context),
      height: 0,
      toDataURL: vi.fn(() => "data:image/jpeg;base64,vision-ready"),
      width: 0,
    } as unknown as HTMLCanvasElement;
    const createElement = vi
      .spyOn(document, "createElement")
      .mockReturnValue(canvas);

    vi.stubGlobal("Image", FakeImage);

    try {
      await expect(
        createCompactVisionImageDataUrl("data:image/png;base64,source"),
      ).resolves.toBe("data:image/jpeg;base64,vision-ready");
      expect(canvas.width).toBe(640);
      expect(canvas.height).toBe(480);
      expect(context.drawImage).toHaveBeenCalledWith(
        expect.any(FakeImage),
        0,
        0,
        640,
        480,
      );
    } finally {
      createElement.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
