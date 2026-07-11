import type { ImageTextPlacement, ImageTextTone } from "./imageLayoutAnalysis";

export type PreviewPngLayoutId = "9:16" | "4:5" | "1:1" | "16:9";
export type PreviewPngBackgroundFit = "cover" | "contain";
export type PreviewPngBoxPreset = "balanced" | "bold-lower" | "compact-side";
export type PreviewPngCopyBackingStyle =
  | "bottom-banner"
  | "none"
  | "soft-gradient"
  | "text-plate";
export type PreviewPngCompositionElement =
  | "logo"
  | "headline"
  | "subline"
  | "cta"
  | "meta";
export type PreviewPngElementHorizontal = "left" | "center" | "right";
export type PreviewPngElementSize = "small" | "medium" | "large";
export type PreviewPngElementVertical = "top" | "middle" | "bottom";
export type PreviewPngTextStyle = "action" | "fantasy" | "clean";

export type PreviewPngNormalizedBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PreviewPngLayout = {
  id: PreviewPngLayoutId;
  name: string;
};

export type PreviewPngBackground = {
  dataUrl: string;
};

export type PreviewPngBrandLogo = {
  dataUrl: string;
};

export type PreviewPngCopy = {
  eyebrow: string;
  headline: string;
  subline: string;
  cta: string;
  market: string;
  channel: string;
};

export type PreviewPngRenderOptions = {
  background: PreviewPngBackground | undefined;
  backgroundCrop?: PreviewPngNormalizedBox;
  backgroundFit: PreviewPngBackgroundFit;
  brandLogo?: PreviewPngBrandLogo;
  boxPreset: PreviewPngBoxPreset;
  compositionOverrides?: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewPngCopyBackingStyle;
  imageFocus: string;
  layout: PreviewPngLayout;
  copy: PreviewPngCopy;
  textPlacement: ImageTextPlacement;
  textStyle: PreviewPngTextStyle;
  textTone: ImageTextTone;
};

export type PreviewPngCompositionOverride = {
  box?: PreviewPngNormalizedBox;
  horizontal?: PreviewPngElementHorizontal;
  size?: PreviewPngElementSize;
  vertical?: PreviewPngElementVertical;
  visible?: boolean;
};

export type PreviewPngCompositionOverrides = Partial<
  Record<PreviewPngCompositionElement, PreviewPngCompositionOverride>
>;

export type ObjectFitDrawRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type RenderSize = {
  width: number;
  height: number;
};

type TextBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  align: CanvasTextAlign;
};

export type PreviewPngTextBox = TextBox;

type LayoutBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PreviewPngLayoutBox = LayoutBox;

type LayoutBoxes = {
  copyPanel: TextBox;
  cta: LayoutBox;
  eyebrow: TextBox;
  headline: TextBox;
  logoMark: LayoutBox;
  logoText: TextBox;
  meta: TextBox;
  subline: TextBox;
  visibility: Record<PreviewPngCompositionElement, boolean>;
};

export type PreviewPngLayoutBoxes = LayoutBoxes;

type TextPalette = {
  backing: string;
  backingAlpha: number;
  body: string;
  ctaFill: string;
  ctaStroke: string;
  ctaText: string;
  eyebrow: string;
  shadow: string;
  stroke: string;
  title: string;
};

type FittedText = {
  fontSize: number;
  lineHeight: number;
  lines: string[];
};

export type PreviewPngFittedText = FittedText;

type PreviewFontLoader = {
  load?: (font: string, text?: string) => Promise<unknown>;
  ready?: Promise<unknown>;
};

const exportSizes: Record<PreviewPngLayoutId, RenderSize> = {
  "9:16": { width: 1080, height: 1920 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};

export function getPreviewLayoutRenderSize(
  layoutId: PreviewPngLayoutId,
): RenderSize {
  return exportSizes[layoutId];
}

export function toPreviewNormalizedBox(
  box: PreviewPngLayoutBox | PreviewPngTextBox,
  size: RenderSize,
): PreviewPngNormalizedBox {
  const rect = "align" in box ? getAnchoredRect(box) : box;

  return {
    height: rect.height / size.height,
    width: rect.width / size.width,
    x: rect.x / size.width,
    y: rect.y / size.height,
  };
}

export async function exportCreativePreviewPng(
  options: PreviewPngRenderOptions,
): Promise<string> {
  await waitForPreviewFonts();

  const size = exportSizes[options.layout.id];
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("The browser could not create an image export canvas.");
  }

  drawBaseBackground(context, size);

  if (options.background) {
    const image = await loadImage(options.background.dataUrl);
    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;

    if (options.backgroundCrop) {
      const crop = calculateNormalizedCropSourceRect(
        options.backgroundCrop,
        imageWidth,
        imageHeight,
      );
      context.drawImage(
        image,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        size.width,
        size.height,
      );
    } else {
      const rect = calculateObjectFitDrawRect({
        containerHeight: size.height,
        containerWidth: size.width,
        fit: options.backgroundFit,
        imageHeight,
        imageWidth,
        objectPosition: options.imageFocus,
      });

      context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    }
  } else {
    drawPlaceholderArt(context, size);
  }

  const boxes = createLayoutBoxes(
    size,
    options.layout.id,
    options.textPlacement,
    options.boxPreset,
    options.compositionOverrides,
  );

  if (options.copyBackingStyle !== "none") {
    drawReadabilityOverlay(context, size, options.textPlacement);
  }
  await drawBrand(context, boxes, options.textStyle, options.brandLogo);
  drawCopy(context, options, boxes, size);
  if (boxes.visibility.meta) {
    drawMeta(context, options.copy, boxes.meta);
  }

  return canvas.toDataURL("image/png");
}

