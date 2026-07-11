import type { DirectorCompositionAnalysis } from "@gameflow/core";
import type {
  ImageLayoutAnalysis,
  ImageTextPlacement,
} from "./imageLayoutAnalysis";

export type NormalizedCompositionBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CompositionProposal = {
  source: "local-analysis" | "mira-vision";
  confidence: ImageLayoutAnalysis["confidence"];
  explanation: string;
  subjectBox: NormalizedCompositionBox;
  focalBox: NormalizedCompositionBox;
  cropBox: NormalizedCompositionBox;
  headlineSafeBox: NormalizedCompositionBox;
  ctaSafeBox: NormalizedCompositionBox;
  logoSafeBox: NormalizedCompositionBox;
  metaSafeBox: NormalizedCompositionBox;
  recommendedPlacement: ImageTextPlacement;
  textTone: ImageLayoutAnalysis["textTone"];
};

export function createCompositionProposal(
  analysis: ImageLayoutAnalysis | null,
): CompositionProposal {
  const recommendedPlacement = analysis?.recommendedPlacement ?? "bottom";
  const textTone = analysis?.textTone ?? "light";
  const confidence = analysis?.confidence ?? "low";
  const boxes = getSafeBoxes(recommendedPlacement);

  return {
    source: "local-analysis",
    confidence,
    explanation:
      analysis?.summary ??
      "Using the default lower safe area until the source image can be analyzed.",
    headlineSafeBox: boxes.headline,
    ctaSafeBox: boxes.cta,
    logoSafeBox: { height: 0.09, width: 0.22, x: 0.06, y: 0.06 },
    subjectBox: { height: 0.62, width: 0.44, x: 0.28, y: 0.24 },
    focalBox: { height: 0.21, width: 0.26, x: 0.37, y: 0.25 },
    cropBox: { height: 1, width: 1, x: 0, y: 0 },
    metaSafeBox: { height: 0.05, width: 0.32, x: 0.62, y: 0.9 },
    recommendedPlacement,
    textTone,
  };
}

export function createMiraVisionCompositionProposal(
  analysis: DirectorCompositionAnalysis,
): CompositionProposal {
  const focalBox = getVisionFocalBox(analysis);

  return {
    source: "mira-vision",
    confidence: analysis.confidence,
    explanation: analysis.summary,
    subjectBox: analysis.subjectBox,
    focalBox,
    cropBox: analysis.cropBox,
    headlineSafeBox: analysis.headlineSafeBox,
    ctaSafeBox: analysis.ctaSafeBox,
    logoSafeBox: analysis.logoSafeBox,
    metaSafeBox: analysis.metaSafeBox,
    recommendedPlacement: analysis.recommendedPlacement,
    textTone: analysis.textTone,
  };
}

export function createLocalFallbackCompositionAnalysis(
  analysis: ImageLayoutAnalysis | null,
): DirectorCompositionAnalysis {
  const proposal = createCompositionProposal(analysis);

  return {
    summary: `${proposal.explanation} Mira vision was unavailable, so GameFlow applied validated local safe-area framing.`,
    confidence: proposal.confidence,
    recommendedPlacement: proposal.recommendedPlacement,
    textTone: proposal.textTone,
    subjectBox: proposal.subjectBox,
    focalBox: proposal.focalBox,
    cropBox: proposal.cropBox,
    headlineSafeBox: proposal.headlineSafeBox,
    ctaSafeBox: proposal.ctaSafeBox,
    logoSafeBox: proposal.logoSafeBox,
    metaSafeBox: proposal.metaSafeBox,
    safetyNotes: [
      "Local safe-area fallback applied because image-model analysis was unavailable.",
    ],
  };
}

/**
 * Mira inspects the source once. The browser then derives format-specific crop
 * and safe-area geometry without asking the model to guess four independent
 * coordinate systems. The model's boxes remain authoritative for the ratio it
 * was asked to inspect; the other ratios get a character-aware adaptation.
 */
