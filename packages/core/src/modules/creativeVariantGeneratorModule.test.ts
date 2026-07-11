import {
  createEmptyProject,
  createCreativeVariantComplianceReport,
  creativeVariantGeneratorModule,
  ModuleRegistry,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("creativeVariantGeneratorModule", () => {
  it("creates an A/B-ready creative variant pack asset", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        baselineCreativeNotes:
          "Baseline creative shows a hero knight but misses the upgrade fantasy.",
        channel: "TikTok",
        market: "United States",
        tone: "cinematic, punchy, high-stakes",
        variantCount: 3,
      },
      {
        project: createEmptyProject("UA Test"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );

    expect(result.createdAssetIds).toHaveLength(1);
    expect(result.project.assets).toHaveLength(1);

    const variantPack = result.project.assets[0];
    expect(variantPack.kind).toBe("metadata");
    expect(variantPack.status).toBe("generated");
    expect(variantPack.tags).toContain("creative-variant");
    expect(variantPack.content).toContain("Creative Variant Pack");
    expect(variantPack.content).toContain("ComfyUI prompt direction");
    expect(variantPack.metadata).toMatchObject({
      type: "creative-variant-pack",
      channel: "TikTok",
      market: "United States",
      brandGuidelines:
        "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
      baselineCreativeNotes:
        "Baseline creative shows a hero knight but misses the upgrade fantasy.",
    });
    expect(Array.isArray(variantPack.metadata.variants)).toBe(true);
    expect(result.project.provenance[0]).toMatchObject({
      moduleId: "growth.creative-variant-generator",
      status: "succeeded",
    });
  });

  it("generates short production overlay copy separately from long strategy copy", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok",
        market: "Vietnam",
        locale: "Vietnamese",
        seasonalMoment: "",
        tone: "cinematic, competitive, high-clarity",
        variantCount: 3,
      },
      {
        project: createEmptyProject("Overlay Copy UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variants = result.project.assets[0].metadata.variants as Array<{
      hook: string;
      overlayEyebrow: string;
      overlayHeadline: string;
      overlaySubline: string;
      layoutTemplate: string;
    }>;

    expect(variants).toHaveLength(3);
    expect(variants[0].hook.length).toBeGreaterThan(variants[0].overlayHeadline.length);
    expect(variants.every((variant) => variant.overlayHeadline.length <= 40)).toBe(
      true,
    );
    expect(variants.every((variant) => variant.overlaySubline.length <= 42)).toBe(
      true,
    );
    expect(variants.map((variant) => variant.layoutTemplate)).toEqual([
      "hero-bottom",
      "hero-bottom",
      "copy-right",
    ]);
    expect(result.project.assets[0].content).toContain("Image overlay");
  });

  it("creates channel- and market-specific variants when multiple values are provided", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok, facebook, instagram",
        market: "Thailand, UK",
        locale: "Thai",
        seasonalMoment: "",
        tone: "cinematic, punchy, high-stakes",
        variantCount: 2,
      },
      {
        project: createEmptyProject("Multi Channel UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants;

    expect(variantPack.metadata.channels).toEqual([
      "TikTok",
      "Facebook",
      "Instagram",
    ]);
    expect(variantPack.metadata.markets).toEqual(["Thailand", "UK"]);
    expect(Array.isArray(variants)).toBe(true);
    expect(variants).toHaveLength(12);
    expect(variants).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ channel: "TikTok", market: "Thailand" }),
        expect.objectContaining({ channel: "TikTok", market: "UK" }),
        expect.objectContaining({ channel: "Facebook", market: "Thailand" }),
        expect.objectContaining({ channel: "Instagram", market: "UK" }),
      ]),
    );
    expect(variantPack.content).toContain("Channels: TikTok + Facebook + Instagram");
    expect(variantPack.content).toContain("Markets: Thailand + UK");
    expect(variantPack.content).not.toContain("Halloween event");
  });

  it("uses parsed target variants as the generation matrix when present", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Arcade legend returns with modern firepower",
        gameGenre: "arcade action shooter",
        brandGuidelines:
          "Preserve the main hero, machine gun, logo, and orange-blue action palette.",
        channel: "TikTok, Facebook, Social Feed, YouTube",
        market: "Vietnam, Thailand, Indonesia, Philippines",
        locale: "English",
        seasonalMoment: "",
        tone: "fast, nostalgic, energetic",
        variantCount: 3,
        targetVariants: [
          {
            market: "Vietnam",
            channel: "TikTok",
            ratio: "9:16",
            hookLimit: "Maximum 55 characters",
            cta: "Choi ngay",
          },
          {
            market: "Thailand",
            channel: "Facebook",
            ratio: "4:5",
            hookLimit: "Maximum 80 characters",
            cta: "Play now",
          },
          {
            market: "Indonesia",
            channel: "Social Feed",
            ratio: "1:1",
            hookLimit: "Maximum 70 characters",
            cta: "Main sekarang",
          },
          {
            market: "Philippines",
            channel: "YouTube",
            ratio: "16:9",
            hookLimit: "Maximum 65 characters",
            cta: "Play now",
          },
        ],
      },
      {
        project: createEmptyProject("VNG Target Matrix UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<
      Parameters<typeof createCreativeVariantComplianceReport>[0]
    >;
    const generatedPairs = new Set(
      variants.map((variant) => `${variant.channel}-${variant.market}`),
    );

    expect(variantPack.metadata.channels).toEqual([
      "TikTok",
      "Facebook",
      "Social Feed",
      "YouTube",
    ]);
    expect(variantPack.metadata.markets).toEqual([
      "Vietnam",
      "Thailand",
      "Indonesia",
      "Philippines",
    ]);
    expect(variants).toHaveLength(12);
    expect(generatedPairs).toEqual(
      new Set([
        "TikTok-Vietnam",
        "Facebook-Thailand",
        "Social Feed-Indonesia",
        "YouTube-Philippines",
      ]),
    );
    expect(
      variants.every(
        (variant) =>
          createCreativeVariantComplianceReport(variant, variantPack.metadata)
            .label !== "Blocked",
      ),
    ).toBe(true);
  });

  it("keeps market aliases out of the generated channel filters", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok + UK",
        market: "United States",
        locale: "English",
        tone: "cinematic, punchy, high-stakes",
        variantCount: 2,
      },
      {
        project: createEmptyProject("Channel Guard UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants;

    expect(variantPack.metadata.channels).toEqual(["TikTok"]);
    expect(variantPack.metadata.markets).toEqual(["United States"]);
    expect(variants).toHaveLength(2);
    expect(variants).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ channel: "Uk" })]),
    );
    expect(variantPack.name).toBe("TikTok United States Variant Pack");
  });

  it("creates meaningfully different creative angles inside one variant pack", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok",
        market: "Vietnam",
        locale: "Vietnamese",
        seasonalMoment: "",
        playerMotivation: "competition, power progression",
        tone: "cinematic, competitive, high-clarity",
        variantCount: 6,
      },
      {
        project: createEmptyProject("Angle Quality UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variants = result.project.assets[0].metadata
      .variants as Array<{ angle: string; hook: string; primaryCopy: string }>;

    expect(variants.map((variant) => variant.angle)).toEqual([
      "instant hook",
      "progression fantasy",
      "challenge hook",
      "social proof",
      "competitive edge",
      "offer and cta",
    ]);
    expect(new Set(variants.map((variant) => variant.hook)).size).toBe(6);
    expect(new Set(variants.map((variant) => variant.primaryCopy)).size).toBe(6);
  });

  it("keeps generated hooks inside parsed target hook limits", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Arcade legend returns with modern firepower",
        gameGenre: "arcade action shooter",
        brandGuidelines:
          "Protect the hero identity, keep copy readable, and avoid false gameplay claims.",
        channel: "TikTok",
        market: "Vietnam",
        locale: "Vietnamese",
        seasonalMoment: "",
        tone: "fast, nostalgic, energetic",
        variantCount: 3,
        targetVariants: [
          {
            market: "Vietnam",
            channel: "TikTok",
            ratio: "9:16",
            hookLimit: "Maximum 32 characters",
            cta: "Choi ngay",
            notes: ["Hero large and centered"],
          },
        ],
      },
      {
        project: createEmptyProject("Hook Limit UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<
      Parameters<typeof createCreativeVariantComplianceReport>[0]
    >;

    expect(variants).toHaveLength(3);
    expect(variants.every((variant) => variant.hook.length <= 32)).toBe(true);
    expect(new Set(variants.map((variant) => variant.hook)).size).toBe(3);
    expect(
      variants.every((variant) => {
        const report = createCreativeVariantComplianceReport(
          variant,
          variantPack.metadata,
        );

        return report.checks.find((check) => check.id === "hook")?.status === "pass";
      }),
    ).toBe(true);
  });

  it("threads parsed target variant constraints into the production handoff", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Arcade legend returns with modern firepower",
        gameGenre: "arcade action shooter",
        brandGuidelines:
          "Protect the hero identity, keep copy readable, and avoid false gameplay claims.",
        channel: "Facebook",
        market: "Thailand",
        locale: "English",
        seasonalMoment: "",
        tone: "fast, nostalgic, energetic",
        variantCount: 1,
        targetVariants: [
          {
            market: "Thailand",
            channel: "Facebook",
            ratio: "4:5",
            tone: "fun and action-driven",
            hookLimit: "Maximum 45 characters",
            cta: "Play now",
            language: "Thai",
            notes: [
              "Slightly wider framing",
              "Leave room below the hero for localized copy",
            ],
          },
        ],
      },
      {
        project: createEmptyProject("Target Handoff UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variant = (
      result.project.assets[0].metadata.variants as Array<{
        cta: string;
        hook: string;
        primaryCopy: string;
        conceptBrief: string;
        renderDirection: string;
        comfyPromptDirection: string;
        formatNotes: string;
        localizationNotes: string;
        constraintsChecklist: string[];
      }>
    )[0];

    expect(variant.cta).toBe("Play now");
    expect(variant.hook.length).toBeLessThanOrEqual(45);
    expect(variant.primaryCopy).toContain("fun and action-driven");
    expect(variant.primaryCopy).toContain("Slightly wider framing");
    expect(variant.conceptBrief).toContain("4:5");
    expect(variant.conceptBrief).toContain("Thai");
    expect(variant.renderDirection).toContain(
      "Leave room below the hero for localized copy",
    );
    expect(variant.comfyPromptDirection).toContain("target ratio 4:5");
    expect(variant.formatNotes).toContain("Target ratio: 4:5");
    expect(variant.localizationNotes).toContain("Write and review in Thai");
    expect(variant.constraintsChecklist).toContain("Target ratio: 4:5");
    expect(variant.constraintsChecklist).toContain(
      "Target hook limit: Maximum 45 characters",
    );
    expect(variant.constraintsChecklist).toContain(
      "Target production note: Leave room below the hero for localized copy",
    );
  });

  it("applies different format rules for TikTok, Facebook, and YouTube", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok, Facebook, YouTube",
        market: "Vietnam",
        locale: "Vietnamese",
        seasonalMoment: "",
        tone: "cinematic, competitive, high-clarity",
        variantCount: 1,
      },
      {
        project: createEmptyProject("Channel Rules UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<{
      channel: string;
      formatNotes: string;
      primaryCopy: string;
    }>;

    expect(variantPack.metadata.channels).toEqual([
      "TikTok",
      "Facebook",
      "YouTube",
    ]);
    expect(variants).toHaveLength(3);
    expect(variants.find((variant) => variant.channel === "TikTok")?.formatNotes).toContain(
      "first 1-2 seconds",
    );
    expect(
      variants.find((variant) => variant.channel === "Facebook")?.formatNotes,
    ).toContain("feed/Reels");
    expect(variants.find((variant) => variant.channel === "YouTube")?.formatNotes).toContain(
      "5 seconds",
    );
    expect(variantPack.content).toContain("Format notes");
  });

  it("adds VNG regional market profiles for Southeast and East Asia markets", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);

    const result = await registry.get("growth.creative-variant-generator").execute(
      {
        winningTheme: "Dark fantasy knight armor survives a cursed battle",
        gameGenre: "dark fantasy action RPG",
        brandGuidelines:
          "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
        channel: "TikTok",
        market: "VN, TH, ID, SG, HK, TW, PH",
        locale: "Localized",
        seasonalMoment: "",
        tone: "cinematic, competitive, high-clarity",
        variantCount: 1,
      },
      {
        project: createEmptyProject("VNG Region UA"),
        now: new Date("2026-01-01T00:00:00.000Z"),
      },
    );
    const variantPack = result.project.assets[0];
    const variants = variantPack.metadata.variants as Array<{
      market: string;
      marketNotes: string;
      localizationNotes: string;
    }>;

    expect(variantPack.metadata.markets).toEqual([
      "Vietnam",
      "Thailand",
      "Indonesia",
      "Singapore",
      "Hong Kong",
      "Taiwan",
      "Philippines",
    ]);
    expect(variants).toHaveLength(7);
    expect(variants.find((variant) => variant.market === "Vietnam")?.marketNotes).toContain(
      "Tet",
    );
    expect(
      variants.find((variant) => variant.market === "Singapore")?.marketNotes,
    ).toContain("English-first");
    expect(variants.find((variant) => variant.market === "Taiwan")?.marketNotes).toContain(
      "Traditional Chinese",
    );
    expect(
      variants.find((variant) => variant.market === "Philippines")?.marketNotes,
    ).toContain("English-first");
    expect(variantPack.content).toContain("Market notes");
  });
});