export function calculateNormalizedCropSourceRect(
  box: PreviewPngNormalizedBox,
  imageWidth: number,
  imageHeight: number,
): ObjectFitDrawRect {
  const crop = clampNormalizedBox(box);

  return {
    x: crop.x * imageWidth,
    y: crop.y * imageHeight,
    width: crop.width * imageWidth,
    height: crop.height * imageHeight,
  };
}

function clampNormalizedBox(
  box: PreviewPngNormalizedBox,
): PreviewPngNormalizedBox {
  const width = Math.min(1, Math.max(0.01, box.width));
  const height = Math.min(1, Math.max(0.01, box.height));

  return {
    x: Math.min(1 - width, Math.max(0, box.x)),
    y: Math.min(1 - height, Math.max(0, box.y)),
    width,
    height,
  };
}

export async function waitForPreviewFonts(
  fonts: PreviewFontLoader | undefined = getDocumentFonts(),
): Promise<void> {
  if (!fonts) {
    return;
  }

  const loadRequests = getPreviewFontLoadRequests().map((font) =>
    fonts.load?.(font).catch(() => undefined),
  );

  await Promise.allSettled([
    ...(fonts.ready ? [fonts.ready] : []),
    ...loadRequests,
  ]);
}

export function calculateObjectFitDrawRect({
  containerHeight,
  containerWidth,
  fit,
  imageHeight,
  imageWidth,
  objectPosition,
}: {
  containerHeight: number;
  containerWidth: number;
  fit: PreviewPngBackgroundFit;
  imageHeight: number;
  imageWidth: number;
  objectPosition: string;
}): ObjectFitDrawRect {
  const scale =
    fit === "cover"
      ? Math.max(containerWidth / imageWidth, containerHeight / imageHeight)
      : Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const [positionX, positionY] = parseObjectPosition(objectPosition);

  return {
    x: (containerWidth - width) * positionX,
    y: (containerHeight - height) * positionY,
    width,
    height,
  };
}

export function createPreviewLayoutBoxes({
  boxPreset,
  compositionOverrides,
  layoutId,
  placement,
  size,
}: {
  boxPreset: PreviewPngBoxPreset;
  compositionOverrides?: PreviewPngCompositionOverrides;
  layoutId: PreviewPngLayoutId;
  placement: ImageTextPlacement;
  size: RenderSize;
}): PreviewPngLayoutBoxes {
  return createLayoutBoxes(
    size,
    layoutId,
    placement,
    boxPreset,
    compositionOverrides,
  );
}

export function calculatePreviewTextFit({
  box,
  context,
  fontFamily = "Inter, Arial, sans-serif",
  fontWeight = 900,
  lineHeightRatio = 1.1,
  maxFontSize,
  maxLines,
  minFontSize,
  text,
}: {
  box: PreviewPngTextBox;
  context: CanvasRenderingContext2D;
  fontFamily?: string;
  fontWeight?: number;
  lineHeightRatio?: number;
  maxFontSize: number;
  maxLines: number;
  minFontSize: number;
  text: string;
}): PreviewPngFittedText {
  return fitTextToBox(context, text, box, {
    fontFamily,
    fontWeight,
    lineHeightRatio,
    maxFontSize,
    maxLines,
    minFontSize,
  });
}

export function getPreviewHeadlineFitOptions(
  box: PreviewPngTextBox,
  style: PreviewPngTextStyle,
): Pick<
  Parameters<typeof calculatePreviewTextFit>[0],
  "maxFontSize" | "maxLines"
> {
  const isTallCopyArea = box.height > box.width * 0.8;
  const maxLines = isTallCopyArea ? 3 : 2;
  const heightCap = box.height * (style === "clean" ? 0.42 : 0.46);
  const widthCap = box.width * (isTallCopyArea ? 0.25 : 0.28);

  return {
    maxFontSize: Math.max(14, Math.min(heightCap, widthCap)),
    maxLines,
  };
}

function parseObjectPosition(objectPosition: string): [number, number] {
  const [x = "50%", y = "50%"] = objectPosition.split(/\s+/);

  return [parsePositionToken(x), parsePositionToken(y)];
}

function parsePositionToken(value: string): number {
  if (value.endsWith("%")) {
    const parsed = Number(value.slice(0, -1));

    return Number.isFinite(parsed) ? parsed / 100 : 0.5;
  }

  return 0.5;
}

function getDocumentFonts(): PreviewFontLoader | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }

  return (document as Document & { fonts?: PreviewFontLoader }).fonts;
}

function getPreviewFontLoadRequests(): string[] {
  return [
    "800 16px Inter",
    "900 16px Inter",
    '900 16px Impact',
    '900 16px "Arial Black"',
    '900 16px Georgia',
  ];
}

function drawBaseBackground(
  context: CanvasRenderingContext2D,
  size: RenderSize,
) {
  const gradient = context.createLinearGradient(0, 0, size.width, size.height);
  gradient.addColorStop(0, "#17202a");
  gradient.addColorStop(0.46, "#141118");
  gradient.addColorStop(1, "#07090d");

  context.fillStyle = gradient;
  context.fillRect(0, 0, size.width, size.height);
}

