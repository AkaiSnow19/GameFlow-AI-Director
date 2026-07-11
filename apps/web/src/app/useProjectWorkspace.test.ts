import { describe, expect, it } from "vitest";
import {
  createCampaignUpdateSummary,
  inferCampaignUpdatesFromMessage,
} from "./useProjectWorkspace";

describe("Mira campaign chat helpers", () => {
  it("turns a natural language request into structured campaign updates", () => {
    const updates = inferCampaignUpdatesFromMessage(
      "Make this for Vietnam and Thailand, add Facebook and YouTube, remove Halloween, make it competitive, and create 4 variants.",
      {
        variantCount: 3,
      },
    );

    expect(updates).toMatchObject({
      channel: "Facebook, YouTube",
      market: "Vietnam, Thailand",
      locale: "Vietnamese, Thai",
      seasonalMoment: "",
      playerMotivation: "competition, power progression",
      tone: "cinematic, competitive, high-clarity",
      variantCount: 4,
    });
  });

  it("summarizes campaign field changes for the chat response", () => {
    const summary = createCampaignUpdateSummary(
      {
        channel: "TikTok",
        market: "United States",
        seasonalMoment: "Halloween event",
        variantCount: 3,
      },
      {
        channel: "TikTok, Facebook",
        market: "Vietnam",
        seasonalMoment: "",
        variantCount: 4,
      },
    );

    expect(summary).toEqual([
      "Channel: TikTok -> TikTok, Facebook",
      "Market: United States -> Vietnam",
      "Seasonal moment: Halloween event -> None",
      "Variant count: 3 -> 4",
    ]);
  });

  it("recognizes VNG region market requests from chat", () => {
    const updates = inferCampaignUpdatesFromMessage(
      "Make this for Indonesia, Singapore, Hong Kong, Taiwan and Philippines.",
    );

    expect(updates).toMatchObject({
      market: "Indonesia, Singapore, Hong Kong, Taiwan, Philippines",
      locale:
        "Indonesian, English, Traditional Chinese, English, Traditional Chinese, English, Filipino",
    });
  });

  it("adds an exact channel-market pair without replacing the VNG matrix", () => {
    const updates = inferCampaignUpdatesFromMessage("Add TikTok for Thailand", {
      targetVariants: [
        {
          channel: "TikTok",
          market: "Vietnam",
          ratio: "9:16",
          language: "Vietnamese",
          notes: [],
        },
        {
          channel: "Facebook",
          market: "Thailand",
          ratio: "4:5",
          language: "Thai",
          notes: [],
        },
      ],
    });

    expect(updates.targetVariants).toEqual([
      expect.objectContaining({ channel: "TikTok", market: "Vietnam" }),
      expect.objectContaining({ channel: "Facebook", market: "Thailand" }),
      expect.objectContaining({ channel: "TikTok", market: "Thailand" }),
    ]);
    expect(updates).toMatchObject({
      channel: "TikTok, Facebook",
      market: "Vietnam, Thailand",
      locale: "Vietnamese, Thai",
    });
  });

  it("does not reinterpret review market quotas as campaign target edits", () => {
    expect(
      inferCampaignUpdatesFromMessage(
        "Pick 3 best market, two from Vietnam and 1 from Thailand",
      ),
    ).toEqual({});
  });
});
