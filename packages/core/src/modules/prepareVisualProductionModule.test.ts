import {
  createEmptyProject,
  ModuleRegistry,
  prepareVisualProductionModule,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("prepareVisualProductionModule", () => {
  it("creates a ComfyUI-ready visual production brief asset", async () => {
    const registry = new ModuleRegistry();
    registry.register(prepareVisualProductionModule);

    const result = await registry.get("production.prepare-visual-brief").execute(
      {
        parentVariantPackAssetId: "variant-pack-1",
        variantName: "Variant 1: Local Market Moment",
        angle: "local market moment",
        hook: "Halloween event meets dark fantasy knight armor.",
        conceptBrief: "Show the knight surviving a cursed seasonal battle.",
        shotList: ["Hero frame", "Transformation beat", "CTA reward frame"],
        renderDirection: "Low-angle hero lighting with readable silhouette.",
        comfyPromptDirection:
          "dark fantasy action RPG, cursed knight armor, Halloween event",
        channel: "TikTok",
        market: "United States",
        locale: "English",
      },
      {
        project: createEmptyProject("Production Test"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );

    expect(result.createdAssetIds).toHaveLength(1);
    expect(result.project.assets[0]).toMatchObject({
      kind: "metadata",
      status: "generated",
      parentAssetIds: ["variant-pack-1"],
      metadata: {
        type: "visual-production-brief",
        channel: "TikTok",
        market: "United States",
      },
    });
    expect(result.project.assets[0].content).toContain("ComfyUI Prompt Direction");
    expect(result.project.provenance[0]).toMatchObject({
      moduleId: "production.prepare-visual-brief",
      status: "succeeded",
    });
  });
});
