import { describe, expect, it } from "vitest";
import {
  getRequestedCandidateCount,
  getRequestedMarketQuotas,
  getRequestedReviewSelectionConstraints,
  getRequestedTargetPairs,
  isMiraReviewRequest,
  isMiraReviewStageRequest,
  isMiraVariantRefinementRequest,
  preserveArtistCompareSetByDefault,
  shouldApplyMiraSelectionToCompareSet,
} from "./useProjectWorkspace";

describe("Mira review chat intent", () => {
  it("recognizes an informal request to pick an approval draft", () => {
    const message = "Could you help me to pick up 2 approve for me";

    expect(isMiraReviewRequest(message)).toBe(true);
    expect(getRequestedCandidateCount(message)).toBe(2);
  });

  it("reads written candidate counts", () => {
    expect(
      getRequestedCandidateCount("Choose the three strongest candidates"),
    ).toBe(3);
  });

  it("recognizes plural winner and candidate commands from chat", () => {
    expect(isMiraReviewRequest("Pick 3 winners")).toBe(true);
    expect(isMiraReviewRequest("Pick 3 final candidates")).toBe(true);
    expect(getRequestedCandidateCount("Pick 3 final candidates")).toBe(3);
  });

  it("recognizes short count-only commands inside the Review stage", () => {
    expect(isMiraReviewStageRequest("Pick 1")).toBe(true);
    expect(isMiraReviewStageRequest("Choose 4")).toBe(true);
    expect(getRequestedCandidateCount("Choose 4")).toBe(4);
  });

  it("understands exact channel and market target pairs", () => {
    const targets = [
      { channel: "TikTok", market: "Vietnam" },
      { channel: "TikTok", market: "Thailand" },
      { channel: "Facebook", market: "Thailand" },
      { channel: "Social Feed", market: "Indonesia" },
    ];
    const message = "Pick only Tik Tok Vietnam and Facebook Thailand";

    expect(isMiraReviewStageRequest(message)).toBe(true);
    expect(getRequestedTargetPairs(message, targets)).toEqual([
      { channel: "TikTok", market: "Vietnam" },
      { channel: "Facebook", market: "Thailand" },
    ]);
    expect(
      getRequestedReviewSelectionConstraints(
        message,
        ["Vietnam", "Thailand", "Indonesia"],
        targets,
      ),
    ).toEqual({
      maxSelected: 2,
      marketQuotas: {},
      targetPairs: [
        { channel: "TikTok", market: "Vietnam" },
        { channel: "Facebook", market: "Thailand" },
      ],
    });
  });

  it("distinguishes a compare-set edit from a recommendation-only request", () => {
    expect(shouldApplyMiraSelectionToCompareSet("Pick 3 winners")).toBe(true);
    expect(
      shouldApplyMiraSelectionToCompareSet("Recommend the best A/B plan"),
    ).toBe(false);
  });

  it("preserves an artist-expanded compare set during a default approval review", () => {
    expect(preserveArtistCompareSetByDefault({}, 7)).toEqual({ maxSelected: 7 });
    expect(
      preserveArtistCompareSetByDefault({ maxSelected: 3 }, 7),
    ).toEqual({ maxSelected: 3 });
  });

  it("recognizes focused creative refinement instructions", () => {
    expect(isMiraVariantRefinementRequest("Make the hook punchier")).toBe(true);
    expect(isMiraVariantRefinementRequest("Shorten this CTA")).toBe(true);
    expect(isMiraVariantRefinementRequest("Why is the score lower?")).toBe(false);
  });

  it("recognizes a market-scoped selection request and reads its exact mix", () => {
    const message =
      "Pick 3 best market, two from Vietnam and 1 from Thailand";

    expect(isMiraReviewRequest(message)).toBe(true);
    expect(
      getRequestedMarketQuotas(message, ["Vietnam", "Thailand", "Indonesia"]),
    ).toEqual({
      Vietnam: 2,
      Thailand: 1,
    });
    expect(
      getRequestedReviewSelectionConstraints(message, ["Vietnam", "Thailand"]),
    ).toEqual({
      maxSelected: 3,
      marketQuotas: {
        Vietnam: 2,
        Thailand: 1,
      },
      targetPairs: [],
    });
  });

  it("derives the total from market quotas when no separate total is given", () => {
    expect(
      getRequestedReviewSelectionConstraints(
        "Choose two from Vietnam and one from Thailand",
        ["Vietnam", "Thailand"],
      ),
    ).toMatchObject({
      maxSelected: 3,
      marketQuotas: { Vietnam: 2, Thailand: 1 },
    });
  });

  it("does not treat an ordinary explanation question as a review command", () => {
    expect(isMiraReviewRequest("Why is this score lower?")).toBe(false);
  });
});
