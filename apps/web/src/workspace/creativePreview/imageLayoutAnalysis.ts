export type ImageTextPlacement = "top" | "bottom" | "left" | "right";

export type ImageTextTone = "light" | "dark";

export type ImageZoneMetric = {
  placement: ImageTextPlacement;
  luminance: number;
  detail: number;
};

export type ImageLayoutAnalysis = {
  recommendedPlacement: ImageTextPlacement;
  textTone: ImageTextTone;
  confidence: "low" | "medium" | "high";
  summary: string;
  zones: ImageZoneMetric[];
};

export type NormalizedImageBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ZoneBounds = {
  placement: ImageTextPlacement;
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
};

const analysisSize = 120;
const visionPreviewMaxDimension = 1024;
const zoneBounds: ZoneBounds[] = [
  { placement: "top", xStart: 0.12, xEnd: 0.88, yStart: 0.06, yEnd: 0.34 },
  { placement: "bottom", xStart: 0.12, xEnd: 0.88, yStart: 0.66, yEnd: 0.94 },
  { placement: "left", xStart: 0.06, xEnd: 0.4, yStart: 0.22, yEnd: 0.78 },
  { placement: "right", xStart: 0.6, xEnd: 0.94, yStart: 0.22, yEnd: 0.78 },
];

export async function analyzeImageDataUrlLayout(
  dataUrl: string,
): Promise<ImageLayoutAnalysis> {
  const image = await loadImage(dataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = analysisSize;
  canvas.height = analysisSize;

  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    return createFallbackAnalysis();
  }

  context.drawImage(image, 0, 0, analysisSize, analysisSize);
  const imageData = context.getImageData(0, 0, analysisSize, analysisSize);
  const zones = zoneBounds.map((bounds) => measureZone(imageData, bounds));

  return recommendTextLayoutFromZones(zones);
}

export async function createCompactVisionImageDataUrl(
  dataUrl: string,
): Promise<string> {
  const image = await loadImage(dataUrl);
  const largestDimension = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, visionPreviewMaxDimension / largestDimension);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("The source image could not be prepared for Mira vision.");
  }

  // LM Studio's local vision bridge is more reliable with an encoded JPEG than
  // with a raw PNG data URL. Re-encoding every source also gives the model one
  // predictable, bounded image payload regardless of the imported file type.
  context.fillStyle = "#0b0d10";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

export async function validateImageCropForTarget(
  dataUrl: string,
  cropBox: NormalizedImageBox,
  subjectBox: NormalizedImageBox,
  targetSize: { width: number; height: number },
  focalBox?: NormalizedImageBox,
): Promise<NormalizedImageBox> {
  const image = await loadImage(dataUrl);

  return fitNormalizedCropBox({
    cropBox,
    focalBox,
    sourceHeight: image.naturalHeight || image.height,
    sourceWidth: image.naturalWidth || image.width,
    subjectBox,
    targetHeight: targetSize.height,
    targetWidth: targetSize.width,
  });
}

export function fitNormalizedCropBox({
  cropBox,
  focalBox,
  sourceHeight,
  sourceWidth,
  subjectBox,
  targetHeight,
  targetWidth,
}: {
  cropBox: NormalizedImageBox;
  focalBox?: NormalizedImageBox;
  sourceHeight: number;
  sourceWidth: number;
  subjectBox: NormalizedImageBox;
  targetHeight: number;
  targetWidth: number;
}): NormalizedImageBox {
  const sourceAspect = sourceWidth / Math.max(1, sourceHeight);
  const targetAspect = targetWidth / Math.max(1, targetHeight);
  const normalizedRatio = targetAspect / Math.max(0.0001, sourceAspect);
  const subjectMargin = 0.035;
  const requiredWidth = Math.min(
    1,
    Math.max(cropBox.width, subjectBox.width + subjectMargin * 2),
  );
  const requiredHeight = Math.min(
    1,
    Math.max(cropBox.height, subjectBox.height + subjectMargin * 2),
  );
  let height = Math.max(requiredHeight, requiredWidth / normalizedRatio);
  let width = height * normalizedRatio;

  if (width > 1) {
    width = 1;
    height = 1 / normalizedRatio;
  }

  if (height > 1) {
    height = 1;
    width = normalizedRatio;
  }

  width = clampUnit(width);
  height = clampUnit(height);

  const cropCenterX = cropBox.x + cropBox.width / 2;
  const cropCenterY = cropBox.y + cropBox.height / 2;
  const subjectCenterX = subjectBox.x + subjectBox.width / 2;
  const subjectCenterY = subjectBox.y + subjectBox.height / 2;
  const visualFocalBox = focalBox ?? {
    x: subjectBox.x + subjectBox.width * 0.21,
    y: subjectBox.y + subjectBox.height * 0.02,
    width: subjectBox.width * 0.58,
    height: subjectBox.height * 0.34,
  };
  const focalCenterX = visualFocalBox.x + visualFocalBox.width / 2;
  const focalCenterY = visualFocalBox.y + visualFocalBox.height / 2;
  const isWideOutput = targetAspect >= 1.5;
  const verticalFocalRatio = isWideOutput ? 0.22 : targetAspect >= 0.95 ? 0.42 : 0.5;
  const subjectVerticalFocal =
    subjectBox.y + subjectBox.height * verticalFocalRatio;
  const preferredCenterX = isWideOutput
    ? cropCenterX * 0.2 + focalCenterX * 0.8
    : cropCenterX * 0.35 + subjectCenterX * 0.45 + focalCenterX * 0.2;
  const preferredCenterY = isWideOutput
    ? cropCenterY * 0.12 + focalCenterY * 0.88
    : cropCenterY * 0.35 + subjectCenterY * 0.65;
  let x = clamp(preferredCenterX - width / 2, 0, 1 - width);
  let y = clamp(preferredCenterY - height / 2, 0, 1 - height);

  x = keepRangeVisible(
    x,
    width,
    subjectBox.x - subjectMargin,
    subjectBox.x + subjectBox.width + subjectMargin,
    subjectCenterX,
  );
  y = keepRangeVisible(
    y,
    height,
    subjectBox.y - subjectMargin,
    subjectBox.y + subjectBox.height + subjectMargin,
    subjectVerticalFocal,
  );

  // A model-provided face/upper-body box is the hard visual anchor. Full-body
  // inclusion is allowed to relax in wide formats, but this focal region may
  // never be cropped away.
  x = keepRangeVisible(
    x,
    width,
    visualFocalBox.x - subjectMargin,
    visualFocalBox.x + visualFocalBox.width + subjectMargin,
    focalCenterX,
  );
  y = keepRangeVisible(
    y,
    height,
    visualFocalBox.y - subjectMargin,
    visualFocalBox.y + visualFocalBox.height + subjectMargin,
    focalCenterY,
  );

  return { x, y, width, height };
}

