import {
  creativeVariantGeneratorModule,
  getRegisteredDirectorPlanToolSteps,
  planStepMentionsCreativeVariants,
  type DirectorPlan,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("director plan execution helpers", () => {
  it("keeps only plan steps that reference registered workflow modules", () => {
    const plan: DirectorPlan = {
      summary: "Run approved tools.",
      campaignUpdates: {},
      steps: [
        {
          id: "known",
          title: "Generate creative variants",
          rationale: "Create A/B-ready variants.",
          toolId: creativeVariantGeneratorModule.id,
          parameters: {},
          requiresConfirmation: true,
        },
        {
          id: "unknown",
          title: "Run unknown tool",
          rationale: "This must not execute.",
          toolId: "unknown.tool",
          parameters: {},
          requiresConfirmation: true,
        },
      ],
      assumptions: [],
      questions: [],
      safetyNotes: [],
    };

    const steps = getRegisteredDirectorPlanToolSteps(plan, [
      creativeVariantGeneratorModule,
    ]);

    expect(steps).toHaveLength(1);
    expect(steps[0]?.module.id).toBe(creativeVariantGeneratorModule.id);
  });

  it("detects creative variant intent when a local model omits toolId", () => {
    expect(
      planStepMentionsCreativeVariants({
        id: "generate",
        title: "Generate Creative Variant Pack",
        rationale: "Turn the campaign theme into TikTok-ready concepts.",
        parameters: {},
        requiresConfirmation: true,
      }),
    ).toBe(true);
  });
});