function drawPlaceholderArt(
  context: CanvasRenderingContext2D,
  size: RenderSize,
) {
  const glow = context.createRadialGradient(
    size.width * 0.68,
    size.height * 0.25,
    0,
    size.width * 0.68,
    size.height * 0.25,
    size.width * 0.5,
  );
  glow.addColorStop(0, "rgba(255, 139, 58, 0.36)");
  glow.addColorStop(1, "rgba(255, 139, 58, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, size.width, size.height);

  context.fillStyle = "rgba(18, 21, 24, 0.78)";
  context.fillRect(size.width * 0.12, size.height * 0.58, size.width * 0.76, size.height * 0.28);
  context.fillStyle = "rgba(255, 210, 120, 0.42)";
  context.fillRect(size.width * 0.48, size.height * 0.23, size.width * 0.18, size.height * 0.52);
}

function drawReadabilityOverlay(
  context: CanvasRenderingContext2D,
  size: RenderSize,
  placement: ImageTextPlacement,
) {
  const gradient =
    placement === "top"
      ? context.createLinearGradient(0, 0, 0, size.height)
      : placement === "left"
        ? context.createLinearGradient(0, 0, size.width, 0)
        : placement === "right"
          ? context.createLinearGradient(size.width, 0, 0, 0)
          : context.createLinearGradient(0, size.height, 0, 0);

  gradient.addColorStop(0, "rgba(0, 0, 0, 0.58)");
  gradient.addColorStop(0.48, "rgba(0, 0, 0, 0.22)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.06)");

  context.fillStyle = gradient;
  context.fillRect(0, 0, size.width, size.height);
}

async function drawBrand(
  context: CanvasRenderingContext2D,
  boxes: LayoutBoxes,
  style: PreviewPngTextStyle,
  brandLogo: PreviewPngBrandLogo | undefined,
) {
  if (!boxes.visibility.logo) {
    return;
  }

  if (brandLogo) {
    await drawBrandLogoImage(context, boxes, brandLogo);
    return;
  }

  const markSize = Math.min(boxes.logoMark.height, boxes.logoMark.width);

  context.fillStyle = "#d5a74d";
  context.fillRect(boxes.logoMark.x, boxes.logoMark.y, markSize, markSize);
  context.fillStyle = "#09100d";
  context.font = `900 ${markSize * 0.38}px Inter, Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(
    "GF",
    boxes.logoMark.x + markSize / 2,
    boxes.logoMark.y + markSize / 2,
  );

  drawFittedText(
    context,
    "GAME LOGO",
    boxes.logoText,
    {
      color: style === "clean" ? "#f7fbff" : "#ffe7b6",
      fontFamily: "Inter, Arial, sans-serif",
      fontWeight: 900,
      maxFontSize: boxes.logoText.height * 0.75,
      maxLines: 1,
      minFontSize: 10,
      shadowBlur: 4,
      shadowColor: "rgba(0,0,0,0.72)",
    },
  );
}

async function drawBrandLogoImage(
  context: CanvasRenderingContext2D,
  boxes: LayoutBoxes,
  brandLogo: PreviewPngBrandLogo,
) {
  const image = await loadImage(brandLogo.dataUrl);
  const logoBox = getLogoGroupRect(boxes.logoMark, boxes.logoText);
  const padding = Math.max(4, Math.min(logoBox.width, logoBox.height) * 0.04);
  const rect = calculateObjectFitDrawRect({
    containerHeight: Math.max(1, logoBox.height - padding * 2),
    containerWidth: Math.max(1, logoBox.width - padding * 2),
    fit: "contain",
    imageHeight: image.naturalHeight || image.height,
    imageWidth: image.naturalWidth || image.width,
    objectPosition: "50% 50%",
  });

  context.save();
  context.shadowBlur = 8;
  context.shadowColor = "rgba(0, 0, 0, 0.62)";
  context.shadowOffsetY = 2;
  context.drawImage(
    image,
    logoBox.x + padding + rect.x,
    logoBox.y + padding + rect.y,
    rect.width,
    rect.height,
  );
  context.restore();
}

function drawCopy(
  context: CanvasRenderingContext2D,
  options: PreviewPngRenderOptions,
  boxes: LayoutBoxes,
  size: RenderSize,
) {
  const isDarkText = options.textStyle !== "clean" && options.textTone === "dark";
  const palette = getTextPalette(options.textStyle, isDarkText);

  const copyBacking = getCopyBackingBox(boxes, size);

  if (copyBacking && options.copyBackingStyle !== "none") {
    drawCopyBacking(
      context,
      copyBacking,
      options.copyBackingStyle,
      options.textStyle,
      palette,
      size,
    );
  }

  if (boxes.visibility.headline) {
    drawFittedText(
      context,
      options.copy.eyebrow.toUpperCase(),
      boxes.eyebrow,
      {
        color: palette.eyebrow,
        fontFamily: "Inter, Arial, sans-serif",
        fontWeight: 900,
        maxFontSize: boxes.eyebrow.height * 0.72,
        maxLines: 1,
        minFontSize: 10,
        shadowBlur: 4,
        shadowColor: palette.shadow,
      },
    );

    drawHeadlineText(
      context,
      options.copy.headline,
      boxes.headline,
      options.textStyle,
      palette,
    );
  }

  if (boxes.visibility.subline) {
    drawFittedText(context, options.copy.subline, boxes.subline, {
      color: palette.body,
      fontFamily: "Inter, Arial, sans-serif",
      fontWeight: 800,
      maxFontSize: boxes.subline.height * 0.46,
      maxLines: 2,
      minFontSize: 12,
      shadowBlur: 4,
      shadowColor: palette.shadow,
    });
  }

  if (boxes.visibility.cta) {
    drawCta(
      context,
      boxes.cta,
      options.copy.cta,
      palette,
    );
  }
}

function createLayoutBoxes(
  size: RenderSize,
  layoutId: PreviewPngLayoutId,
  placement: ImageTextPlacement,
  boxPreset: PreviewPngBoxPreset,
  compositionOverrides: PreviewPngCompositionOverrides = {},
): LayoutBoxes {
  const marginX = size.width * 0.07;
  const marginY = size.height * 0.055;
  const brandHeight = Math.max(42, size.width * 0.045);
  const logoMark: LayoutBox = {
    height: brandHeight,
    width: brandHeight,
    x: marginX,
    y: marginY,
  };
  const logoText = createAnchoredTextBox({
    align: "left",
    height: brandHeight,
    width: Math.max(brandHeight * 2.8, size.width * 0.12),
    x: logoMark.x + brandHeight * 1.22,
    y: marginY,
  });
  const meta = createAnchoredTextBox({
    align: "right",
    height: size.height * 0.05,
    width: size.width * 0.42,
    x: size.width - marginX,
    y: size.height - marginY - size.height * 0.05,
  });
  const copyPanel = getCopyPanelBox(size, layoutId, placement, boxPreset);
  const cta = getCtaBox(copyPanel, boxPreset);
  const copyElements = createCopyElementBoxes(copyPanel, cta);

  return applyCompositionOverrides(
    {
    copyPanel,
    cta,
    ...copyElements,
    logoMark,
    logoText,
    meta,
      visibility: createCompositionVisibility(compositionOverrides),
    },
    size,
    compositionOverrides,
  );
}

function createCompositionVisibility(
  compositionOverrides: PreviewPngCompositionOverrides,
): Record<PreviewPngCompositionElement, boolean> {
  return {
    cta: compositionOverrides.cta?.visible ?? true,
    headline: compositionOverrides.headline?.visible ?? true,
    logo: compositionOverrides.logo?.visible ?? true,
    meta: compositionOverrides.meta?.visible ?? true,
    subline: compositionOverrides.subline?.visible ?? true,
  };
}

function applyCompositionOverrides(
  boxes: LayoutBoxes,
  size: RenderSize,
  compositionOverrides: PreviewPngCompositionOverrides,
): LayoutBoxes {
  const next: LayoutBoxes = {
    ...boxes,
    visibility: { ...boxes.visibility },
  };

  if (compositionOverrides.logo) {
    const logo = applyLogoOverride(
      next.logoMark,
      next.logoText,
      size,
      compositionOverrides.logo,
    );

    next.logoMark = logo.logoMark;
    next.logoText = logo.logoText;
  }

  if (compositionOverrides.headline) {
    next.headline = applyTextBoxOverride(
      next.headline,
      size,
      compositionOverrides.headline,
    );
  }

  if (compositionOverrides.subline) {
    next.subline = applyTextBoxOverride(
      next.subline,
      size,
      compositionOverrides.subline,
    );
  }

  if (compositionOverrides.cta) {
    next.cta = applyLayoutBoxOverride(
      next.cta,
      size,
      compositionOverrides.cta,
    );
  }

  if (compositionOverrides.meta) {
    next.meta = applyTextBoxOverride(
      next.meta,
      size,
      compositionOverrides.meta,
    );
  }

  return next;
}

function applyLogoOverride(
  logoMark: LayoutBox,
  logoText: TextBox,
  size: RenderSize,
  override: PreviewPngCompositionOverride,
): {
  logoMark: LayoutBox;
  logoText: TextBox;
} {
  const group = getLogoGroupRect(logoMark, logoText);
  const adjusted = applyLayoutBoxOverride(group, size, override);
  const scale = adjusted.height / group.height;
  const markSize = override.box
    ? Math.min(adjusted.height, adjusted.width * 0.22)
    : logoMark.width * scale;
  const logoTextX = adjusted.x + markSize * 1.22;

  return {
    logoMark: {
      height: markSize,
      width: markSize,
      x: adjusted.x,
      y: adjusted.y,
    },
    logoText: {
      ...logoText,
      height: markSize,
      width: Math.max(0, adjusted.x + adjusted.width - logoTextX),
      x: logoTextX,
      y: adjusted.y,
    },
  };
}

function getLogoGroupRect(logoMark: LayoutBox, logoText: TextBox): LayoutBox {
  return {
    height: Math.max(logoMark.height, logoText.height),
    width: logoText.x + logoText.width - logoMark.x,
    x: logoMark.x,
    y: Math.min(logoMark.y, logoText.y),
  };
}

function applyTextBoxOverride(
  box: TextBox,
  size: RenderSize,
  override: PreviewPngCompositionOverride,
): TextBox {
  const adjusted = applyLayoutBoxOverride(getAnchoredRect(box), size, override);
  const align = override.horizontal ?? getHorizontalFromTextAlign(box.align);

  return {
    ...box,
    align,
    height: adjusted.height,
    width: adjusted.width,
    x: getTextBoxAnchorX(adjusted, align),
    y: adjusted.y,
  };
}

function applyLayoutBoxOverride(
  box: LayoutBox,
  size: RenderSize,
  override: PreviewPngCompositionOverride,
): LayoutBox {
  if (override.box) {
    return normalizedBoxToLayoutBox(override.box, size);
  }

  const scaled = scaleBox(box, getElementSizeScale(override.size));

  return {
    ...scaled,
    x: getBoxX(scaled, size, override.horizontal),
    y: getBoxY(scaled, size, override.vertical),
  };
}

function normalizedBoxToLayoutBox(
  box: PreviewPngNormalizedBox,
  size: RenderSize,
): LayoutBox {
  const minRatio = 0.01;
  const x = clampRatio(box.x);
  const y = clampRatio(box.y);
  const width = clampRatio(box.width, minRatio);
  const height = clampRatio(box.height, minRatio);

  return {
    height: Math.min(height, 1 - y) * size.height,
    width: Math.min(width, 1 - x) * size.width,
    x: x * size.width,
    y: y * size.height,
  };
}

function clampRatio(value: number, min = 0): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(1, Math.max(min, value));
}

function scaleBox(box: LayoutBox, scale: number): LayoutBox {
  const width = box.width * scale;
  const height = box.height * scale;

  return {
    height,
    width,
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
  };
}

function getElementSizeScale(size: PreviewPngElementSize | undefined): number {
  if (size === "small") {
    return 0.78;
  }

  if (size === "large") {
    return 1.25;
  }

  return 1;
}

function getBoxX(
  box: LayoutBox,
  size: RenderSize,
  horizontal: PreviewPngElementHorizontal | undefined,
): number {
  const margin = size.width * 0.07;

  if (horizontal === "left") {
    return margin;
  }

  if (horizontal === "center") {
    return (size.width - box.width) / 2;
  }

  if (horizontal === "right") {
    return size.width - margin - box.width;
  }

  return box.x;
}

function getBoxY(
  box: LayoutBox,
  size: RenderSize,
  vertical: PreviewPngElementVertical | undefined,
): number {
  const margin = size.height * 0.055;

  if (vertical === "top") {
    return margin;
  }

  if (vertical === "middle") {
    return (size.height - box.height) / 2;
  }

  if (vertical === "bottom") {
    return size.height - margin - box.height;
  }

  return box.y;
}

function getTextBoxAnchorX(
  box: LayoutBox,
  align: CanvasTextAlign,
): number {
  if (align === "center") {
    return box.x + box.width / 2;
  }

  if (align === "right") {
    return box.x + box.width;
  }

  return box.x;
}

function getHorizontalFromTextAlign(
  align: CanvasTextAlign,
): PreviewPngElementHorizontal {
  if (align === "center") {
    return "center";
  }

  if (align === "right") {
    return "right";
  }

  return "left";
}

function getCopyPanelBox(
  size: RenderSize,
  layoutId: PreviewPngLayoutId,
  placement: ImageTextPlacement,
  boxPreset: PreviewPngBoxPreset,
): TextBox {
  const marginX = size.width * 0.07;
  const width =
    placement === "left" || placement === "right"
      ? getSideCopyWidth(size, layoutId, boxPreset)
      : layoutId === "16:9"
        ? getSideCopyWidth(size, layoutId, boxPreset)
        : getCenterCopyWidth(size, boxPreset);
  const height = size.height * getCopyHeightRatio(layoutId, boxPreset);

  if (placement === "left") {
    return {
      align: "left",
      height,
      width,
      x: marginX,
      y: getSideCopyY(size, layoutId, boxPreset),
    };
  }

  if (placement === "right") {
    return {
      align: "right",
      height,
      width,
      x: size.width - marginX,
      y: getSideCopyY(size, layoutId, boxPreset),
    };
  }

  return {
    align: "center",
    height,
    width,
    x: size.width * 0.5,
    y: placement === "top"
      ? size.height * 0.14
      : size.height * getBottomCopyYRatio(layoutId, boxPreset),
  };
}

function getSideCopyWidth(
  size: RenderSize,
  layoutId: PreviewPngLayoutId,
  boxPreset: PreviewPngBoxPreset,
): number {
  if (boxPreset === "compact-side") {
    return size.width *
      (layoutId === "16:9" ? 0.26 : layoutId === "1:1" ? 0.28 : 0.38);
  }

  if (boxPreset === "bold-lower") {
    return size.width * (layoutId === "16:9" ? 0.46 : 0.5);
  }

  if (layoutId === "16:9") {
    return size.width * 0.3;
  }

  if (layoutId === "1:1") {
    return size.width * 0.32;
  }

  return size.width * 0.42;
}

function getCenterCopyWidth(
  size: RenderSize,
  boxPreset: PreviewPngBoxPreset,
): number {
  if (boxPreset === "compact-side") {
    return size.width * 0.64;
  }

  if (boxPreset === "bold-lower") {
    return size.width * 0.82;
  }

  return size.width * 0.78;
}

function getCopyHeightRatio(
  layoutId: PreviewPngLayoutId,
  boxPreset: PreviewPngBoxPreset,
): number {
  if (boxPreset === "compact-side") {
    return layoutId === "16:9" ? 0.18 : 0.15;
  }

  if (boxPreset === "bold-lower") {
    return layoutId === "16:9" ? 0.26 : 0.22;
  }

  return layoutId === "16:9" ? 0.2 : 0.18;
}

function getBottomCopyYRatio(
  layoutId: PreviewPngLayoutId,
  boxPreset: PreviewPngBoxPreset,
): number {
  if (boxPreset === "bold-lower") {
    return layoutId === "9:16" ? 0.6 : 0.58;
  }

  if (boxPreset === "compact-side") {
    return layoutId === "9:16" ? 0.67 : 0.64;
  }

  return 0.66;
}

function getSideCopyY(
  size: RenderSize,
  layoutId: PreviewPngLayoutId,
  boxPreset: PreviewPngBoxPreset,
): number {
  if (boxPreset === "bold-lower") {
    return size.height * 0.42;
  }

  if (boxPreset === "compact-side") {
    return size.height * 0.32;
  }

  if (layoutId === "1:1" || layoutId === "16:9") {
    return size.height * 0.14;
  }

  return size.height * 0.34;
}

function getCtaBox(
  copyPanel: TextBox,
  boxPreset: PreviewPngBoxPreset,
): LayoutBox {
  const widthRatio = boxPreset === "compact-side" ? 0.38 : 0.42;
  const width = Math.min(copyPanel.width * widthRatio, 280);
  const height = width * 0.22;
  const panelRect = getAnchoredRect(copyPanel);
  const x =
    copyPanel.align === "center"
      ? panelRect.x + (panelRect.width - width) / 2
      : copyPanel.align === "right"
        ? panelRect.x + panelRect.width - width - panelRect.width * 0.07
        : panelRect.x + panelRect.width * 0.07;

  return {
    height,
    width,
    x,
    y: copyPanel.y + copyPanel.height - height - copyPanel.height * 0.12,
  };
}

function createCopyElementBoxes(
  copyPanel: TextBox,
  cta: LayoutBox,
): {
  eyebrow: TextBox;
  headline: TextBox;
  subline: TextBox;
} {
  const panelRect = getAnchoredRect(copyPanel);
  const paddingX = panelRect.width * 0.07;
  const paddingY = panelRect.height * 0.12;
  const gap = panelRect.height * 0.045;
  const contentWidth = panelRect.width - paddingX * 2;
  const eyebrowHeight = panelRect.height * 0.13;
  const sublineHeight = panelRect.height * 0.16;
  const headlineY = panelRect.y + paddingY + eyebrowHeight + gap;
  const sublineY = Math.max(
    headlineY + panelRect.height * 0.28 + gap,
    cta.y - sublineHeight - gap,
  );
  const headlineHeight = Math.max(
    panelRect.height * 0.24,
    sublineY - headlineY - gap,
  );

  return {
    eyebrow: createAnchoredTextBox({
      align: copyPanel.align,
      height: eyebrowHeight,
      width: contentWidth,
      x: getTextAnchorX(copyPanel.align, panelRect, paddingX),
      y: panelRect.y + paddingY,
    }),
    headline: createAnchoredTextBox({
      align: copyPanel.align,
      height: headlineHeight,
      width: contentWidth,
      x: getTextAnchorX(copyPanel.align, panelRect, paddingX),
      y: headlineY,
    }),
    subline: createAnchoredTextBox({
      align: copyPanel.align,
      height: sublineHeight,
      width: contentWidth,
      x: getTextAnchorX(copyPanel.align, panelRect, paddingX),
      y: sublineY,
    }),
  };
}

function createAnchoredTextBox(box: TextBox): TextBox {
  return box;
}

function getAnchoredRect(box: TextBox): LayoutBox {
  const x =
    box.align === "center"
      ? box.x - box.width / 2
      : box.align === "right"
        ? box.x - box.width
        : box.x;

  return {
    height: box.height,
    width: box.width,
    x,
    y: box.y,
  };
}

function getTextAnchorX(
  align: CanvasTextAlign,
  rect: LayoutBox,
  paddingX: number,
): number {
  if (align === "center") {
    return rect.x + rect.width / 2;
  }

  if (align === "right") {
    return rect.x + rect.width - paddingX;
  }

  return rect.x + paddingX;
}

function getTitleFontFamily(style: PreviewPngTextStyle): string {
  if (style === "clean") {
    return "Inter, Arial, sans-serif";
  }

  if (style === "action") {
    return 'Impact, "Arial Black", sans-serif';
  }

  return 'Georgia, "Times New Roman", serif';
}

function getFontString(
  size: number,
  weight: number,
  family: string,
): string {
  return `${weight} ${Math.max(1, Math.round(size))}px ${family}`;
}

function getTitleColor(style: PreviewPngTextStyle, isDarkText: boolean): string {
  if (isDarkText) {
    return style === "clean" ? "#111827" : "#2a1508";
  }

  return style === "clean" ? "#ffffff" : "#ffe08a";
}

function getTextPalette(
  style: PreviewPngTextStyle,
  isDarkText: boolean,
): TextPalette {
  if (style === "clean") {
    return {
      backing: "#061014",
      backingAlpha: 0.72,
      body: "#d7e1ea",
      ctaFill: "#72e6c8",
      ctaStroke: "rgba(255,255,255,0.22)",
      ctaText: "#071014",
      eyebrow: "#72e6c8",
      shadow: "rgba(0,0,0,0.72)",
      stroke: "transparent",
      title: "#f7fbff",
    };
  }

  return {
    backing: isDarkText ? "#f5e8c8" : "#05080c",
    backingAlpha: 0.5,
    body: isDarkText ? "#241308" : "#fff1cf",
    ctaFill: "#d5a74d",
    ctaStroke: "#d5a74d",
    ctaText: "#2b1408",
    eyebrow: isDarkText ? "#66280e" : "#ffba3d",
    shadow: isDarkText ? "rgba(255,237,192,0.52)" : "rgba(0,0,0,0.86)",
    stroke: isDarkText ? "#fff0c6" : "#4a1709",
    title: getTitleColor(style, isDarkText),
  };
}

function drawCopyBacking(
  context: CanvasRenderingContext2D,
  box: LayoutBox,
  backingStyle: PreviewPngCopyBackingStyle,
  style: PreviewPngTextStyle,
  palette: TextPalette,
  size: RenderSize,
) {
  if (backingStyle === "bottom-banner") {
    drawBottomBannerBacking(context, box, palette, size);
    return;
  }

  if (backingStyle === "soft-gradient") {
    drawSoftGradientBacking(context, box, palette, size);
    return;
  }

  drawTextPlateBacking(context, box, style, palette);
}

function drawTextPlateBacking(
  context: CanvasRenderingContext2D,
  box: LayoutBox,
  style: PreviewPngTextStyle,
  palette: TextPalette,
) {
  context.save();
  context.globalAlpha = Math.min(0.64, palette.backingAlpha);
  context.fillStyle = palette.backing;
  context.beginPath();
  context.roundRect(
    box.x,
    box.y,
    box.width * (style === "clean" ? 1 : 1.03),
    box.height,
    Math.max(12, box.width * 0.03),
  );
  context.fill();
  context.restore();
}

function drawSoftGradientBacking(
  context: CanvasRenderingContext2D,
  box: LayoutBox,
  palette: TextPalette,
  size: RenderSize,
) {
  const rect = expandLayoutBox(box, size, 0.055, 0.035);
  const centerX = rect.x + rect.width / 2;
  const gradient = context.createRadialGradient(
    centerX,
    rect.y + rect.height / 2,
    Math.max(1, rect.width * 0.16),
    centerX,
    rect.y + rect.height / 2,
    Math.max(rect.width, rect.height) * 0.72,
  );

  gradient.addColorStop(0, getRgbaColor(palette.backing, 0.58));
  gradient.addColorStop(0.55, getRgbaColor(palette.backing, 0.34));
  gradient.addColorStop(1, getRgbaColor(palette.backing, 0));

  context.save();
  context.fillStyle = gradient;
  context.fillRect(rect.x, rect.y, rect.width, rect.height);
  context.restore();
}

function drawBottomBannerBacking(
  context: CanvasRenderingContext2D,
  box: LayoutBox,
  palette: TextPalette,
  size: RenderSize,
) {
  const top = Math.max(0, Math.min(box.y - size.height * 0.04, size.height * 0.78));
  const gradient = context.createLinearGradient(0, top, 0, size.height);

  gradient.addColorStop(0, getRgbaColor(palette.backing, 0));
  gradient.addColorStop(0.24, getRgbaColor(palette.backing, 0.52));
  gradient.addColorStop(1, getRgbaColor(palette.backing, 0.74));

  context.save();
  context.fillStyle = gradient;
  context.fillRect(0, top, size.width, size.height - top);
  context.restore();
}

function getCopyBackingBox(
  boxes: LayoutBoxes,
  size: RenderSize,
): LayoutBox | undefined {
  const textBoxes: LayoutBox[] = [];

  if (boxes.visibility.headline) {
    textBoxes.push(getAnchoredRect(boxes.eyebrow), getAnchoredRect(boxes.headline));
  }

  if (boxes.visibility.subline) {
    textBoxes.push(getAnchoredRect(boxes.subline));
  }

  if (!textBoxes.length) {
    return undefined;
  }

  const union = getLayoutBoxUnion(textBoxes);
  const paddingX = Math.max(18, union.width * 0.08);
  const paddingY = Math.max(14, union.height * 0.22);

  return clampLayoutBoxToSize({
    height: union.height + paddingY * 2,
    width: union.width + paddingX * 2,
    x: union.x - paddingX,
    y: union.y - paddingY,
  }, size);
}

function getLayoutBoxUnion(boxes: LayoutBox[]): LayoutBox {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));

  return {
    height: bottom - top,
    width: right - left,
    x: left,
    y: top,
  };
}

function expandLayoutBox(
  box: LayoutBox,
  size: RenderSize,
  xRatio: number,
  yRatio: number,
): LayoutBox {
  const paddingX = size.width * xRatio;
  const paddingY = size.height * yRatio;

  return clampLayoutBoxToSize({
    height: box.height + paddingY * 2,
    width: box.width + paddingX * 2,
    x: box.x - paddingX,
    y: box.y - paddingY,
  }, size);
}

function clampLayoutBoxToSize(box: LayoutBox, size: RenderSize): LayoutBox {
  const x = Math.max(0, Math.min(size.width, box.x));
  const y = Math.max(0, Math.min(size.height, box.y));

  return {
    height: Math.max(0, Math.min(box.height, size.height - y)),
    width: Math.max(0, Math.min(box.width, size.width - x)),
    x,
    y,
  };
}

function getRgbaColor(color: string, alpha: number): string {
  if (color === "#f5e8c8") {
    return `rgb(245 232 200 / ${alpha})`;
  }

  return `rgb(5 8 12 / ${alpha})`;
}

function drawHeadlineText(
  context: CanvasRenderingContext2D,
  text: string,
  box: TextBox,
  style: PreviewPngTextStyle,
  palette: TextPalette,
) {
  const fitOptions = getPreviewHeadlineFitOptions(box, style);
  const fitted = fitTextToBox(context, text, box, {
    fontFamily: getTitleFontFamily(style),
    fontWeight: 900,
    lineHeightRatio: style === "action" ? 0.96 : 1.05,
    maxFontSize: fitOptions.maxFontSize,
    maxLines: fitOptions.maxLines,
    minFontSize: 14,
  });
  const y = getVerticallyCenteredTextY(box, fitted);

  context.textAlign = box.align;
  context.textBaseline = "top";
  context.font = getFontString(
    fitted.fontSize,
    900,
    getTitleFontFamily(style),
  );
  context.fillStyle = palette.title;

  fitted.lines.forEach((line, index) => {
    drawHeadlineLine(
      context,
      line,
      box.x,
      y + fitted.lineHeight * index,
      style,
      palette,
    );
  });
}

function drawFittedText(
  context: CanvasRenderingContext2D,
  text: string,
  box: TextBox,
  options: {
    color: string;
    fontFamily: string;
    fontWeight: number;
    maxFontSize: number;
    maxLines: number;
    minFontSize: number;
    shadowBlur: number;
    shadowColor: string;
  },
) {
  const fitted = fitTextToBox(context, text, box, {
    fontFamily: options.fontFamily,
    fontWeight: options.fontWeight,
    lineHeightRatio: 1.12,
    maxFontSize: options.maxFontSize,
    maxLines: options.maxLines,
    minFontSize: options.minFontSize,
  });
  const y = getVerticallyCenteredTextY(box, fitted);

  context.textAlign = box.align;
  context.textBaseline = "top";
  context.font = getFontString(
    fitted.fontSize,
    options.fontWeight,
    options.fontFamily,
  );
  context.fillStyle = options.color;

  fitted.lines.forEach((line, index) => {
    drawTextWithShadow(
      context,
      line,
      box.x,
      y + fitted.lineHeight * index,
      options.shadowColor,
      options.shadowBlur,
    );
  });
}

function fitTextToBox(
  context: CanvasRenderingContext2D,
  text: string,
  box: TextBox,
  options: {
    fontFamily: string;
    fontWeight: number;
    lineHeightRatio: number;
    maxFontSize: number;
    maxLines: number;
    minFontSize: number;
  },
): FittedText {
  const maxFontSize = Math.max(options.minFontSize, Math.floor(options.maxFontSize));

  for (
    let fontSize = maxFontSize;
    fontSize >= options.minFontSize;
    fontSize -= 2
  ) {
    context.font = getFontString(fontSize, options.fontWeight, options.fontFamily);
    const lines = wrapText(context, text, box.width, options.maxLines);
    const lineHeight = fontSize * options.lineHeightRatio;
    const textHeight = lines.length * lineHeight;
    const fitsHeight = textHeight <= box.height;
    const fitsWidth = lines.every(
      (line) => context.measureText(line).width <= box.width,
    );

    if (fitsHeight && fitsWidth) {
      return { fontSize, lineHeight, lines };
    }
  }

  const fontSize = options.minFontSize;
  context.font = getFontString(fontSize, options.fontWeight, options.fontFamily);

  return {
    fontSize,
    lineHeight: fontSize * options.lineHeightRatio,
    lines: wrapText(context, text, box.width, options.maxLines),
  };
}

function getVerticallyCenteredTextY(box: TextBox, fitted: FittedText): number {
  const textHeight = fitted.lines.length * fitted.lineHeight;

  return box.y + Math.max(0, (box.height - textHeight) / 2);
}

function drawHeadlineLine(
  context: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  style: PreviewPngTextStyle,
  palette: TextPalette,
) {
  context.save();
  if (style !== "clean") {
    context.lineJoin = "round";
    context.miterLimit = 2;
    context.strokeStyle = palette.stroke;
    context.lineWidth = 6;
    context.strokeText(line, x, y);
  }
  drawTextWithShadow(context, line, x, y, palette.shadow, style === "clean" ? 3 : 5);
  context.restore();
}

function drawCta(
  context: CanvasRenderingContext2D,
  box: LayoutBox,
  cta: string,
  palette: TextPalette,
) {
  context.fillStyle = palette.ctaFill;
  context.strokeStyle = palette.ctaStroke;
  context.lineWidth = 2;

  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, 8);
  context.fill();
  context.stroke();

  drawFittedText(
    context,
    cta.toUpperCase(),
    {
      align: "center",
      height: box.height,
      width: box.width * 0.82,
      x: box.x + box.width / 2,
      y: box.y,
    },
    {
      color: palette.ctaText,
      fontFamily: "Inter, Arial, sans-serif",
      fontWeight: 900,
      maxFontSize: Math.max(10, Math.min(box.height * 0.34, box.width * 0.18)),
      maxLines: 1,
      minFontSize: 10,
      shadowBlur: 0,
      shadowColor: "transparent",
    },
  );
}

function drawMeta(
  context: CanvasRenderingContext2D,
  copy: PreviewPngCopy,
  box: TextBox,
) {
  drawFittedText(
    context,
    `${copy.market} / ${copy.channel}`.toUpperCase(),
    box,
    {
      color: "rgba(255,255,255,0.72)",
      fontFamily: "Inter, Arial, sans-serif",
      fontWeight: 900,
      maxFontSize: box.height * 0.45,
      maxLines: 1,
      minFontSize: 10,
      shadowBlur: 4,
      shadowColor: "rgba(0,0,0,0.74)",
    },
  );
}

export function wrapTextForPreviewExport(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  let wordIndex = 0;

  while (wordIndex < words.length) {
    const word = words[wordIndex];
    const candidate = line ? `${line} ${word}` : word;

    if (context.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
      wordIndex += 1;
      continue;
    }

    lines.push(line);

    if (lines.length === maxLines - 1) {
      lines.push(
        fitLineWithEllipsis(
          context,
          [word, ...words.slice(wordIndex + 1)].join(" "),
          maxWidth,
        ),
      );
      return lines;
    }

    line = "";
  }

  if (line) {
    lines.push(line);
  }

  return lines.length ? lines : [text];
}

function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  return wrapTextForPreviewExport(context, text, maxWidth, maxLines);
}

function fitLineWithEllipsis(
  context: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
): string {
  if (context.measureText(value).width <= maxWidth) {
    return value;
  }

  let text = value;

  while (text.length > 1 && context.measureText(`${text}...`).width > maxWidth) {
    text = text.slice(0, -1).trimEnd();
  }

  return `${text}...`;
}

function drawTextWithShadow(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  shadowColor: string,
  blur: number,
) {
  context.save();
  context.shadowColor = shadowColor;
  context.shadowBlur = blur;
  context.shadowOffsetY = blur * 0.35;
  context.fillText(text, x, y);
  context.restore();
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The selected image could not be loaded for export."));
    image.src = dataUrl;
  });
}