function keepRangeVisible(
  start: number,
  length: number,
  requiredStart: number,
  requiredEnd: number,
  priorityCenter: number,
): number {
  if (requiredEnd - requiredStart > length) {
    return clamp(priorityCenter - length / 2, 0, 1 - length);
  }

  let nextStart = start;

  if (requiredStart < nextStart) {
    nextStart = requiredStart;
  }

  if (requiredEnd > nextStart + length) {
    nextStart = requiredEnd - length;
  }

  return clamp(nextStart, 0, 1 - length);
}

function clampUnit(value: number): number {
  return clamp(value, 0.01, 1);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function recommendTextLayoutFromZones(
  zones: ImageZoneMetric[],
): ImageLayoutAnalysis {
  if (!zones.length) {
    return createFallbackAnalysis();
  }

  const rankedZones = [...zones].sort(
    (left, right) => scoreZone(right) - scoreZone(left),
  );
  const bestZone = rankedZones[0];
  const secondZone = rankedZones[1];
  const bestScore = scoreZone(bestZone);
  const scoreGap = secondZone ? bestScore - scoreZone(secondZone) : bestScore;
  const textTone = bestZone.luminance > 150 ? "dark" : "light";

  return {
    recommendedPlacement: bestZone.placement,
    textTone,
    confidence:
      bestScore > 0.74 && scoreGap > 0.12
        ? "high"
        : bestScore > 0.58
          ? "medium"
          : "low",
    summary: `${formatPlacement(bestZone.placement)} has the cleanest readable area. Use ${textTone} text with the overlay enabled.`,
    zones,
  };
}

function measureZone(imageData: ImageData, bounds: ZoneBounds): ImageZoneMetric {
  const xStart = Math.floor(bounds.xStart * imageData.width);
  const xEnd = Math.floor(bounds.xEnd * imageData.width);
  const yStart = Math.floor(bounds.yStart * imageData.height);
  const yEnd = Math.floor(bounds.yEnd * imageData.height);
  let luminanceSum = 0;
  let detailSum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      const current = getLuminance(imageData, x, y);
      const left = x > xStart ? getLuminance(imageData, x - 1, y) : current;
      const top = y > yStart ? getLuminance(imageData, x, y - 1) : current;

      luminanceSum += current;
      detailSum += (Math.abs(current - left) + Math.abs(current - top)) / 2;
      count += 1;
    }
  }

  return {
    placement: bounds.placement,
    luminance: count ? luminanceSum / count : 0,
    detail: count ? detailSum / count : 255,
  };
}

function scoreZone(zone: ImageZoneMetric): number {
  const contrast = Math.abs(zone.luminance - 128) / 128;
  const calmness = 1 - Math.min(zone.detail / 72, 1);

  return contrast * 0.42 + calmness * 0.58;
}

function getLuminance(imageData: ImageData, x: number, y: number): number {
  const index = (y * imageData.width + x) * 4;
  const red = imageData.data[index] ?? 0;
  const green = imageData.data[index + 1] ?? 0;
  const blue = imageData.data[index + 2] ?? 0;

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The selected image could not be analyzed."));
    image.src = dataUrl;
  });
}

function createFallbackAnalysis(): ImageLayoutAnalysis {
  return {
    recommendedPlacement: "bottom",
    textTone: "light",
    confidence: "low",
    summary: "Using the default bottom placement until the image can be analyzed.",
    zones: [],
  };
}

function formatPlacement(placement: ImageTextPlacement): string {
  return `${placement.charAt(0).toUpperCase()}${placement.slice(1)}`;
}
