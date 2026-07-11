import { createMockDirectorModel, gameflowDirectorProfile } from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("createMockDirectorModel", () => {
  it("creates a safe creative variant plan without external calls", async () => {
    const director = createMockDirectorModel();

    const plan = await director.proposePlan({
      userRequest:
        "Turn the winning dark fantasy knight theme into TikTok variants for Thailand.",
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [
          {
            id: "growth.creative-variant-generator",
            name: "Generate Creative Variants",
            description: "Creates variant packs.",
            inputSchema: {},
          },
        ],
      },
    });

    expect(plan.summary).toContain(gameflowDirectorProfile.name);
    expect(plan.steps).toHaveLength(3);
    expect(plan.steps[1]).toMatchObject({
      toolId: "growth.creative-variant-generator",
      requiresConfirmation: true,
    });
    expect(plan.safetyNotes).toContain("Do not execute unknown tools.");
  });

  it("revises an existing plan from user feedback", async () => {
    const director = createMockDirectorModel();
    const plan = await director.proposePlan({
      userRequest: "Create variants for TikTok.",
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [
          {
            id: "growth.creative-variant-generator",
            name: "Generate Creative Variants",
            description: "Creates variant packs.",
            inputSchema: {},
          },
        ],
      },
    });

    const revisedPlan = await director.revisePlan({
      currentPlan: plan,
      feedback: "Make it more Vietnam market focused.",
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [
          {
            id: "growth.creative-variant-generator",
            name: "Generate Creative Variants",
            description: "Creates variant packs.",
            inputSchema: {},
          },
        ],
      },
    });

    expect(revisedPlan.steps[1]?.parameters.request).toContain("Vietnam");
    expect(revisedPlan.campaignUpdates).toMatchObject({
      market: "Vietnam",
      locale: "Vietnamese",
    });
    expect(revisedPlan.steps[1]?.toolId).toBe(
      "growth.creative-variant-generator",
    );
  });

  it("refines a selected variant while preserving the structured fields", async () => {
    const director = createMockDirectorModel();
    const revision = await director.reviseVariant({
      instruction: "Make this more heroic and less horror.",
      variant: {
        name: "TikTok Vietnam Variant 1",
        channel: "TikTok",
        market: "Vietnam",
        angle: "instant hook",
        hook: "Stop the scroll with cursed knight armor.",
        primaryCopy: "Dark knight power framed for TikTok.",
        cta: "Play now",
        onScreenText: ["Stop scrolling", "Play now"],
        conceptBrief: "Show the knight surviving a cursed battle.",
        shotList: ["Open hero frame", "Upgrade beat", "CTA frame"],
        renderDirection: "Readable heroic composition.",
        comfyPromptDirection: "dark fantasy knight, heroic lighting",
        formatNotes: "TikTok: vertical-first 9:16.",
        marketNotes: "Vietnam: mobile-first reward progression.",
        localizationNotes: "Write and review in Vietnamese.",
        abHypothesis: "Heroic framing should improve intent.",
        constraintsChecklist: ["Channel: TikTok", "Market: Vietnam"],
      },
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    expect(revision.summary).toContain(gameflowDirectorProfile.name);
    expect(revision.revisedVariant.channel).toBe("TikTok");
    expect(revision.revisedVariant.hook).toContain("more heroic");
    expect(revision.revisedVariant.constraintsChecklist).toContain(
      "Channel: TikTok",
    );
  });
});
