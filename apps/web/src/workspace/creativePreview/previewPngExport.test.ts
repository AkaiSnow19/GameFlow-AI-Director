import { describe, expect, it } from "vitest";
import {
  calculateObjectFitDrawRect,
  calculateNormalizedCropSourceRect,
  calculatePreviewTextFit,
  createPreviewLayoutBoxes,
  getPreviewHeadlineFitOptions,
  toPreviewNormalizedBox,
  waitForPreviewFonts,
  wrapTextForPreviewExport,
} from "./previewPngExport";

describe("calculateObjectFitDrawRect", () => {
  it("covers a portrait frame with centered landscape art", () => {
    const rect = calculateObjectFitDrawRect({
      containerHeight: 1920,
      containerWidth: 1080,
      fit: "cover",
      imageHeight: 1080,
      imageWidth: 1920,
      objectPosition: "50% 50%",
    });

    expect(rect.height).toBe(1920);
    expect(rect.width).toBeCloseTo(3413.33, 1);
    expect(rect.x).toBeCloseTo(-1166.67, 1);
    expect(rect.y).toBe(0);
  });

  it("contains full art inside a square frame", () => {
    const rect = calculateObjectFitDrawRect({
      containerHeight: 1080,
      containerWidth: 1080,
      fit: "contain",
      imageHeight: 720,
      imageWidth: 1440,
      objectPosition: "50% 50%",
    });

    expect(rect.width).toBe(1080);
    expect(rect.height).toBe(540);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(270);
  });

  it("uses object-position percentages for focal control", () => {
    const rect = calculateObjectFitDrawRect({
      containerHeight: 1080,
      containerWidth: 1080,
      fit: "cover",
      imageHeight: 1080,
      imageWidth: 2160,
      objectPosition: "25% 50%",
    });

    expect(rect.width).toBe(2160);
    expect(rect.x).toBe(-270);
    expect(rect.y).toBe(0);
  });
});

describe("calculateNormalizedCropSourceRect", () => {
  it("maps a normalized Mira crop to source-image pixels", () => {
    const rect = calculateNormalizedCropSourceRect(
      { x: 0.25, y: 0.1, width: 0.4, height: 0.8 },
      2000,
      1000,
    );

    expect(rect).toEqual({ x: 500, y: 100, width: 800, height: 800 });
  });

  it("clamps model crop coordinates to the source bounds", () => {
    const rect = calculateNormalizedCropSourceRect(
      { x: 0.8, y: 0.9, width: 0.5, height: 0.4 },
      1000,
      1000,
    );

    expect(rect).toEqual({ x: 500, y: 600, width: 500, height: 400 });
  });
});

describe("waitForPreviewFonts", () => {
  it("waits for configured preview font families when a font loader is available", async () => {
    const loadedFonts: string[] = [];
    const fonts = {
      ready: Promise.resolve(),
      load: async (font: string) => {
        loadedFonts.push(font);
      },
    };

    await waitForPreviewFonts(fonts);

    expect(loadedFonts).toEqual([
      "800 16px Inter",
      "900 16px Inter",
      "900 16px Impact",
      '900 16px "Arial Black"',
      "900 16px Georgia",
    ]);
  });

  it("does not fail export preparation when a font load rejects", async () => {
    await expect(
      waitForPreviewFonts({
        ready: Promise.resolve(),
        load: async () => {
          throw new Error("Missing local font");
        },
      }),
    ).resolves.toBeUndefined();
  });
});

