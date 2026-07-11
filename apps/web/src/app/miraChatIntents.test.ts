import { describe, expect, it } from "vitest";
import {
  inferExplicitCampaignBriefUpdates,
  inferTargetPairEdits,
  isCreativeVariantRunRequest,
  type CampaignTargetPair,
} from "./miraChatIntents";

const existingTargets: CampaignTargetPair[] = [
  {
    channel: "TikTok",
    market: "Vietnam",
    ratio: "9:16",
    hookLimit: "Maximum 55 characters",
    cta: "Choi ngay",
    language: "Vietnamese",
    notes: ["Keep the authored direction"],
  },
  {
    channel: "Facebook",
    market: "Thailand",
    ratio: "4:5",
    language: "Thai",
    notes: [],
  },
];

describe("Mira stage-aware chat intents", () => {
  it("recognizes natural requests to execute creative variants in relevant stages", () => {
    expect(
      isCreativeVariantRunRequest("Please generate the 12 creative variants", "brief"),
    ).toBe(true);
    expect(isCreativeVariantRunRequest("Go ahead and run it", "variants")).toBe(
      true,
    );
    expect(
      isCreativeVariantRunRequest("Please generate the 12 creative variants", "review"),
    ).toBe(false);
    expect(
      isCreativeVariantRunRequest("How are the variants generated?", "brief"),
    ).toBe(false);
  });

  it("extracts explicit winning-theme and brief field assignments", () => {
    expect(
      inferExplicitCampaignBriefUpdates(
        "Please change the winning theme to Arcade rivalry meets modern firepower.",
      ),
    ).toEqual({
      winningTheme: "Arcade rivalry meets modern firepower",
    });

    expect(
      inferExplicitCampaignBriefUpdates(
        "Set tone as bold and competitive\nSet game genre to tactical action RPG",
      ),
    ).toEqual({
      gameGenre: "tactical action RPG",
      tone: "bold and competitive",
    });

    expect(
      inferExplicitCampaignBriefUpdates(
        "Please change the winning theme to be different",
      ),
    ).toEqual({});
  });

  it("adds a target pair while preserving authored pairs and recomputing aggregates", () => {
    const result = inferTargetPairEdits("Add TikTok for Thailand", {
      targetVariants: existingTargets,
    });

    expect(result).toBeDefined();
    expect(result?.changed).toBe(true);
    expect(result?.targetVariants).toHaveLength(3);
    expect(result?.targetVariants[0]).toEqual(existingTargets[0]);
    expect(result?.added[0]).toMatchObject({
      channel: "TikTok",
      market: "Thailand",
      ratio: "9:16",
      hookLimit: "Maximum 55 characters",
      language: "Thai",
      cta: "เล่นเลย",
    });
    expect(result?.campaignUpdates).toMatchObject({
      channel: "TikTok, Facebook",
      market: "Vietnam, Thailand",
      locale: "Vietnamese, Thai",
    });
  });

  it("supports multiple pair changes and removal without replacing other targets", () => {
    const result = inferTargetPairEdits(
      "Remove Facebook for Thailand and add YouTube for Philippines and TikTok for Thailand",
      { targetVariants: existingTargets },
    );

    expect(result?.removed).toEqual([existingTargets[1]]);
    expect(result?.added).toEqual([
      expect.objectContaining({ channel: "YouTube", market: "Philippines" }),
      expect.objectContaining({ channel: "TikTok", market: "Thailand" }),
    ]);
    expect(result?.targetVariants).toEqual([
      existingTargets[0],
      expect.objectContaining({ channel: "YouTube", market: "Philippines" }),
      expect.objectContaining({ channel: "TikTok", market: "Thailand" }),
    ]);
    expect(result?.campaignUpdates).toMatchObject({
      channel: "TikTok, YouTube",
      market: "Vietnam, Philippines, Thailand",
      locale: "Vietnamese, English, Filipino, Thai",
    });
  });

  it("does not reinterpret review quotas as brief or target edits", () => {
    const message = "Pick 3 best winners: 2 from Vietnam and 1 from Thailand";

    expect(inferExplicitCampaignBriefUpdates(message)).toEqual({});
    expect(
      inferTargetPairEdits(message, { targetVariants: existingTargets }),
    ).toBeUndefined();
  });
});