export function adaptMiraVisionAnalysisForLayout(
  analysis: DirectorCompositionAnalysis,
  cropBox: NormalizedCompositionBox,
  layoutId: "9:16" | "4:5" | "1:1" | "16:9",
  keepModelSafeBoxes: boolean,
): DirectorCompositionAnalysis {
  const preferredPlacement = getCharacterAwareTextPlacement(
    analysis.subjectBox,
    cropBox,
    layoutId,
  );
  const { recommendedPlacement, ...safeBoxes } = getCollisionSafeVisionBoxes({
    cropBox,
    focalBox: getVisionFocalBox(analysis),
    layoutId,
    modelBoxes: keepModelSafeBoxes
      ? {
          ctaSafeBox: analysis.ctaSafeBox,
          headlineSafeBox: analysis.headlineSafeBox,
          logoSafeBox: analysis.logoSafeBox,
          metaSafeBox: analysis.metaSafeBox,
        }
      : undefined,
    preferredPlacement,
    subjectBox: analysis.subjectBox,
  });

  return {
    ...analysis,
    ...safeBoxes,
    cropBox,
    recommendedPlacement,
  };
}

export function getVisionFocalBox(
  analysis: Pick<DirectorCompositionAnalysis, "subjectBox" | "focalBox">,
): NormalizedCompositionBox {
  if (analysis.focalBox) {
    return analysis.focalBox;
  }

  const { subjectBox } = analysis;
  const width = subjectBox.width * 0.58;
  const height = subjectBox.height * 0.34;

  return {
    x: Math.min(1 - width, subjectBox.x + subjectBox.width * 0.21),
    y: Math.min(1 - height, subjectBox.y + subjectBox.height * 0.02),
    width,
    height,
  };
}

export function mapSourceBoxIntoCrop(
  box: NormalizedCompositionBox,
  crop: NormalizedCompositionBox,
): NormalizedCompositionBox {
  const x = (box.x - crop.x) / crop.width;
  const y = (box.y - crop.y) / crop.height;
  const width = box.width / crop.width;
  const height = box.height / crop.height;
  const clippedX = Math.max(0, x);
  const clippedY = Math.max(0, y);

  return {
    x: clippedX,
    y: clippedY,
    width: Math.max(0.01, Math.min(1 - clippedX, width - (clippedX - x))),
    height: Math.max(0.01, Math.min(1 - clippedY, height - (clippedY - y))),
  };
}

export function getCharacterAwareTextPlacement(
  subjectBox: NormalizedCompositionBox,
  cropBox: NormalizedCompositionBox,
  layoutId: "9:16" | "4:5" | "1:1" | "16:9",
): ImageTextPlacement {
  const subject = mapSourceBoxIntoCrop(subjectBox, cropBox);
  const subjectCenterX = subject.x + subject.width / 2;
  const spaceAbove = subject.y;
  const spaceBelow = 1 - (subject.y + subject.height);

  if (layoutId === "9:16") {
    if (Math.max(spaceAbove, spaceBelow) >= 0.2) {
      return spaceAbove >= spaceBelow ? "top" : "bottom";
    }

    return subjectCenterX <= 0.5 ? "right" : "left";
  }

  if (layoutId === "4:5" && subject.width >= 0.68) {
    return spaceAbove >= spaceBelow ? "top" : "bottom";
  }

  return subjectCenterX <= 0.5 ? "right" : "left";
}

function getSafeBoxes(placement: ImageTextPlacement): {
  headline: NormalizedCompositionBox;
  cta: NormalizedCompositionBox;
} {
  if (placement === "top") {
    return {
      headline: { height: 0.18, width: 0.72, x: 0.14, y: 0.1 },
      cta: { height: 0.07, width: 0.32, x: 0.34, y: 0.3 },
    };
  }

  if (placement === "left") {
    return {
      headline: { height: 0.22, width: 0.3, x: 0.07, y: 0.3 },
      cta: { height: 0.07, width: 0.26, x: 0.09, y: 0.56 },
    };
  }

  if (placement === "right") {
    return {
      headline: { height: 0.22, width: 0.3, x: 0.63, y: 0.3 },
      cta: { height: 0.07, width: 0.26, x: 0.65, y: 0.56 },
    };
  }

  return {
    headline: { height: 0.18, width: 0.72, x: 0.14, y: 0.67 },
    cta: { height: 0.07, width: 0.32, x: 0.34, y: 0.87 },
  };
}

function getResponsiveVisionSafeBoxes(
  placement: ImageTextPlacement,
  layoutId: "9:16" | "4:5" | "1:1" | "16:9",
): Pick<
  CompositionProposal,
  "headlineSafeBox" | "ctaSafeBox" | "logoSafeBox" | "metaSafeBox"