describe("createPreviewLayoutBoxes", () => {
  it("creates bounded boxes for every preset", () => {
    const size = { height: 1080, width: 1920 };

    const balanced = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      layoutId: "16:9",
      placement: "right",
      size,
    });
    const boldLower = createPreviewLayoutBoxes({
      boxPreset: "bold-lower",
      layoutId: "16:9",
      placement: "right",
      size,
    });
    const compactSide = createPreviewLayoutBoxes({
      boxPreset: "compact-side",
      layoutId: "16:9",
      placement: "right",
      size,
    });

    for (const boxes of [balanced, boldLower, compactSide]) {
      const panelLeft =
        boxes.copyPanel.align === "right"
          ? boxes.copyPanel.x - boxes.copyPanel.width
          : boxes.copyPanel.align === "center"
            ? boxes.copyPanel.x - boxes.copyPanel.width / 2
            : boxes.copyPanel.x;

      expect(panelLeft).toBeGreaterThanOrEqual(0);
      expect(boxes.copyPanel.y).toBeGreaterThan(0);
      expect(boxes.copyPanel.width).toBeGreaterThan(0);
      expect(boxes.copyPanel.height).toBeGreaterThan(0);
      expect(panelLeft + boxes.copyPanel.width).toBeLessThanOrEqual(size.width);
      expect(boxes.headline.y).toBeGreaterThan(boxes.eyebrow.y);
      expect(boxes.subline.y).toBeGreaterThan(boxes.headline.y);
      expect(boxes.cta.y + boxes.cta.height).toBeLessThanOrEqual(
        boxes.copyPanel.y + boxes.copyPanel.height,
      );
    }

    expect(boldLower.copyPanel.width).toBeGreaterThan(balanced.copyPanel.width);
    expect(compactSide.copyPanel.width).toBeLessThan(balanced.copyPanel.width);
  });

  it("applies element-level composition overrides", () => {
    const size = { height: 1080, width: 1920 };
    const automatic = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      layoutId: "16:9",
      placement: "right",
      size,
    });
    const adjusted = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      compositionOverrides: {
        cta: { visible: false },
        headline: {
          horizontal: "left",
          size: "large",
          vertical: "top",
        },
      },
      layoutId: "16:9",
      placement: "right",
      size,
    });

    expect(adjusted.visibility.cta).toBe(false);
    expect(adjusted.headline.align).toBe("left");
    expect(adjusted.headline.x).toBeCloseTo(size.width * 0.07, 1);
    expect(adjusted.headline.y).toBeCloseTo(size.height * 0.055, 1);
    expect(adjusted.headline.width).toBeGreaterThan(automatic.headline.width);
  });

  it("applies exact normalized composition boxes", () => {
    const size = { height: 1080, width: 1920 };
    const boxes = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      compositionOverrides: {
        cta: {
          box: { height: 0.08, width: 0.2, x: 0.7, y: 0.78 },
        },
        headline: {
          box: { height: 0.18, width: 0.36, x: 0.58, y: 0.34 },
          horizontal: "left",
        },
        logo: {
          box: { height: 0.08, width: 0.28, x: 0.06, y: 0.07 },
        },
      },
      layoutId: "16:9",
      placement: "right",
      size,
    });

    expect(boxes.headline.x).toBeCloseTo(1113.6, 1);
    expect(boxes.headline.y).toBeCloseTo(367.2, 1);
    expect(boxes.headline.width).toBeCloseTo(691.2, 1);
    expect(boxes.headline.height).toBeCloseTo(194.4, 1);

    expect(boxes.cta.x).toBeCloseTo(1344, 1);
    expect(boxes.cta.y).toBeCloseTo(842.4, 1);
    expect(boxes.cta.width).toBeCloseTo(384, 1);
    expect(boxes.cta.height).toBeCloseTo(86.4, 1);

    const normalizedLogoMark = toPreviewNormalizedBox(boxes.logoMark, size);
    expect(normalizedLogoMark.x).toBeCloseTo(0.06, 3);
    expect(normalizedLogoMark.y).toBeCloseTo(0.07, 3);
    expect(boxes.logoText.x + boxes.logoText.width).toBeLessThanOrEqual(
      size.width * 0.34,
    );
  });

  it("clamps exact normalized boxes to the render bounds", () => {
    const size = { height: 1080, width: 1920 };
    const boxes = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      compositionOverrides: {
        cta: {
          box: { height: 0.5, width: 0.5, x: 0.8, y: 0.8 },
        },
      },
      layoutId: "16:9",
      placement: "right",
      size,
    });

    expect(boxes.cta.x + boxes.cta.width).toBeLessThanOrEqual(size.width);
    expect(boxes.cta.y + boxes.cta.height).toBeLessThanOrEqual(size.height);
  });

  it("uses compact upper edge copy regions for square and landscape crops", () => {
    const square = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      layoutId: "1:1",
      placement: "right",
      size: { width: 1080, height: 1080 },
    });
    const landscape = createPreviewLayoutBoxes({
      boxPreset: "balanced",
      layoutId: "16:9",
      placement: "right",
      size: { width: 1920, height: 1080 },
    });

    expect(square.copyPanel.width).toBeCloseTo(1080 * 0.32, 1);
    expect(square.copyPanel.y).toBeCloseTo(1080 * 0.14, 1);
    expect(landscape.copyPanel.width).toBeCloseTo(1920 * 0.3, 1);
    expect(landscape.copyPanel.y).toBeCloseTo(1080 * 0.14, 1);
  });
});

