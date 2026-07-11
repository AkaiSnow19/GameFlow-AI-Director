import type { AssetRecord, CreativeVariant } from "@gameflow/core";
import { describe, expect, it } from "vitest";
import {
  areVariantKeySetsEqual,
  deriveApprovedCandidateSelection,
  doesMiraReviewMatchCompareSet,
  getCreativeVariantKey,
  getValidApprovedCandidateKeys,
  getValidApprovedCandidateVariants,
} from "./variantWorkflowState";

describe("variant workflow state", () => {
  it("resolves approved candidates in approval order", () => {
    const first = createVariant("Variant 1");
    const second = createVariant("Variant 2");
    const asset = createVariantPackAsset({
      approvedTestPlan: {
        approvedAt: "2026-07-10T10:00:00.000Z",
        candidateKeys: [getCreativeVariantKey(second), getCreativeVariantKey(first)],
        source: "artist-approved",
      },
    });

    const selection = deriveApprovedCandidateSelection(asset, [first, second]);

    expect(selection).toMatchObject({
      approvalFound: true,
      approvedAt: "2026-07-10T10:00:00.000Z",
      source: "artist-approved",
      candidateKeys: [getCreativeVariantKey(second), getCreativeVariantKey(first)],
      variants: [second, first],
      missingCandidateKeys: [],
      invalidCandidateKeyCount: 0,
      isStale: false,
      isValid: true,
    });
    expect(getValidApprovedCandidateKeys(asset, [first, second])).toEqual(
      selection.candidateKeys,
    );
    expect(getValidApprovedCandidateVariants(asset, [first, second])).toEqual([
      second,
      first,
    ]);
  });

  it("surfaces a partially stale approval without losing its valid candidates", () => {
    const current = createVariant("Variant 1");
    const missingKey = "TikTok-Vietnam-Removed variant";
    const asset = createVariantPackAsset({
      approvedTestPlan: {
        candidateKeys: [getCreativeVariantKey(current), missingKey],
      },
    });

    expect(deriveApprovedCandidateSelection(asset, [current])).toMatchObject({
      candidateKeys: [getCreativeVariantKey(current)],
      variants: [current],
      missingCandidateKeys: [missingKey],
      isStale: true,
      isValid: false,
    });
    expect(getValidApprovedCandidateKeys(asset, [current])).toEqual([]);
    expect(getValidApprovedCandidateVariants(asset, [current])).toEqual([]);
  });

  it("handles absent and malformed approval metadata safely", () => {
    const current = createVariant("Variant 1");

    expect(
      deriveApprovedCandidateSelection(createVariantPackAsset({}), [current]),
    ).toMatchObject({
      approvalFound: false,
      candidateKeys: [],
      isStale: false,
      isValid: false,
    });
    expect(
      deriveApprovedCandidateSelection(
        createVariantPackAsset({
          approvedTestPlan: { candidateKeys: [getCreativeVariantKey(current), 42] },
        }),
        [current],
      ),
    ).toMatchObject({
      approvalFound: true,
      candidateKeys: [getCreativeVariantKey(current)],
      invalidCandidateKeyCount: 1,
      isStale: true,
      isValid: false,
    });
  });

  it("compares variant keys as order-independent, duplicate-insensitive sets", () => {
    expect(areVariantKeySetsEqual(["a", "b"], ["b", "a"])).toBe(true);
    expect(areVariantKeySetsEqual(["a", "a", "b"], ["b", "a"])).toBe(true);
    expect(areVariantKeySetsEqual(["a", "b"], ["a", "c"])).toBe(false);
  });

  it("matches Mira's non-empty selection to the current compare set", () => {
    const asset = createVariantPackAsset({
      miraCampaignReview: { selectedVariantKeys: ["candidate-b", "candidate-a"] },
      shortlistedVariantKeys: ["candidate-a", "candidate-b"],
    });

    expect(doesMiraReviewMatchCompareSet(asset)).toBe(true);
    expect(doesMiraReviewMatchCompareSet(asset, ["candidate-b", "candidate-a"])).toBe(
      true,
    );
    expect(doesMiraReviewMatchCompareSet(asset, ["candidate-a"])).toBe(false);
    expect(
      doesMiraReviewMatchCompareSet(
        createVariantPackAsset({
          miraCampaignReview: { selectedVariantKeys: [] },
          shortlistedVariantKeys: [],
        }),
      ),
    ).toBe(false);
  });

  it("accepts either the reviewed input set or Mira's applied selection", () => {
    const asset = createVariantPackAsset({
      miraCampaignReview: {
        reviewedVariantKeys: ["candidate-a", "candidate-b", "candidate-c"],
        selectedVariantKeys: ["candidate-a", "candidate-c"],
      },
      shortlistedVariantKeys: ["candidate-c", "candidate-b", "candidate-a"],
    });

    expect(doesMiraReviewMatchCompareSet(asset)).toBe(true);
    expect(
      doesMiraReviewMatchCompareSet(asset, ["candidate-a", "candidate-c"]),
    ).toBe(true);
    expect(doesMiraReviewMatchCompareSet(asset, ["candidate-b"])).toBe(false);
  });
});

function createVariant(name: string): CreativeVariant {
  return {
    name,
    channel: "TikTok",
    market: "Vietnam",
    angle: "instant hook",
    hook: "Stop the scroll.",
    primaryCopy: "Arcade action returns.",
    cta: "Play now",
    onScreenText: ["Stop. Power up."],
    conceptBrief: "Open on the hero and reveal the action beat.",
    shotList: ["Open on hero"],
    renderDirection: "Use a readable action frame.",
    comfyPromptDirection: "Create a polished arcade action key visual.",
    formatNotes: "Use a vertical mobile-first frame.",
    marketNotes: "Localize for Vietnam.",
    localizationNotes: "Keep the CTA concise.",
    abHypothesis: "The direct hook should improve first-look relevance.",
    constraintsChecklist: ["Protect the hero identity"],
  };
}

function createVariantPackAsset(metadata: Record<string, unknown>): AssetRecord {
  return {
    id: "variant-pack-1",
    kind: "metadata",
    name: "Variant pack",
    metadata,
    tags: ["creative-variant-pack"],
    version: 1,
    parentAssetIds: [],
    createdAt: "2026-07-10T00:00:00.000Z",
    updatedAt: "2026-07-10T00:00:00.000Z",
    status: "generated",
  };
}
