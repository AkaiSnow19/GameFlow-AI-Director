import {
  createCreativeVariantAutoShortlist,
  createEmptyProject,
  type AssetRecord,
  type CreativeVariant,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";
import {
  applyReviewSelectionConstraints,
  applyVariantReviewToProject,
  type VariantPackReviewResult,
} from "./useProjectWorkspace";

describe("Mira review selection constraints", () => {
  it("selects the requested total with exact per-market quotas", () => {
    const variants = [
      createVariant("Vietnam Instant", "TikTok", "Vietnam"),
      createVariant("Vietnam Challenge", "Facebook", "Vietnam"),
      createVariant("Thailand Instant", "TikTok", "Thailand"),
      createVariant("Thailand Challenge", "Facebook", "Thailand"),
      createVariant("Indonesia Instant", "Social Feed", "Indonesia"),
    ];
    const autoShortlist = createCreativeVariantAutoShortlist(variants, {});
    const preferredKeys = [
      getVariantKey(variants[4]),
      getVariantKey(variants[1]),
      getVariantKey(variants[3]),
      getVariantKey(variants[0]),
    ];

    const result = applyReviewSelectionConstraints(
      preferredKeys,
      variants,
      autoShortlist.recommendations,
      {
        maxSelected: 3,
        marketQuotas: { Vietnam: 2, Thailand: 1 },
      },
    );

    expect(result.selectedVariantKeys).toEqual([
      getVariantKey(variants[1]),
      getVariantKey(variants[0]),
      getVariantKey(variants[3]),
    ]);
    expect(result.fulfilledMarketQuotas).toEqual({ Vietnam: 2, Thailand: 1 });
    expect(result.unmetConstraints).toEqual([]);
  });

  it("reports an unavailable quota truthfully and fills the remaining slot", () => {
    const variants = [
      createVariant("Vietnam Instant", "TikTok", "Vietnam"),
      createVariant("Thailand Instant", "Facebook", "Thailand"),
      createVariant("Indonesia Instant", "Social Feed", "Indonesia"),
    ];
    const autoShortlist = createCreativeVariantAutoShortlist(variants, {});

    const result = applyReviewSelectionConstraints(
      variants.map(getVariantKey),
      variants,
      autoShortlist.recommendations,
      {
        maxSelected: 3,
        marketQuotas: { Vietnam: 1, Thailand: 2 },
      },
    );

    expect(result.selectedVariantKeys).toHaveLength(3);
    expect(result.fulfilledMarketQuotas).toEqual({ Vietnam: 1, Thailand: 1 });
    expect(result.unmetConstraints).toEqual([
      "Thailand: requested 2, but only 1 eligible candidate was available.",
    ]);
  });

  it("restricts selection to requested channel-market pairs and covers each pair", () => {
    const variants = [
      createVariant("Vietnam Instant", "TikTok", "Vietnam"),
      createVariant("Vietnam Challenge", "TikTok", "Vietnam"),
      createVariant("Thailand Instant", "Facebook", "Thailand"),
      createVariant("Thailand Challenge", "Facebook", "Thailand"),
      createVariant("Thailand TikTok", "TikTok", "Thailand"),
      createVariant("Indonesia Instant", "Social Feed", "Indonesia"),
    ];
    const autoShortlist = createCreativeVariantAutoShortlist(variants, {});

    const result = applyReviewSelectionConstraints(
      variants.map(getVariantKey),
      variants,
      autoShortlist.recommendations,
      {
        maxSelected: 2,
        targetPairs: [
          { channel: "TikTok", market: "Vietnam" },
          { channel: "Facebook", market: "Thailand" },
        ],
      },
    );
    const selected = variants.filter((variant) =>
      result.selectedVariantKeys.includes(getVariantKey(variant)),
    );

    expect(selected).toHaveLength(2);
    expect(selected.map(({ channel, market }) => ({ channel, market }))).toEqual([
      { channel: "TikTok", market: "Vietnam" },
      { channel: "Facebook", market: "Thailand" },
    ]);
  });
});

describe("Mira review project update", () => {
  it("updates the compare set while preserving newer project conversation state", () => {
    const variants = [
      createVariant("Vietnam Instant", "TikTok", "Vietnam"),
      createVariant("Vietnam Challenge", "Facebook", "Vietnam"),
      createVariant("Thailand Instant", "TikTok", "Thailand"),
      createVariant("Thailand Challenge", "Facebook", "Thailand"),
      createVariant("Indonesia Instant", "Social Feed", "Indonesia"),
      createVariant("Philippines Instant", "YouTube", "Philippines"),
    ];
    const selectedVariants = variants.slice(0, 3);
    const selectedVariantKeys = selectedVariants.map(getVariantKey);
    const pack = {
      ...createPack(variants),
      metadata: {
        ...createPack(variants).metadata,
        shortlistedVariantKeys: variants.map(getVariantKey),
      },
    };
    const project = {
      ...createEmptyProject("Agentic Review"),
      assets: [pack],
      directorMessages: [
        {
          id: "message-created-during-review",
          sender: "user" as const,
          content: "Pick three candidates",
          createdAt: "2026-07-11T02:00:00.000Z",
        },
      ],
    };
    const autoShortlist = createCreativeVariantAutoShortlist(variants, {});
    const reviewResult: VariantPackReviewResult = {
      source: "rules",
      summary: "Requested market mix: Vietnam 2/2, Thailand 1/1.",
      selectedVariantKeys,
      selectedCandidates: selectedVariants.map((variant) => ({
        variantKey: getVariantKey(variant),
        name: variant.name,
        channel: variant.channel,
        market: variant.market,
      })),
      selectedCount: 3,
      reviewedCount: 6,
      requestedMarketQuotas: { Vietnam: 2, Thailand: 1 },
      fulfilledMarketQuotas: { Vietnam: 2, Thailand: 1 },
      unmetConstraints: [],
    };

    const updated = applyVariantReviewToProject(project, {
      variantPackAssetId: pack.id,
      applyAsDraft: true,
      autoShortlist,
      scope: "all-variants",
      reviewResult,
      reviewedVariantKeys: variants.map(getVariantKey),
      decisions: [],
      model: "local-rule-review",
      timestamp: "2026-07-11T02:00:01.000Z",
    });

    expect(updated.directorMessages).toEqual(project.directorMessages);
    expect(updated.assets[0].metadata.shortlistedVariantKeys).toEqual(
      selectedVariantKeys,
    );
    expect(updated.assets[0].metadata.approvedTestPlan).toBeUndefined();
    expect(updated.assets[0].metadata.miraCampaignReview).toMatchObject({
      selectedVariantKeys,
      requestedMarketQuotas: { Vietnam: 2, Thailand: 1 },
      fulfilledMarketQuotas: { Vietnam: 2, Thailand: 1 },
    });
    expect(project.assets[0].metadata.shortlistedVariantKeys).toEqual(
      variants.map(getVariantKey),
    );
  });
});

function createPack(variants: CreativeVariant[]): AssetRecord {
  return {
    id: "variant-pack",
    kind: "metadata",
    name: "Creative variant pack",
    metadata: {
      type: "creative-variant-pack",
      variants,
      shortlistedVariantKeys: [],
      approvedTestPlan: {
        approvedAt: "2026-07-10T00:00:00.000Z",
        candidateKeys: ["old-candidate"],
        source: "artist-approved",
      },
    },
    tags: ["creative-variant-pack"],
    version: 1,
    parentAssetIds: [],
    createdAt: "2026-07-10T00:00:00.000Z",
    updatedAt: "2026-07-10T00:00:00.000Z",
    status: "generated",
  };
}

function createVariant(
  name: string,
  channel: string,
  market: string,
): CreativeVariant {
  return {
    name,
    channel,
    market,
    angle: name.toLowerCase(),
    hook: `${name}. Play now.`,
    primaryCopy: "Arcade action returns with modern firepower.",
    cta: "Play now",
    onScreenText: [name],
    conceptBrief: "Keep the action hero readable against the battlefield.",
    shotList: ["Open on the hero", "Reveal the CTA"],
    renderDirection: "Use a clean action frame.",
    comfyPromptDirection: "Create a polished arcade action key visual.",
    formatNotes: "Use a channel-ready frame.",
    marketNotes: `Localize for ${market}.`,
    localizationNotes: "Keep the CTA concise.",
    abHypothesis: "The hook should improve first-look relevance.",
    constraintsChecklist: ["Protect the hero identity"],
  };
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}
