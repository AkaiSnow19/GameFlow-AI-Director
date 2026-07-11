import type { ImageTextPlacement } from "./imageLayoutAnalysis";
import type {
  PreviewPngBackgroundFit,
  PreviewPngBoxPreset,
  PreviewPngCompositionOverrides,
  PreviewPngCopyBackingStyle,
  PreviewPngTextStyle,
} from "./previewPngExport";

export type CreativePreviewTemplateId =
  | "launch-poster"
  | "event-banner"
  | "character-offer"
  | "cinematic-update";

export type CreativePreviewTemplate = {
  id: CreativePreviewTemplateId;
  name: string;
  description: string;
  boxPreset: PreviewPngBoxPreset;
  copyBackingStyle: PreviewPngCopyBackingStyle;
  backgroundFit: PreviewPngBackgroundFit;
  textPlacement: ImageTextPlacement | "auto";
  textStyle: PreviewPngTextStyle;
  compositionOverrides: PreviewPngCompositionOverrides;
};

export const creativePreviewTemplates: CreativePreviewTemplate[] = [
  {
    id: "launch-poster",
    name: "Launch poster",
    description: "Bold hero-first layout for launch and install intent.",
    boxPreset: "balanced",
    copyBackingStyle: "soft-gradient",
    backgroundFit: "cover",
    textPlacement: "auto",
    textStyle: "action",
    compositionOverrides: {
      headline: { size: "large" },
      cta: { size: "medium" },
    },
  },
  {
    id: "event-banner",
    name: "Event banner",
    description: "Wide readable copy block for updates, events, and seasonal beats.",
    boxPreset: "compact-side",
    copyBackingStyle: "text-plate",
    backgroundFit: "cover",
    textPlacement: "right",
    textStyle: "clean",
    compositionOverrides: {
      headline: { horizontal: "right", size: "medium" },
      subline: { horizontal: "right", size: "small" },
      cta: { horizontal: "right", size: "small" },
    },
  },
  {
    id: "character-offer",
    name: "Character offer",
    description: "Lower offer plate for character, skin, bundle, and reward promos.",
    boxPreset: "bold-lower",
    copyBackingStyle: "bottom-banner",
    backgroundFit: "cover",
    textPlacement: "bottom",
    textStyle: "fantasy",
    compositionOverrides: {
      headline: { horizontal: "center", size: "large" },
      cta: { horizontal: "center", size: "large" },
      subline: { horizontal: "center", size: "medium" },
    },
  },
  {
    id: "cinematic-update",
    name: "Cinematic update",
    description: "Clean side title system for maps, updates, and trailer key art.",
    boxPreset: "compact-side",
    copyBackingStyle: "soft-gradient",
    backgroundFit: "cover",
    textPlacement: "left",
    textStyle: "fantasy",
    compositionOverrides: {
      headline: { horizontal: "left", size: "large" },
      subline: { horizontal: "left", size: "small" },
      cta: { horizontal: "left", size: "small" },
    },
  },
];

export function getCreativePreviewTemplate(
  templateId: CreativePreviewTemplateId,
): CreativePreviewTemplate {
  return (
    creativePreviewTemplates.find((template) => template.id === templateId) ??
    creativePreviewTemplates[0]
  );
}