> {
  const isLandscape = layoutId === "16:9";
  const isSquare = layoutId === "1:1";
  const sideWidth = isLandscape ? 0.26 : isSquare ? 0.3 : 0.32;
  const sideXRight = 0.94 - sideWidth;
  const logoSafeBox = {
    height: isLandscape ? 0.09 : 0.1,
    width: isLandscape ? 0.18 : 0.22,
    x: 0.06,
    y: 0.06,
  };
  const metaSafeBox = {
    height: 0.05,
    width: isLandscape ? 0.24 : 0.32,
    x: isLandscape ? 0.7 : 0.62,
    y: 0.9,
  };

  if (placement === "left" || placement === "right") {
    const x = placement === "left" ? 0.06 : sideXRight;

    return {
      ctaSafeBox: {
        height: 0.08,
        width: Math.min(sideWidth, isLandscape ? 0.22 : 0.26),
        x: placement === "left" ? 0.08 : sideXRight + 0.02,
        y: isLandscape ? 0.43 : 0.56,
      },
      headlineSafeBox: {
        height: isLandscape ? 0.22 : 0.24,
        width: sideWidth,
        x,
        y: isLandscape ? 0.18 : 0.3,
      },
      logoSafeBox,
      metaSafeBox,
    };
  }

  const headlineWidth = isLandscape ? 0.42 : 0.72;
  const headlineX = isLandscape ? 0.1 : 0.14;
  const headlineY = placement === "top" ? 0.1 : 0.65;

  return {
    ctaSafeBox: {
      height: 0.08,
      width: isLandscape ? 0.22 : 0.32,
      x: isLandscape ? 0.12 : 0.34,
      y: placement === "top" ? 0.35 : 0.86,
    },
    headlineSafeBox: {
      height: isLandscape ? 0.2 : 0.2,
      width: headlineWidth,
      x: headlineX,
      y: headlineY,
    },
    logoSafeBox,
    metaSafeBox,
  };
}

type VisionSafeBoxes = Pick<
  CompositionProposal,
  "headlineSafeBox" | "ctaSafeBox" | "logoSafeBox" | "metaSafeBox"
>;

/**
 * Model coordinates are creative suggestions, not trusted layout geometry.
 * Rank Mira's proposal alongside responsive alternatives, then choose the set
 * with the least hero/face and element overlap. This keeps the result agentic
 * while making basic composition safety deterministic.
 */
export function getCollisionSafeVisionBoxes({
  cropBox,
  focalBox,
  layoutId,
  modelBoxes,
  preferredPlacement,
  subjectBox,
}: {
  cropBox: NormalizedCompositionBox;
  focalBox: NormalizedCompositionBox;
  layoutId: "9:16" | "4:5" | "1:1" | "16:9";
  modelBoxes?: VisionSafeBoxes;
  preferredPlacement: ImageTextPlacement;
  subjectBox: NormalizedCompositionBox;
}): VisionSafeBoxes & { recommendedPlacement: ImageTextPlacement } {
  const subjectInOutput = mapSourceBoxIntoCrop(subjectBox, cropBox);
  const focalInOutput = mapSourceBoxIntoCrop(focalBox, cropBox);
  const placements: ImageTextPlacement[] = [
    preferredPlacement,
    ...(["top", "right", "bottom", "left"] as const).filter(
      (placement) => placement !== preferredPlacement,
    ),
  ];
  const candidates = placements.map((placement) => ({
    boxes: finalizePeripheralBoxes(
      getResponsiveVisionSafeBoxes(placement, layoutId),
      subjectInOutput,
      focalInOutput,
    ),
    placement,
  }));

  if (modelBoxes) {
    candidates.unshift({
      boxes: finalizePeripheralBoxes(
        modelBoxes,
        subjectInOutput,
        focalInOutput,
      ),
      placement: preferredPlacement,
    });
  }

  const selected = candidates.sort(
    (left, right) =>
      scoreVisionBoxes(
        left.boxes,
        subjectInOutput,
        focalInOutput,
        left.placement === preferredPlacement,
      ) -
      scoreVisionBoxes(
        right.boxes,
        subjectInOutput,
        focalInOutput,
        right.placement === preferredPlacement,
      ),
  )[0];

  return { ...selected.boxes, recommendedPlacement: selected.placement };
}

