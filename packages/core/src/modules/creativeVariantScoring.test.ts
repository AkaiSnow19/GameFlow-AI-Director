import {
  createCreativeVariantAutoShortlist,
  createCreativeVariantTestPlan,
  scoreCreativeVariant,
  type CreativeVariant,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("scoreCreativeVariant", () => {
  it("scores a production-ready localized variant as strong", () => {
    const score = scoreCreativeVariant(
      createVariant({
        hook:
          "Unlock cursed knight armor and dominate the battle in the first seconds.",
        primaryCopy:
          "A TikTok vertical creative for Vietnam with clear power progression, premium readability, and no misleading gameplay.",
        marketNotes:
          "Vietnam market note: local competitive RPG audience, localized CTA, and Tet-aware visual restraint.",
        localizationNotes:
          "Write and review in Vietnamese with local idioms and CTA strength for Vietnam.",
        abHypothesis:
          "The power progression angle should outperform baseline for TikTok audiences in Vietnam.",
      }),
    );

    expect(score.label).toBe("Strong");
    expect(score.total).toBeGreaterThanOrEqual(80);
    expect(score.dimensions).toHaveLength(5);
  });

  it("flags vague variants as needing review", () => {
    const score = scoreCreativeVariant(
      createVariant({
        hook: "Cool battle.",
        primaryCopy: "Make a cool ad.",
        conceptBrief: "Make a cool video.",
        formatNotes: "Use a platform format.",
        marketNotes: "General market.",
        localizationNotes: "Translate.",
        abHypothesis: "It might work.",
        onScreenText: ["Cool battle"],
        shotList: ["Show hero."],
        comfyPromptDirection: "fantasy ad",
        constraintsChecklist: ["Channel: TikTok"],
      }),
    );

    expect(score.total).toBeLessThan(62);
    expect(score.label).toBe("Weak");
  });
});

describe("createCreativeVariantTestPlan", () => {
  it("ranks shortlisted variants by score and assigns a lead candidate", () => {
    const strongVariant = createVariant({
      name: "TikTok Vietnam Variant 1: Power Progression",
      hook:
        "Unlock cursed knight armor and dominate the battle in the first seconds.",
    });
    const weakVariant = createVariant({
      name: "TikTok Vietnam Variant 2: Vague Concept",
      hook: "Cool battle.",
      primaryCopy: "Make a cool ad.",
      conceptBrief: "Make a cool video.",
      formatNotes: "Use a platform format.",
      marketNotes: "General market.",
      localizationNotes: "Translate.",
      abHypothesis: "It might work.",
      onScreenText: ["Cool battle"],
      shotList: ["Show hero."],
      comfyPromptDirection: "fantasy ad",
      constraintsChecklist: ["Channel: TikTok"],
    });

    const plan = createCreativeVariantTestPlan([weakVariant, strongVariant]);

    expect(plan.cells).toHaveLength(2);
    expect(plan.cells[0]).toMatchObject({
      id: "Cell A",
      rank: 1,
      role: "Lead candidate",
      variant: { name: "TikTok Vietnam Variant 1: Power Progression" },
    });
    expect(plan.cells[1].role).toBe("Hold for revision");
    expect(plan.primaryKpi).toContain("CTR");
    expect(plan.recommendation).toContain(strongVariant.name);
  });

  it("returns an empty plan when no variants are shortlisted", () => {
    const plan = createCreativeVariantTestPlan([]);

    expect(plan.cells).toEqual([]);
    expect(plan.recommendation).toBe("Shortlist variants before creating a test plan.");
  });
});

describe("createCreativeVariantAutoShortlist", () => {
  it("selects the strongest non-blocked variant per channel-market target", () => {
    const strongVariant = createVariant({
      name: "TikTok Vietnam Variant 1: Power Progression",
      hook: "Unlock cursed knight armor and dominate the battle.",
    });
    const lowerVariant = createVariant({
      name: "TikTok Vietnam Variant 2: Vague Concept",
      hook: "Cool battle.",
      primaryCopy: "Make a TikTok ad for Vietnam.",
      conceptBrief: "Make a cool video for Vietnam.",
      formatNotes: "Use a vertical TikTok format.",
      marketNotes: "Vietnam market.",
      localizationNotes: "Translate for Vietnam.",
      abHypothesis: "It might work in Vietnam.",
    });
    const facebookVariant = createVariant({
      name: "Facebook Thailand Variant 1: Feed Hook",
      channel: "Facebook",
      market: "Thailand",
      hook: "Unlock cursed knight armor for Thailand players.",
      primaryCopy:
        "A Facebook feed creative for Thailand with readable power progression and no misleading gameplay.",
      formatNotes: "Use feed/Reels framing and safe overlay space.",
      marketNotes: "Thailand market note with localized CTA and social proof.",
      localizationNotes: "Write and review in Thai for Thailand.",
      abHypothesis:
        "The power progression angle should outperform baseline for Facebook audiences in Thailand.",
    });

    const shortlist = createCreativeVariantAutoShortlist(
      [lowerVariant, strongVariant, facebookVariant],
      {
        baselineCreativeNotes:
          "Baseline shows the hero but does not explain the reward quickly.",
      },
    );

    expect(shortlist.shortlistedVariantKeys).toEqual([
      "TikTok-Vietnam-TikTok Vietnam Variant 1: Power Progression",
      "Facebook-Thailand-Facebook Thailand Variant 1: Feed Hook",
    ]);
    expect(shortlist.summary).toMatchObject({
      selectedCount: 2,
      targetCount: 2,
      baselineCompared: true,
    });
    expect(shortlist.recommendations.find((item) => item.selected)?.reason).toContain(
      "final campaign test pack",
    );
    expect(
      shortlist.recommendations.find((item) => item.selected)?.baselineComparison,
    ).toContain("Against the baseline");
  });

  it("selects the strongest repair lead when every reviewed variant is blocked", () => {
    const blockedVariant = createVariant({
      hook: "This hook is definitely too long for the strict parsed target limit.",
    });

    const shortlist = createCreativeVariantAutoShortlist([blockedVariant], {
      targetVariants: [
        {
          channel: "TikTok",
          market: "Vietnam",
          hookLimit: "Maximum 12 characters",
        },
      ],
    });

    expect(shortlist.shortlistedVariantKeys).toEqual([
      "TikTok-Vietnam-TikTok Vietnam Variant 1: Power Progression",
    ]);
    expect(shortlist.summary.blockedCount).toBe(1);
    expect(shortlist.recommendations[0]).toMatchObject({
      selected: true,
      nextAction:
        "Repair failed compliance checks, then prepare the layout preview for the final test pack.",
    });
  });

  it("keeps the final campaign shortlist focused when many targets exist", () => {
    const variants = [
      "Vietnam",
      "Thailand",
      "Indonesia",
      "Singapore",
      "Hong Kong",
      "Taiwan",
      "Philippines",
    ].flatMap((market) =>
      ["TikTok", "Facebook", "YouTube"].map((channel) =>
        createVariant({
          name: `${channel} ${market} Variant 1: Power Progression`,
          channel,
          market,
          hook: `Unlock firepower and dominate the battle in ${market}.`,
          primaryCopy: `A ${channel} creative for ${market} with readable action, local market relevance, and no misleading gameplay.`,
          formatNotes: `Use ${channel} safe framing, fast opening motion, and clear overlay space.`,
          marketNotes: `${market} market note with localized CTA and competitive player motivation.`,
          localizationNotes: `Write and review for ${market} with local CTA strength.`,
          abHypothesis: `The power progression angle should outperform baseline for ${channel} audiences in ${market}.`,
        }),
      ),
    );

    const shortlist = createCreativeVariantAutoShortlist(variants, {
      baselineCreativeNotes: "Baseline has strong key art but weak first-second clarity.",
    });

    expect(shortlist.summary).toMatchObject({
      targetCount: 21,
      reviewedCount: 21,
      maxSelected: 6,
      selectedCount: 6,
    });
    expect(shortlist.shortlistedVariantKeys).toHaveLength(6);
    expect(
      new Set(
        shortlist.recommendations
          .filter((recommendation) => recommendation.selected)
          .map((recommendation) => recommendation.channel),
      ).size,
    ).toBe(3);
    expect(
      shortlist.recommendations.find(
        (recommendation) =>
          !recommendation.selected &&
          recommendation.nextAction.includes("backup challenger"),
      ),
    ).toBeDefined();
  });
});

function createVariant(
  overrides: Partial<CreativeVariant> = {},
): CreativeVariant {
  return {
    name: "TikTok Vietnam Variant 1: Power Progression",
    channel: "TikTok",
    market: "Vietnam",
    angle: "power progression",
    hook: "Unlock cursed knight armor and dominate the battle.",
    primaryCopy:
      "A TikTok vertical creative for Vietnam with power progression and readable game footage.",
    cta: "Play now",
    onScreenText: ["Unlock cursed armor", "Power Progression", "Play now"],
    conceptBrief:
      "Create a dark fantasy action RPG marketing beat for Vietnam with premium, readable action.",
    shotList: [
      "Open with a readable hero frame.",
      "Cut to a power progression beat.",
      "End with a TikTok-appropriate CTA frame.",
    ],
    renderDirection:
      "Use a readable focal point, production lighting, and a strong game-marketing composition.",
    comfyPromptDirection:
      "dark fantasy action RPG, cursed knight armor, TikTok game marketing creative, Vietnam localization cues, vertical frame",
    formatNotes:
      "Use vertical framing, fast readability, and safe space for TikTok overlay UI.",
    marketNotes:
      "Vietnam market note: local RPG audiences respond to competitive progression and clear status upgrades.",
    localizationNotes:
      "Write and review in Vietnamese. Adapt idioms and CTA strength for Vietnam.",
    abHypothesis:
      "The power progression angle should outperform baseline for TikTok audiences in Vietnam.",
    constraintsChecklist: [
      "Channel: TikTok",
      "Market: Vietnam",
      "No misleading gameplay",
    ],
    ...overrides,
  };
}
