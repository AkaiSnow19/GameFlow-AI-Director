import { describe, expect, it } from "vitest";
import {
  creativePreviewTemplates,
  getCreativePreviewTemplate,
} from "./creativePreviewTemplates";

describe("creativePreviewTemplates", () => {
  it("provides stable production template presets", () => {
    expect(creativePreviewTemplates.map((template) => template.id)).toEqual([
      "launch-poster",
      "event-banner",
      "character-offer",
      "cinematic-update",
    ]);

    for (const template of creativePreviewTemplates) {
      expect(template.name).toBeTruthy();
      expect(template.description).toBeTruthy();
      expect(["balanced", "bold-lower", "compact-side"]).toContain(
        template.boxPreset,
      );
      expect(["bottom-banner", "none", "soft-gradient", "text-plate"]).toContain(
        template.copyBackingStyle,
      );
      expect(["action", "fantasy", "clean"]).toContain(template.textStyle);
    }
  });

  it("returns a template by stable ID", () => {
    expect(getCreativePreviewTemplate("character-offer")).toMatchObject({
      id: "character-offer",
      copyBackingStyle: "bottom-banner",
      textPlacement: "bottom",
    });
  });
});