function finalizePeripheralBoxes(
  boxes: VisionSafeBoxes,
  subjectBox: NormalizedCompositionBox,
  focalBox: NormalizedCompositionBox,
): VisionSafeBoxes {
  const copyBoxes = [boxes.headlineSafeBox, boxes.ctaSafeBox];
  const logoCandidates = [
    boxes.logoSafeBox,
    { x: 0.05, y: 0.05, width: boxes.logoSafeBox.width, height: boxes.logoSafeBox.height },
    { x: 0.95 - boxes.logoSafeBox.width, y: 0.05, width: boxes.logoSafeBox.width, height: boxes.logoSafeBox.height },
  ];
  const logoSafeBox = choosePeripheralBox(
    logoCandidates,
    copyBoxes,
    subjectBox,
    focalBox,
  );
  const metaCandidates = [
    boxes.metaSafeBox,
    { x: 0.05, y: 0.94 - boxes.metaSafeBox.height, width: boxes.metaSafeBox.width, height: boxes.metaSafeBox.height },
    { x: 0.95 - boxes.metaSafeBox.width, y: 0.94 - boxes.metaSafeBox.height, width: boxes.metaSafeBox.width, height: boxes.metaSafeBox.height },
  ];
  const metaSafeBox = choosePeripheralBox(
    metaCandidates,
    [...copyBoxes, logoSafeBox],
    subjectBox,
    focalBox,
  );

  return { ...boxes, logoSafeBox, metaSafeBox };
}

function choosePeripheralBox(
  candidates: NormalizedCompositionBox[],
  occupied: NormalizedCompositionBox[],
  subjectBox: NormalizedCompositionBox,
  focalBox: NormalizedCompositionBox,
): NormalizedCompositionBox {
  return [...candidates].sort(
    (left, right) =>
      scoreSingleBox(left, occupied, subjectBox, focalBox) -
      scoreSingleBox(right, occupied, subjectBox, focalBox),
  )[0];
}

function scoreSingleBox(
  box: NormalizedCompositionBox,
  occupied: NormalizedCompositionBox[],
  subjectBox: NormalizedCompositionBox,
  focalBox: NormalizedCompositionBox,
): number {
  return (
    overlapRatio(box, expandBox(focalBox, 0.045)) * 180 +
    overlapRatio(box, expandBox(subjectBox, 0.018)) * 28 +
    occupied.reduce((score, other) => score + overlapRatio(box, other) * 120, 0)
  );
}

function scoreVisionBoxes(
  boxes: VisionSafeBoxes,
  subjectBox: NormalizedCompositionBox,
  focalBox: NormalizedCompositionBox,
  usesPreferredPlacement: boolean,
): number {
  const headline = boxes.headlineSafeBox;
  const cta = boxes.ctaSafeBox;
  const allBoxes = [headline, cta, boxes.logoSafeBox, boxes.metaSafeBox];
  const focalAvoidance = expandBox(focalBox, 0.055);
  const subjectAvoidance = expandBox(subjectBox, 0.018);
  let score = usesPreferredPlacement ? 0 : 2.5;

  score += overlapRatio(headline, focalAvoidance) * 260;
  score += overlapRatio(cta, focalAvoidance) * 320;
  score += overlapRatio(headline, subjectAvoidance) * 48;
  score += overlapRatio(cta, subjectAvoidance) * 62;

  allBoxes.forEach((box, index) => {
    score += overlapRatio(box, focalAvoidance) * (index < 2 ? 0 : 160);

    for (let otherIndex = index + 1; otherIndex < allBoxes.length; otherIndex += 1) {
      score += overlapRatio(expandBox(box, 0.012), allBoxes[otherIndex]) * 220;
    }
  });

  return score;
}

function overlapRatio(
  left: NormalizedCompositionBox,
  right: NormalizedCompositionBox,
): number {
  const width = Math.max(
    0,
    Math.min(left.x + left.width, right.x + right.width) -
      Math.max(left.x, right.x),
  );
  const height = Math.max(
    0,
    Math.min(left.y + left.height, right.y + right.height) -
      Math.max(left.y, right.y),
  );
  const intersection = width * height;
  const referenceArea = Math.max(
    0.0001,
    Math.min(left.width * left.height, right.width * right.height),
  );

  return intersection / referenceArea;
}

function expandBox(
  box: NormalizedCompositionBox,
  padding: number,
): NormalizedCompositionBox {
  const x = Math.max(0, box.x - padding);
  const y = Math.max(0, box.y - padding);
  const right = Math.min(1, box.x + box.width + padding);
  const bottom = Math.min(1, box.y + box.height + padding);

  return { x, y, width: right - x, height: bottom - y };
}
