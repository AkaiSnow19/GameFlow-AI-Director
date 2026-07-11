import {
  createLocalOpenAiCompatibleDirector,
  listLocalOpenAiCompatibleModels,
} from "@gameflow/local-runtime";
import { gameflowDirectorProfile } from "@gameflow/core";
import { describe, expect, it, vi } from "vitest";

describe("createLocalOpenAiCompatibleDirector", () => {
  it("calls a local OpenAI-compatible chat endpoint and parses the plan", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Generate localized creative variants.",
                steps: [
                  {
                    id: "generate-variants",
                    title: "Generate variants",
                    rationale: "The UA team needs A/B-ready options.",
                    toolId: "growth.creative-variant-generator",
                    parameters: {},
                    requiresConfirmation: true,
                  },
                ],
                assumptions: [],
                questions: [],
                safetyNotes: ["Use local model only."],
              }),
            },
          },
        ],
      }),
    );

    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "local-gemma",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const plan = await director.proposePlan({
      userRequest: "Create localized variants.",
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    expect(fetcher).toHaveBeenCalledOnce();
    const calls = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0]?.[0]).toBe(
      "http://127.0.0.1:1234/v1/chat/completions",
    );
    const requestInit = calls[0]?.[1];
    expect(String(requestInit.body)).toContain(gameflowDirectorProfile.name);
    expect(plan.steps[0].toolId).toBe("growth.creative-variant-generator");
  });

  it("sends current plan and feedback when revising a local Director plan", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Revised for Vietnam market.",
                campaignUpdates: {
                  market: "Vietnam",
                  locale: "Vietnamese",
                },
                steps: [
                  {
                    id: "generate-variants",
                    title: "Generate Vietnam-focused variants",
                    rationale: "The feedback asks for stronger market focus.",
                    toolId: "growth.creative-variant-generator",
                    parameters: {},
                    requiresConfirmation: true,
                  },
                ],
                assumptions: [],
                questions: [],
                safetyNotes: [],
              }),
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "local-gemma",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const plan = await director.revisePlan({
      currentPlan: {
        summary: "Initial plan.",
        campaignUpdates: {},
        steps: [],
        assumptions: [],
        questions: [],
        safetyNotes: [],
      },
      feedback: "Make it more Vietnam market focused.",
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    const calls = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    const requestBody = String(calls[0]?.[1].body);

    expect(requestBody).toContain("Make it more Vietnam market focused.");
    expect(requestBody).toContain("Initial plan.");
    expect(plan.summary).toContain("Vietnam");
    expect(plan.campaignUpdates).toMatchObject({
      market: "Vietnam",
      locale: "Vietnamese",
    });
  });

  it("refines a selected variant with a local model response", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Made the variant more heroic and less horror-led.",
                revisedVariant: {
                  hook: "Rise as the heroic knight Vietnam needs.",
                  primaryCopy:
                    "Heroic armor progression reframed for a brighter TikTok read.",
                  onScreenText: ["Rise as the hero", "Upgrade now", "Play now"],
                },
                safetyNotes: ["Review localization before launch."],
              }),
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "google/gemma-4-e4b",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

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

    const calls = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    const requestBody = String(calls[0]?.[1].body);

    expect(requestBody).toContain("Make this more heroic");
    expect(revision.summary).toContain("heroic");
    expect(revision.revisedVariant.channel).toBe("TikTok");
    expect(revision.revisedVariant.hook).toBe(
      "Rise as the heroic knight Vietnam needs.",
    );
    expect(revision.revisedVariant.conceptBrief).toContain("cursed battle");
  });

  it("sends a compact source image to the local vision model and validates composition boxes", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Hero is clear on the left; reserve the right for the hook.",
                confidence: "high",
                recommendedPlacement: "right",
                textTone: "light",
                subjectBox: { x: 0.12, y: 0.2, width: 0.42, height: 0.62 },
                focalBox: { x: 0.21, y: 0.21, width: 0.2, height: 0.22 },
                cropBox: { x: 0.08, y: 0, width: 0.84, height: 1 },
                headlineSafeBox: { x: 0.62, y: 0.28, width: 0.3, height: 0.2 },
                ctaSafeBox: { x: 0.65, y: 0.57, width: 0.24, height: 0.08 },
                logoSafeBox: { x: 0.05, y: 0.05, width: 0.2, height: 0.08 },
                metaSafeBox: { x: 0.62, y: 0.9, width: 0.32, height: 0.05 },
                safetyNotes: [],
              }),
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "google/gemma-4-e4b",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const analysis = await director.analyzeComposition({
      imageDataUrl: "data:image/png;base64,c291cmNlLWltYWdl",
      variant: {
        name: "TikTok Vietnam Variant 1",
        channel: "TikTok",
        market: "Vietnam",
        angle: "instant hook",
        hook: "Stop the scroll.",
        primaryCopy: "Arcade legend returns.",
        cta: "Play now",
        onScreenText: ["Stop. Power. Up."],
        conceptBrief: "Hero on the left against an explosive battlefield.",
        shotList: ["Hero", "Action", "CTA"],
        renderDirection: "Readable hero framing.",
        comfyPromptDirection: "Arcade action hero.",
        formatNotes: "Vertical-first.",
        marketNotes: "Vietnam mobile-first.",
        localizationNotes: "Review Vietnamese copy.",
        abHypothesis: "Clear hero improves intent.",
        constraintsChecklist: ["Channel: TikTok"],
      },
      target: {
        layoutId: "9:16",
        placement: "TikTok / Reels / Shorts",
      },
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    const calls = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    const requestBody = String(calls[0]?.[1].body);

    expect(requestBody).toContain('"type":"image_url"');
    expect(requestBody).toContain("data:image/png;base64,c291cmNlLWltYWdl");
    expect(requestBody).toContain("propose_ua_creative_composition");
    expect(analysis.subjectBox).toEqual({ x: 0.12, y: 0.2, width: 0.42, height: 0.62 });
    expect(analysis.focalBox).toEqual({ x: 0.21, y: 0.21, width: 0.2, height: 0.22 });
    expect(analysis.cropBox).toEqual({ x: 0.08, y: 0, width: 0.84, height: 1 });
    expect(analysis.recommendedPlacement).toBe("right");
  });

  it("normalizes common local vision response variations before returning a proposal", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "General vertical fallback.",
                confidence: 0.85,
                recommendedPlacement: "TikTok / Reels / Shorts (9:16)",
                textTone: "Urgent, high-energy",
                subjectBox: { x: 0.05, y: 0.15, width: 0.9, height: 0.6 },
                headlineSafeBox: { x: 0.1, y: 0.2, width: 0.8, height: 0.25 },
                ctaSafeBox: { x: 0.15, y: 0.75, width: 0.7, height: 0.15 },
                logoSafeBox: { x: 0.8, y: 0.05, width: 0.15, height: 0.15 },
                safetyNotes: "Model did not identify a detailed subject.",
              }),
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "google/gemma-4-e4b",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const analysis = await director.analyzeComposition({
      imageDataUrl: "data:image/png;base64,c291cmNlLWltYWdl",
      variant: {
        name: "TikTok Vietnam Variant 1",
        channel: "TikTok",
        market: "Vietnam",
        angle: "instant hook",
        hook: "Stop the scroll.",
        primaryCopy: "Arcade legend returns.",
        cta: "Play now",
        onScreenText: ["Stop. Power. Up."],
        conceptBrief: "Hero on an action battlefield.",
        shotList: ["Hero", "Action", "CTA"],
        renderDirection: "Readable hero framing.",
        comfyPromptDirection: "Arcade action hero.",
        formatNotes: "Vertical-first.",
        marketNotes: "Vietnam mobile-first.",
        localizationNotes: "Review Vietnamese copy.",
        abHypothesis: "Clear hero improves intent.",
        constraintsChecklist: ["Channel: TikTok"],
      },
      target: {
        layoutId: "9:16",
        placement: "TikTok / Reels / Shorts",
      },
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    expect(analysis.confidence).toBe("high");
    expect(analysis.recommendedPlacement).toBe("bottom");
    expect(analysis.textTone).toBe("light");
    expect(analysis.safetyNotes).toEqual([
      "Model did not identify a detailed subject.",
    ]);
  });

  it("asks a local model to judge a campaign shortlist", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary:
                  "Selected the clearest TikTok Vietnam lead and held the weaker hook.",
                selectedVariantKeys: ["TikTok-Vietnam-Variant 1"],
                decisions: [
                  {
                    variantKey: "TikTok-Vietnam-Variant 1",
                    recommendation: "select",
                    reason: "Best first-second hook and market fit.",
                    risk: "Localization still needs native review.",
                    metric: "CTR and IPM",
                    nextAction: "Prepare the layout preview.",
                    productionNote: "Use the vertical-safe preview.",
                  },
                ],
                safetyNotes: ["Validate localization before launch."],
              }),
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "google/gemma-4-e4b",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const review = await director.reviewCampaign({
      campaign: {
        winningTheme: "Arcade legend returns with modern firepower",
        channels: ["TikTok"],
        markets: ["Vietnam"],
      },
      candidates: [
        {
          variantKey: "TikTok-Vietnam-Variant 1",
          variantName: "Variant 1",
          channel: "TikTok",
          market: "Vietnam",
          angle: "instant hook",
          hook: "Arcade legend returns.",
          cta: "Chơi ngay",
          score: {
            total: 96,
            maxScore: 105,
            label: "Strong",
          },
          compliance: {
            label: "Ready",
            passed: 7,
            total: 7,
          },
          ruleReason: "Strong rule candidate.",
        },
      ],
      maxSelected: 1,
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [
          {
            id: "growth.creative-variant-generator",
            name: "Generate Creative Variants",
            description: "Large tool schema that should not be sent to review.",
            inputSchema: {},
          },
        ],
      },
    });

    const calls = fetcher.mock.calls as unknown as Array<[string, RequestInit]>;
    const requestBody = String(calls[0]?.[1].body);

    expect(requestBody).toContain("Arcade legend returns");
    expect(requestBody).toContain("TikTok-Vietnam-Variant 1");
    expect(requestBody).not.toContain("availableTools");
    expect(requestBody).not.toContain("Large tool schema");
    expect(requestBody).toContain("select_final_ab_test_pack");
    expect(requestBody).toContain("risk");
    expect(requestBody).toContain("metric");
    expect(review.selectedVariantKeys).toEqual(["TikTok-Vietnam-Variant 1"]);
    expect(review.decisions[0]?.recommendation).toBe("select");
    expect(review.decisions[0]?.metric).toBe("CTR and IPM");
  });

  it("accepts slightly messy campaign review JSON from a local model", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: {
              content:
                'Here is the JSON:\n{"summary":"Selected a repair lead.","decisions":[{"variantKey":"TikTok-Vietnam-Variant 1","recommendation":"selected","reason":"Best available candidate.","nextAction":"Repair hook length."}],"safetyNotes":[]}',
            },
          },
        ],
      }),
    );
    const director = createLocalOpenAiCompatibleDirector(
      {
        provider: "local-openai-compatible",
        baseUrl: "http://127.0.0.1:1234/v1",
        model: "google/gemma-4-e4b",
        temperature: 0.2,
      },
      fetcher as unknown as typeof fetch,
    );

    const review = await director.reviewCampaign({
      campaign: {
        winningTheme: "Arcade legend returns with modern firepower",
        channels: ["TikTok"],
        markets: ["Vietnam"],
      },
      candidates: [
        {
          variantKey: "TikTok-Vietnam-Variant 1",
          variantName: "Variant 1",
          channel: "TikTok",
          market: "Vietnam",
          angle: "instant hook",
          hook: "Arcade legend returns.",
          cta: "Chơi ngay",
          score: {
            total: 80,
            maxScore: 105,
            label: "Needs review",
          },
          compliance: {
            label: "Blocked",
            passed: 5,
            total: 7,
          },
          ruleReason: "Best blocked candidate.",
        },
      ],
      maxSelected: 1,
      context: {
        projectName: "UA Variant Campaign",
        selectedAssetIds: [],
        availableTools: [],
      },
    });

    expect(review.selectedVariantKeys).toEqual(["TikTok-Vietnam-Variant 1"]);
    expect(review.decisions[0]?.recommendation).toBe("select");
  });

  it("lists local models from the configured base URL", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        data: [{ id: "gemma-4-12b-it-qat" }],
      }),
    );

    const models = await listLocalOpenAiCompatibleModels(
      "http://127.0.0.1:5173/lmstudio/v1",
      fetcher as unknown as typeof fetch,
    );

    expect(fetcher).toHaveBeenCalledWith(
      "http://127.0.0.1:5173/lmstudio/v1/models",
      undefined,
    );
    expect(models[0]?.id).toBe("gemma-4-12b-it-qat");
  });

  it("reports an actionable message when the browser cannot fetch the model server", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(
      listLocalOpenAiCompatibleModels(
        "http://127.0.0.1:1234/v1",
        fetcher as unknown as typeof fetch,
      ),
    ).rejects.toThrow("use http://127.0.0.1:5173/lmstudio/v1");
  });
});
