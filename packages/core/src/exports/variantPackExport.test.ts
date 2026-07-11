import {
  createExportFileName,
  createVariantPackExportPayload,
  type AssetRecord,
  type ProvenanceRecord,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("variant pack export", () => {
  it("creates a stable JSON handoff payload from a generated variant pack", () => {
    const asset = createVariantPackAsset();
    const provenance: ProvenanceRecord = {
      id: "prov-1",
      assetId: asset.id,
      parentAssetIds: [],
      moduleId: "growth.creative-variant-generator",
      moduleVersion: "0.1.0",
      workflowVersion: "mock-growth-variant-0.1.0",
      inputParameters: { winningTheme: "Dark fantasy knight" },
      prompt: "Dark fantasy knight",
      modelIdentifiers: [],
      timestamp: "2026-01-01T00:00:00.000Z",
      status: "succeeded",
    };

    const payload = createVariantPackExportPayload(
      asset,
      provenance,
      new Date("2026-01-02T00:00:00.000Z"),
    );

    expect(payload.schemaVersion).toBe("gameflow.variant-pack.v1");
    expect(payload.exportedAt).toBe("2026-01-02T00:00:00.000Z");
    expect(payload.campaign.channel).toBe("TikTok");
    expect(payload.campaign.channels).toEqual(["TikTok"]);
    expect(payload.campaign.markets).toEqual(["United States"]);
    expect(payload.variants).toEqual([createCreativeVariant()]);
    expect(payload.handoff.summary).toEqual({
      variantCount: 1,
      ready: 0,
      needsReview: 1,
      blocked: 0,
      shortlistedCount: 1,
      recommendedVariantName: "Variant 1",
      recommendedRole: "Lead candidate",
    });
    expect(payload.handoff.targetMatrix).toEqual([
      {
        market: "United States",
        channel: "TikTok",
        ratio: "9:16",
        cta: "Play now",
        hookLimit: "55 characters",
        tone: undefined,
      },
    ]);
    expect(payload.handoff.reviewMatrix[0]).toMatchObject({
      cellId: "Cell A",
      rank: 1,
      variantKey: "TikTok-United States-Variant 1",
      variantName: "Variant 1",
      channel: "TikTok",
      market: "United States",
      role: "Lead candidate",
      compliance: {
        label: "Needs review",
        passed: 6,
        total: 7,
      },
      shortlisted: true,
    });
    expect(payload.handoff.packageFiles).toHaveLength(4);
    expect(payload.handoff.packageFiles[0]).toMatchObject({
      name: "PDF creative handoffs",
    });
    expect(payload.compliance.summary).toEqual({
      ready: 0,
      needsReview: 1,
      blocked: 0,
      total: 1,
    });
    expect(payload.compliance.reports[0]).toMatchObject({
      variantKey: "TikTok-United States-Variant 1",
      variantName: "Variant 1",
      channel: "TikTok",
      market: "United States",
      report: {
        label: "Needs review",
      },
    });
    expect(payload.review).toMatchObject({
      exportedVariantCount: 1,
      shortlistedVariantKeys: ["TikTok-United States-Variant 1"],
    });
    expect(payload.review.autoShortlist).toMatchObject({
      shortlistedVariantKeys: ["TikTok-United States-Variant 1"],
      summary: {
        selectedCount: 1,
      targetCount: 1,
        reviewedCount: 1,
        maxSelected: 6,
        blockedCount: 0,
        baselineCompared: false,
      },
    });
    expect(payload.review.autoShortlist.recommendations[0]).toMatchObject({
      variantKey: "TikTok-United States-Variant 1",
      selected: true,
      reason:
        "Mira selected this for the final campaign test pack because it is the strongest TikTok / United States candidate and improves channel-market coverage.",
    });
    expect(payload.provenance?.moduleId).toBe("growth.creative-variant-generator");
    expect(payload.markdown).toBe("# Creative Variant Pack");
  });

  it("can export a reviewed subset of variants", () => {
    const payload = createVariantPackExportPayload(
      createVariantPackAsset(),
      undefined,
      new Date("2026-01-02T00:00:00.000Z"),
      {
        variants: [{ ...createCreativeVariant(), name: "Variant 2" }],
        markdown: "# Shortlisted",
        previewHandoff: {
          renderer: "gameflow.canvas-preview.v1",
          selectedLayout: {
            id: "9:16",
            name: "Vertical",
          },
          template: {
            id: "launch-poster",
            name: "Launch poster",
          },
        },
        shortlistedVariantKeys: ["TikTok-United States-Variant 2"],
        testPlan: { recommendation: "Test Variant 2 first" },
      },
    );

    expect(payload.variants).toEqual([{ ...createCreativeVariant(), name: "Variant 2" }]);
    expect(payload.handoff.summary).toMatchObject({
      variantCount: 1,
      shortlistedCount: 1,
      recommendedVariantName: "Variant 2",
    });
    expect(payload.handoff.reviewMatrix[0]).toMatchObject({
      variantName: "Variant 2",
      shortlisted: true,
    });
    expect(payload.compliance.summary.total).toBe(1);
    expect(payload.review).toMatchObject({
      exportedVariantCount: 1,
      shortlistedVariantKeys: ["TikTok-United States-Variant 2"],
    });
    expect(payload.review.autoShortlist.shortlistedVariantKeys).toEqual([
      "TikTok-United States-Variant 2",
    ]);
    expect(payload.previewHandoff).toEqual({
      renderer: "gameflow.canvas-preview.v1",
      selectedLayout: {
        id: "9:16",
        name: "Vertical",
      },
      template: {
        id: "launch-poster",
        name: "Launch poster",
      },
    });
    expect(payload.testPlan).toEqual({ recommendation: "Test Variant 2 first" });
    expect(payload.markdown).toBe("# Shortlisted");
  });

  it("creates filesystem-safe export filenames", () => {
    expect(createExportFileName(createVariantPackAsset(), "json")).toBe(
      "tiktok-us-variant-pack-v2.json",
    );
  });
});

function createVariantPackAsset(): AssetRecord {
  return {
    id: "asset-1",
    kind: "metadata",
    name: "TikTok US Variant Pack",
    content: "# Creative Variant Pack",
    metadata: {
      type: "creative-variant-pack",
      winningTheme: "Dark fantasy knight",
      gameGenre: "Action RPG",
      channel: "TikTok",
      channels: ["TikTok"],
      market: "United States",
      markets: ["United States"],
      locale: "English",
      seasonalMoment: "Halloween",
      playerMotivation: "power progression",
      tone: "cinematic",
      variants: [createCreativeVariant()],
      shortlistedVariantKeys: ["TikTok-United States-Variant 1"],
      targetVariants: [
        {
          market: "United States",
          channel: "TikTok",
          ratio: "9:16",
          cta: "Play now",
          hookLimit: "55 characters",
          notes: ["Hero large and centered"],
        },
      ],
      protectedBrandElements: ["hero knight", "red combat vest"],
      forbiddenChanges: ["misleading gameplay"],
    },
    tags: ["growth", "ua"],
    version: 2,
    parentAssetIds: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    status: "generated",
    provenanceId: "prov-1",
  };
}

function createCreativeVariant() {
  return {
    name: "Variant 1",
    channel: "TikTok",
    market: "United States",
    angle: "power progression",
    hook: "Dark fantasy knight returns",
    primaryCopy:
      "Show the hero knight earning power without misleading gameplay claims.",
    cta: "Play now",
    onScreenText: ["Dark fantasy knight returns", "Play now"],
    overlayEyebrow: "First 2 sec hook",
    overlayHeadline: "Dark fantasy knight returns",
    overlaySubline: "Power up now",
    layoutTemplate: "hero-bottom" as const,
    conceptBrief:
      "Create a readable TikTok launch beat for the hero knight with clear power progression.",
    shotList: ["Open on hero knight", "Cut to upgrade beat", "End on CTA"],
    renderDirection:
      "Use a vertical 9:16 frame with the hero knight visible and safe copy space.",
    comfyPromptDirection:
      "dark fantasy knight, hero knight, power progression, vertical 9:16, no misleading gameplay",
    formatNotes: "Use 9:16 TikTok-safe composition.",
    marketNotes: "Keep the United States message direct and readable.",
    localizationNotes: "English copy, short CTA.",
    abHypothesis:
      "A power progression angle should beat the baseline because it clarifies the reward.",
    constraintsChecklist: [
      "Protect hero knight identity.",
      "Do not imply misleading gameplay.",
      "Keep the CTA as Play now.",
    ],
  };
}