describe("wrapTextForPreviewExport", () => {
  const fakeContext = {
    measureText: (value: string) => ({
      width: value.length * 10,
    }),
  } as CanvasRenderingContext2D;

  it("does not duplicate the word that overflowed the previous line", () => {
    const lines = wrapTextForPreviewExport(
      fakeContext,
      "Stop the scroll with Dark fantasy knight armor",
      120,
      3,
    );

    expect(lines.join(" ")).not.toContain("scroll scroll");
    expect(lines.join(" ")).not.toContain("with with");
  });

  it("adds an ellipsis when copy exceeds the maximum lines", () => {
    const lines = wrapTextForPreviewExport(
      fakeContext,
      "Stop the scroll with Dark fantasy knight armor survives a cursed battle",
      150,
      2,
    );

    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("...")).toBe(true);
  });
});

describe("calculatePreviewTextFit", () => {
  const fakeContext = {
    font: "",
    measureText(value: string) {
      const fontSize = Number.parseFloat(this.font.match(/(\d+)px/)?.[1] ?? "16");

      return {
        width: value.length * fontSize * 0.55,
      };
    },
  } as CanvasRenderingContext2D;

  it("scales text down when the target box is smaller", () => {
    const largeFit = calculatePreviewTextFit({
      box: {
        align: "center",
        height: 180,
        width: 520,
        x: 260,
        y: 0,
      },
      context: fakeContext,
      maxFontSize: 90,
      maxLines: 2,
      minFontSize: 10,
      text: "Stop. Power Up.",
    });
    const smallFit = calculatePreviewTextFit({
      box: {
        align: "center",
        height: 80,
        width: 220,
        x: 110,
        y: 0,
      },
      context: fakeContext,
      maxFontSize: 90,
      maxLines: 2,
      minFontSize: 10,
      text: "Stop. Power Up.",
    });

    expect(smallFit.fontSize).toBeLessThan(largeFit.fontSize);
  });
});

describe("getPreviewHeadlineFitOptions", () => {
  it("keeps a tall, narrow Mira headline box readable instead of oversized", () => {
    const options = getPreviewHeadlineFitOptions(
      {
        align: "left",
        height: 360,
        width: 250,
        x: 0,
        y: 0,
      },
      "action",
    );

    expect(options.maxLines).toBe(3);
    expect(options.maxFontSize).toBeLessThanOrEqual(62.5);
  });

  it("uses two concise lines in a wide headline box", () => {
    const options = getPreviewHeadlineFitOptions(
      {
        align: "left",
        height: 180,
        width: 620,
        x: 0,
        y: 0,
      },
      "clean",
    );

    expect(options.maxLines).toBe(2);
    expect(options.maxFontSize).toBeLessThanOrEqual(75.6);
  });
});
