import { z } from "zod";
import type { AssetRecord } from "../assets/assetTypes";
import type { ProvenanceRecord } from "../provenance/provenanceTypes";
import type { RegisteredWorkflowModule } from "./moduleTypes";

export const creativeVariantInputSchema = z.object({
  rawCampaignBrief: z.string().min(1).optional(),
  campaignName: z.string().min(1).optional(),
  gameTitle: z.string().min(1).optional(),
  campaignPhase: z.string().min(1).optional(),
  winningTheme: z.string().min(1),
  gameGenre: z.string().min(1).default("action RPG"),
  brandGuidelines: z.string().min(1),
  baselineCreativeNotes: z.string().min(1).optional(),
  channel: z.string().min(1),
  market: z.string().min(1),
  locale: z.string().min(1).default("English"),
  seasonalMoment: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  playerMotivation: z.string().min(1).default("power progression"),
  tone: z.string().min(1).default("cinematic and direct"),
  variantCount: z.number().int().min(1).max(6).default(3),
  protectedBrandElements: z.array(z.string().min(1)).default([]),
  flexibleElements: z.array(z.string().min(1)).default([]),
  forbiddenChanges: z.array(z.string().min(1)).default([]),
  targetVariants: z
    .array(
      z.object({
        market: z.string().min(1),
        channel: z.string().min(1),
        ratio: z.string().min(1).optional(),
        tone: z.string().min(1).optional(),
        hookLimit: z.string().min(1).optional(),
        cta: z.string().min(1).optional(),
        language: z.string().min(1).optional(),
        notes: z.array(z.string().min(1)).default([]),
      }),
    )
    .default([]),
  abTestDirections: z
    .array(
      z.object({
        name: z.string().min(1),
        focus: z.string().min(1),
      }),
    )
    .default([]),
});

export type CreativeVariantInput = z.infer<typeof creativeVariantInputSchema>;
type CreativeTargetVariant = CreativeVariantInput["targetVariants"][number];

export const creativeVariantSchema = z.object({
  name: z.string().min(1),
  channel: z.string().min(1),
  market: z.string().min(1),
  angle: z.string().min(1),
  hook: z.string().min(1),
  primaryCopy: z.string().min(1),
  cta: z.string().min(1),
  onScreenText: z.array(z.string().min(1)).min(1),
  overlayEyebrow: z.string().min(1).optional(),
  overlayHeadline: z.string().min(1).optional(),
  overlaySubline: z.string().min(1).optional(),
  layoutTemplate: z
    .enum(["hero-bottom", "copy-right", "copy-left", "offer-bottom"])
    .optional(),
  conceptBrief: z.string().min(1),
  shotList: z.array(z.string().min(1)).min(1),
  renderDirection: z.string().min(1),
  comfyPromptDirection: z.string().min(1),
  formatNotes: z.string().min(1),
  marketNotes: z.string().min(1),
  localizationNotes: z.string().min(1),
  abHypothesis: z.string().min(1),
  constraintsChecklist: z.array(z.string().min(1)).min(1),
});

export type CreativeVariant = z.infer<typeof creativeVariantSchema>;

export const creativeVariantGeneratorModule: RegisteredWorkflowModule = {
  id: "growth.creative-variant-generator",
  version: "0.1.0",
  name: "Generate Creative Variants",
  description:
    "Creates channel- and market-specific copy, concept briefs, and production notes from a winning game marketing theme.",
  categories: ["growth", "ua", "marketing"],
  capabilities: ["copy-variants", "concept-briefs", "localization", "ab-testing"],
  confirmation: "never",
  supportsProgress: false,
  supportsCancel: false,
  cacheable: false,
  inputSchema: creativeVariantInputSchema,
  inputs: [
    {
      id: "winningTheme",
      name: "Winning theme",
      kind: "text",
      required: true,
    },
    {
      id: "brandGuidelines",
      name: "Brand guidelines",
      kind: "text",
      required: true,
    },
    {
      id: "channel",
      name: "Channel",
      kind: "choice",
      required: true,
    },
    {
      id: "market",
      name: "Market",
      kind: "choice",
      required: true,
    },
  ],
  outputs: [
    {
      id: "variantPack",
      name: "Variant pack",
      kind: "asset",
      required: true,
    },
  ],
  async execute(input: unknown, context) {
    const parsedInput = creativeVariantInputSchema.parse(input);
    const now = context.now ?? new Date();
    const timestamp = now.toISOString();
    const assetId = crypto.randomUUID();
    const provenanceId = crypto.randomUUID();
    const generationTargets = createGenerationTargets(parsedInput);
    const channels = unique(generationTargets.map((target) => target.channel));
    const markets = unique(generationTargets.map((target) => target.market));
    const variants = createVariants(parsedInput, generationTargets);
    const content = renderVariantPackMarkdown(parsedInput, channels, markets, variants);
    const channelLabel = formatChannelLabel(channels);
    const marketLabel = formatMarketLabel(markets);

    const variantPackAsset: AssetRecord = {
      id: assetId,
      kind: "metadata",
      name: `${channelLabel} ${marketLabel} Variant Pack`,
      content,
      metadata: {
        type: "creative-variant-pack",
        winningTheme: parsedInput.winningTheme,
        gameGenre: parsedInput.gameGenre,
        brandGuidelines: parsedInput.brandGuidelines,
        baselineCreativeNotes: parsedInput.baselineCreativeNotes,
        channel: parsedInput.channel,
        channels,
        market: parsedInput.market,
        markets,
        locale: parsedInput.locale,
        seasonalMoment: parsedInput.seasonalMoment,
        playerMotivation: parsedInput.playerMotivation,
        tone: parsedInput.tone,
        variantCount: parsedInput.variantCount,
        rawCampaignBrief: parsedInput.rawCampaignBrief,
        campaignName: parsedInput.campaignName,
        gameTitle: parsedInput.gameTitle,
        campaignPhase: parsedInput.campaignPhase,
        protectedBrandElements: parsedInput.protectedBrandElements,
        flexibleElements: parsedInput.flexibleElements,
        forbiddenChanges: parsedInput.forbiddenChanges,
        targetVariants: parsedInput.targetVariants,
        abTestDirections: parsedInput.abTestDirections,
        variants,
      },
      tags: [
        "growth",
        "ua",
        "creative-variant",
        ...channels.map((channel) => tagify(channel)),
        ...markets.map((market) => tagify(market)),
        parsedInput.locale.toLowerCase(),
      ],
      version: 1,
      parentAssetIds: [],
      createdAt: timestamp,
      updatedAt: timestamp,
      status: "generated",
      provenanceId,
    };

    const provenance: ProvenanceRecord = {
      id: provenanceId,
      assetId,
      parentAssetIds: [],
      moduleId: creativeVariantGeneratorModule.id,
      moduleVersion: creativeVariantGeneratorModule.version,
      workflowVersion: "mock-growth-variant-0.1.0",
      inputParameters: parsedInput,
      prompt: parsedInput.winningTheme,
      modelIdentifiers: [],
      timestamp,
      status: "succeeded",
      message: "Creative variant pack generated with local deterministic rules.",
    };

    return {
      project: {
        ...context.project,
        selectedAssetId: context.project.selectedAssetId,
        assets: [...context.project.assets, variantPackAsset],
        provenance: [...context.project.provenance, provenance],
        updatedAt: timestamp,
      },
      createdAssetIds: [assetId],
      message: "Creative variant pack generated.",
    };
  },
};

type VariantAngle = {
  label: string;
  promptKeywords: string[];
  onScreenText: (input: CreativeVariantInput) => string;
  shotBeat: (input: CreativeVariantInput) => string;
  visualFocus: (input: CreativeVariantInput) => string;
  hypothesis: (
    input: CreativeVariantInput,
    channel: string,
    market: string,
  ) => string;
};

type GenerationTarget = {
  channel: string;
  market: string;
};

type ChannelGuidance = {
  copyNote: string;
  visualNote: string;
  formatNote: string;
  localizationNote: string;
  onScreenPrompt: string;
  openingShot: string;
  closingShot: string;
  maxOnScreenTextLength: number;
  promptKeywords: string[];
};

type MarketGuidance = {
  copyNote: string;
  visualNote: string;
  localizationNote: string;
  marketNote: string;
  testNote: string;
  promptKeywords: string[];
};

type VariantOverlayCopy = {
  eyebrow: string;
  headline: string;
  subline: string;
  layoutTemplate: "hero-bottom" | "copy-right" | "copy-left" | "offer-bottom";
};

function createVariants(
  input: CreativeVariantInput,
  generationTargets: GenerationTarget[],
): CreativeVariant[] {
  const angles = getVariantAngles(input);

  return generationTargets.flatMap(({ channel, market }) =>
    Array.from({ length: input.variantCount }, (_, index) => {
      const angle = angles[index % angles.length];
      const number = index + 1;
      const guidance = getChannelGuidance(channel);
      const marketGuidance = getMarketGuidance(market);
      const targetVariant = getTargetVariant(input, channel, market);
      const overlayCopy = createOverlayCopy(input, angle, guidance);
      const cta = targetVariant?.cta ?? getCta(channel);
      const formatNotes = [
        guidance.formatNote,
        targetVariant?.ratio ? `Target ratio: ${targetVariant.ratio}.` : "",
        targetVariant?.notes.length
          ? `Target notes: ${targetVariant.notes.join("; ")}.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");

      return {
        name: `${channel} ${market} Variant ${number}: ${angle.label}`,
        channel,
        market,
        angle: angle.label.toLowerCase(),
        hook: createHook(input, channel, market, angle, targetVariant),
        primaryCopy: createPrimaryCopy(
          input,
          channel,
          market,
          angle,
          guidance,
          marketGuidance,
          targetVariant,
        ),
        cta,
        overlayEyebrow: overlayCopy.eyebrow,
        overlayHeadline: overlayCopy.headline,
        overlaySubline: overlayCopy.subline,
        layoutTemplate: overlayCopy.layoutTemplate,
        onScreenText: [
          shorten(angle.onScreenText(input), guidance.maxOnScreenTextLength),
          shorten(guidance.onScreenPrompt, guidance.maxOnScreenTextLength),
          cta,
        ],
        conceptBrief: createConceptBrief(
          input,
          channel,
          market,
          angle,
          guidance,
          marketGuidance,
          targetVariant,
        ),
        shotList: [
          guidance.openingShot,
          angle.shotBeat(input),
          guidance.closingShot,
        ],
        renderDirection: createRenderDirection(
          input,
          channel,
          market,
          angle,
          guidance,
          marketGuidance,
          targetVariant,
        ),
        comfyPromptDirection: createComfyPromptDirection(
          input,
          channel,
          angle,
          guidance,
          marketGuidance,
          targetVariant,
        ),
        formatNotes,
        marketNotes: marketGuidance.marketNote,
        localizationNotes: createLocalizationNotes(
          input,
          channel,
          market,
          guidance,
          marketGuidance,
          targetVariant,
        ),
        abHypothesis: `${angle.hypothesis(input, channel, market)} ${marketGuidance.testNote}`,
        constraintsChecklist: [
          `Channel: ${channel}`,
          `Market: ${market}`,
          `Locale: ${targetVariant?.language ?? input.locale}`,
          `CTA: ${cta}`,
          `Channel format: ${formatNotes}`,
          `Market profile: ${marketGuidance.marketNote}`,
          `Player motivation: ${input.playerMotivation}`,
          ...createTargetChecklist(targetVariant),
          ...input.protectedBrandElements.map(
            (element) => `Protect brand element: ${element}`,
          ),
          ...input.forbiddenChanges.map((change) => `Forbidden: ${change}`),
          ...(input.seasonalMoment
            ? [`Seasonal moment: ${input.seasonalMoment}`]
            : []),
          `Tone: ${input.tone}`,
          "On-brand",
          "A/B-test ready",
        ],
      };
    }),
  );
}

function createGenerationTargets(input: CreativeVariantInput): GenerationTarget[] {
  if (input.targetVariants.length > 0) {
    return uniqueTargets(
      input.targetVariants.map((target) => ({
        channel: normalizeChannelName(target.channel),
        market: normalizeMarketName(target.market),
      })),
    );
  }

  const channels = parseChannelList(input.channel);
  const markets = parseMarketList(input.market);

  return channels.flatMap((channel) =>
    markets.map((market) => ({
      channel,
      market,
    })),
  );
}

function uniqueTargets(targets: GenerationTarget[]): GenerationTarget[] {
  const seen = new Set<string>();

  return targets.filter((target) => {
    const key = `${normalizeForMatch(target.channel)}-${normalizeForMatch(target.market)}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function createOverlayCopy(
  input: CreativeVariantInput,
  angle: VariantAngle,
  guidance: ChannelGuidance,
): VariantOverlayCopy {
  const themeLabel = createThemeLabel(input.winningTheme);
  const eyebrow = shorten(guidance.onScreenPrompt, 22);

  if (angle.label === "Local Market Moment") {
    return {
      eyebrow,
      headline: shorten(
        input.seasonalMoment
          ? `${input.seasonalMoment} Power Drop`
          : `${themeLabel} Drops Today`,
        32,
      ),
      subline: "Limited-time power.",
      layoutTemplate: "offer-bottom",
    };
  }

  if (angle.label === "Instant Hook") {
    return {
      eyebrow,
      headline: "Stop. Power Up.",
      subline: shorten(themeLabel, 28),
      layoutTemplate: "hero-bottom",
    };
  }

  if (angle.label === "Progression Fantasy") {
    return {
      eyebrow,
      headline: `Unlock ${shorten(themeLabel, 18)}`,
      subline: "Start weak. Rise fast.",
      layoutTemplate: "hero-bottom",
    };
  }

  if (angle.label === "Challenge Hook") {
    return {
      eyebrow,
      headline: "Can You Survive?",
      subline: shorten(themeLabel, 28),
      layoutTemplate: "copy-right",
    };
  }

  if (angle.label === "Social Proof") {
    return {
      eyebrow,
      headline: "Everyone Wants This",
      subline: shorten(themeLabel, 28),
      layoutTemplate: "copy-right",
    };
  }

  if (angle.label === "Competitive Edge") {
    return {
      eyebrow,
      headline: "Win The Next Fight",
      subline: shorten(themeLabel, 28),
      layoutTemplate: "copy-left",
    };
  }

  return {
    eyebrow,
    headline: "Claim Power Now",
    subline: shorten(themeLabel, 28),
    layoutTemplate: "offer-bottom",
  };
}

function getTargetVariant(
  input: CreativeVariantInput,
  channel: string,
  market: string,
): CreativeTargetVariant | undefined {
  return input.targetVariants.find(
    (target) =>
      normalizeForMatch(target.channel) === normalizeForMatch(channel) &&
      normalizeForMatch(target.market) === normalizeForMatch(market),
  );
}

function normalizeForMatch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function createThemeLabel(winningTheme: string): string {
  const phrase = winningTheme
    .replace(/\b(survives?|meets?|returns?|unlocks?|dominates?)\b.*$/i, "")
    .replace(/\b(dark fantasy|high fidelity|premium)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return titleCase(phrase || winningTheme);
}

function getVariantAngles(input: CreativeVariantInput): VariantAngle[] {
  const firstAngleLabel = input.seasonalMoment
    ? "Local Market Moment"
    : "Instant Hook";

  return [
    {
      label: firstAngleLabel,
      promptKeywords: ["localized moment", "fast hook", "market relevance"],
      onScreenText: () =>
        input.seasonalMoment
          ? `${input.seasonalMoment} power drop`
          : "Stop scrolling. Power up.",
      shotBeat: () =>
        input.seasonalMoment
          ? `Cut to a locally relevant ${input.seasonalMoment} reveal that still keeps the hero fantasy clear.`
          : "Cut immediately from a weak starting frame to a high-power hero reveal.",
      visualFocus: () =>
        input.seasonalMoment
          ? `${input.winningTheme} connected to ${input.seasonalMoment}`
          : `${input.winningTheme} as an instant first-frame read`,
      hypothesis: (_input, channel, market) =>
        `The ${firstAngleLabel.toLowerCase()} angle should improve first-look relevance because ${channel} audiences in ${market} can understand the offer before reading long copy.`,
    },
    {
      label: "Progression Fantasy",
      promptKeywords: ["before after", "upgrade arc", "power progression"],
      onScreenText: () => "Start weak. Unlock power.",
      shotBeat: () =>
        "Show a clear before-and-after upgrade beat with a readable power jump.",
      visualFocus: () => `${input.winningTheme} as a visible upgrade path`,
      hypothesis: (_input, channel, market) =>
        `The progression fantasy angle should lift intent because ${channel} players in ${market} can quickly see what they are grinding toward.`,
    },
    {
      label: "Challenge Hook",
      promptKeywords: ["challenge", "survival test", "skill check"],
      onScreenText: () => "Can you survive this?",
      shotBeat: () =>
        "Frame the hero under pressure, then reveal the winning build as the solution.",
      visualFocus: () => `${input.winningTheme} as a survival challenge`,
      hypothesis: (_input, channel, market) =>
        `The challenge hook should increase engagement because it turns the creative into a question ${channel} audiences in ${market} can answer by clicking.`,
    },
    {
      label: "Social Proof",
      promptKeywords: ["player demand", "popular build", "community proof"],
      onScreenText: () => "Everyone wants this build.",
      shotBeat: () =>
        "Show the featured build as the desirable choice other players are chasing.",
      visualFocus: () => `${input.winningTheme} as a sought-after player build`,
      hypothesis: (_input, channel, market) =>
        `The social proof angle should outperform a generic baseline because it makes the creative feel validated by other players on ${channel} in ${market}.`,
    },
    {
      label: "Competitive Edge",
      promptKeywords: ["competitive advantage", "domination", "pvp pressure"],
      onScreenText: () => "Win the next fight.",
      shotBeat: () =>
        "Show a direct combat advantage, then connect the winning theme to victory.",
      visualFocus: () => `${input.winningTheme} as a competitive advantage`,
      hypothesis: (_input, channel, market) =>
        `The competitive edge angle should attract high-intent players because it links ${input.playerMotivation} to winning outcomes on ${channel} in ${market}.`,
    },
    {
      label: "Offer And CTA",
      promptKeywords: ["direct offer", "install intent", "clear CTA"],
      onScreenText: () => "Claim the power now.",
      shotBeat: () =>
        "End on a clean offer frame with the hero, reward, and CTA visible together.",
      visualFocus: () => `${input.winningTheme} as a direct install offer`,
      hypothesis: (_input, channel, market) =>
        `The offer and CTA angle should improve conversion quality because it removes ambiguity and makes the next action clear for ${channel} audiences in ${market}.`,
    },
  ];
}

function createHook(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const maxLength = getHookMaxLength(targetVariant?.hookLimit);
  const themeLabel = createThemeLabel(input.winningTheme);
  const fullHook = createFullHook(input, channel, market, angle);

  if (!maxLength || fullHook.length <= maxLength) {
    return fullHook;
  }

  return fitHookToLimit(createShortHook(input, channel, market, angle, themeLabel), maxLength);
}

function createFullHook(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
): string {
  if (angle.label === "Local Market Moment") {
    return `${input.seasonalMoment} meets ${input.winningTheme}.`;
  }

  if (angle.label === "Instant Hook") {
    return `Stop the scroll with ${input.winningTheme} in ${market}.`;
  }

  if (angle.label === "Progression Fantasy") {
    return `Start weak. Unlock ${input.winningTheme}. Dominate the fight.`;
  }

  if (angle.label === "Challenge Hook") {
    return `Can you survive ${input.winningTheme} on ${channel}?`;
  }

  if (angle.label === "Social Proof") {
    return `Players are chasing one thing: ${input.winningTheme}.`;
  }

  if (angle.label === "Competitive Edge") {
    return `Win the next fight with ${input.winningTheme}.`;
  }

  return `${input.winningTheme} is ready. Build your best run today.`;
}

function createShortHook(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
  themeLabel: string,
): string {
  if (angle.label === "Local Market Moment") {
    return input.seasonalMoment
      ? `${input.seasonalMoment}: ${themeLabel}`
      : `${themeLabel} is live.`;
  }

  if (angle.label === "Instant Hook") {
    return `${themeLabel}. Play now.`;
  }

  if (angle.label === "Progression Fantasy") {
    return `Unlock ${themeLabel}.`;
  }

  if (angle.label === "Challenge Hook") {
    return `Can you master ${themeLabel}?`;
  }

  if (angle.label === "Social Proof") {
    return `${themeLabel} is back.`;
  }

  if (angle.label === "Competitive Edge") {
    return `Win with ${themeLabel}.`;
  }

  return `Claim ${themeLabel}.`;
}

function fitHookToLimit(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  const punctuationBudget = maxLength > 1 ? maxLength - 1 : maxLength;
  const trimmed = value
    .slice(0, punctuationBudget)
    .replace(/\s+\S*$/, "")
    .trim();

  return `${trimmed || value.slice(0, punctuationBudget).trim()}.`;
}

function getHookMaxLength(hookLimit: string | undefined): number | undefined {
  if (!hookLimit) {
    return undefined;
  }

  const match = hookLimit.match(/\d+/);

  return match ? Number(match[0]) : undefined;
}

function createPrimaryCopy(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
  guidance: ChannelGuidance,
  marketGuidance: MarketGuidance,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const targetSummary = createTargetSummary(targetVariant);

  return `${angle.label}: ${input.winningTheme} reframed for ${channel} in ${market}. Lead with ${angle.visualFocus(input)}, keep the tone ${getTargetTone(input, targetVariant)}, and respect: ${input.brandGuidelines}. ${guidance.copyNote} ${marketGuidance.copyNote}${targetSummary ? ` ${targetSummary}` : ""}`;
}

function createConceptBrief(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
  guidance: ChannelGuidance,
  marketGuidance: MarketGuidance,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const targetSummary = createTargetSummary(targetVariant);

  return `Create a ${input.gameGenre} marketing beat around "${input.winningTheme}" for ${market}. The visual should communicate ${angle.visualFocus(input)} and remain readable on ${channel}. ${guidance.visualNote} ${marketGuidance.visualNote}${input.seasonalMoment ? ` Tie the art direction to ${input.seasonalMoment} without losing the core game fantasy.` : ""}${targetSummary ? ` ${targetSummary}` : ""}`;
}

function createRenderDirection(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  angle: VariantAngle,
  guidance: ChannelGuidance,
  marketGuidance: MarketGuidance,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const targetSummary = createTargetSummary(targetVariant);

  return `Use strong game-marketing composition for ${channel} in ${market}: clear silhouette, readable focal point, production lighting, and a camera angle that sells ${angle.visualFocus(input)}. ${guidance.visualNote} ${marketGuidance.visualNote}${targetSummary ? ` ${targetSummary}` : ""}`;
}

function createComfyPromptDirection(
  input: CreativeVariantInput,
  channel: string,
  angle: VariantAngle,
  guidance: ChannelGuidance,
  marketGuidance: MarketGuidance,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  return [
    input.gameGenre,
    input.winningTheme,
    getTargetTone(input, targetVariant),
    input.playerMotivation,
    `${channel} game marketing creative`,
    ...angle.promptKeywords,
    ...guidance.promptKeywords,
    ...marketGuidance.promptKeywords,
    ...(targetVariant?.ratio ? [`target ratio ${targetVariant.ratio}`] : []),
    ...(targetVariant?.language ? [`localized language ${targetVariant.language}`] : []),
    ...(targetVariant?.notes ?? []),
    ...(input.seasonalMoment ? [input.seasonalMoment] : []),
  ].join(", ");
}

function createLocalizationNotes(
  input: CreativeVariantInput,
  channel: string,
  market: string,
  guidance: ChannelGuidance,
  marketGuidance: MarketGuidance,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const targetLanguage = targetVariant?.language ?? input.locale;
  const targetSummary = createTargetSummary(targetVariant);

  return `Write and review in ${targetLanguage}. Adapt idioms, cultural references, humor, and CTA strength for ${market} on ${channel}. ${guidance.localizationNote} ${marketGuidance.localizationNote}${targetSummary ? ` ${targetSummary}` : ""}`;
}

function getTargetTone(
  input: CreativeVariantInput,
  targetVariant: CreativeTargetVariant | undefined,
): string {
  return targetVariant?.tone ?? input.tone;
}

function createTargetSummary(
  targetVariant: CreativeTargetVariant | undefined,
): string {
  const parts = [
    targetVariant?.ratio ? `ratio ${targetVariant.ratio}` : "",
    targetVariant?.tone ? `tone ${targetVariant.tone}` : "",
    targetVariant?.hookLimit ? `hook limit ${targetVariant.hookLimit}` : "",
    targetVariant?.language ? `language ${targetVariant.language}` : "",
    targetVariant?.notes.length
      ? `production notes: ${targetVariant.notes.join("; ")}`
      : "",
  ].filter(Boolean);

  return parts.length ? `Target constraints: ${parts.join("; ")}.` : "";
}

function createTargetChecklist(
  targetVariant: CreativeTargetVariant | undefined,
): string[] {
  if (!targetVariant) {
    return [];
  }

  return [
    ...(targetVariant.ratio ? [`Target ratio: ${targetVariant.ratio}`] : []),
    ...(targetVariant.tone ? [`Target tone: ${targetVariant.tone}`] : []),
    ...(targetVariant.hookLimit
      ? [`Target hook limit: ${targetVariant.hookLimit}`]
      : []),
    ...(targetVariant.language
      ? [`Target language: ${targetVariant.language}`]
      : []),
    ...targetVariant.notes.map((note) => `Target production note: ${note}`),
  ];
}

function renderVariantPackMarkdown(
  input: CreativeVariantInput,
  channels: string[],
  markets: string[],
  variants: CreativeVariant[],
): string {
  const sections = variants.map(
    (variant) => `## ${variant.name}

Hook: ${variant.hook}

Channel: ${variant.channel}

Market: ${variant.market}

Primary copy: ${variant.primaryCopy}

CTA: ${variant.cta}

On-screen text:
${variant.onScreenText.map((line) => `- ${line}`).join("\n")}

Image overlay:
- Eyebrow: ${variant.overlayEyebrow ?? "Not specified"}
- Headline: ${variant.overlayHeadline ?? "Not specified"}
- Subline: ${variant.overlaySubline ?? "Not specified"}
- Layout template: ${variant.layoutTemplate ?? "Not specified"}

Concept brief: ${variant.conceptBrief}

Shot list:
${variant.shotList.map((line) => `- ${line}`).join("\n")}

3D/render direction: ${variant.renderDirection}

ComfyUI prompt direction: ${variant.comfyPromptDirection}

Format notes: ${variant.formatNotes}

Market notes: ${variant.marketNotes}

Localization notes: ${variant.localizationNotes}

A/B hypothesis: ${variant.abHypothesis}

Constraints:
${variant.constraintsChecklist.map((line) => `- ${line}`).join("\n")}
`,
  );

  return `# Creative Variant Pack

Winning theme: ${input.winningTheme}

Game genre: ${input.gameGenre}

Channels: ${formatChannelLabel(channels)}

Markets: ${formatMarketLabel(markets)}

Locale: ${input.locale}

Seasonal moment: ${input.seasonalMoment ?? "None"}

Player motivation: ${input.playerMotivation}

Tone: ${input.tone}

${sections.join("\n")}`;
}

function getCta(channel: string): string {
  const normalizedChannel = channel.toLowerCase();

  if (normalizedChannel.includes("tiktok") || normalizedChannel.includes("short")) {
    return "Play now";
  }

  if (normalizedChannel.includes("youtube")) {
    return "Install now";
  }

  if (normalizedChannel.includes("facebook")) {
    return "Play free";
  }

  if (normalizedChannel.includes("store")) {
    return "Download today";
  }

  if (normalizedChannel.includes("instagram")) {
    return "See the reveal";
  }

  return "Try it now";
}

function shorten(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 3).trim()}...`;
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (match) => match.toUpperCase());
}

function parseChannelList(channel: string): string[] {
  const channels = channel
    .split(/[,/+]|\band\b|&/i)
    .map((value) => value.trim())
    .filter((value) => value && !isMarketAlias(value))
    .map((value) => normalizeChannelName(value))
    .filter(Boolean);

  const uniqueChannels = [...new Set(channels)];

  return uniqueChannels.length ? uniqueChannels : [normalizeChannelName(channel.trim())];
}

function parseMarketList(market: string): string[] {
  const markets = market
    .split(/[,/+]|\band\b|&/i)
    .map((value) => value.trim())
    .filter((value) => value && !isChannelAlias(value))
    .map((value) => normalizeMarketName(value))
    .filter(Boolean);

  const uniqueMarkets = [...new Set(markets)];

  return uniqueMarkets.length ? uniqueMarkets : [normalizeMarketName(market.trim())];
}

function normalizeMarketName(market: string): string {
  const normalized = market.toLowerCase();

  if (normalized === "us" || normalized === "usa" || normalized === "u.s.") {
    return "United States";
  }

  if (normalized === "uk" || normalized === "u.k.") {
    return "UK";
  }

  if (normalized === "vn" || normalized === "viet nam") {
    return "Vietnam";
  }

  if (normalized === "th" || normalized === "thai") {
    return "Thailand";
  }

  if (normalized === "id") {
    return "Indonesia";
  }

  if (normalized === "sg") {
    return "Singapore";
  }

  if (normalized === "hk") {
    return "Hong Kong";
  }

  if (normalized === "tw") {
    return "Taiwan";
  }

  if (normalized === "ph") {
    return "Philippines";
  }

  return titleCase(market);
}

function normalizeChannelName(channel: string): string {
  const normalized = channel.toLowerCase();

  if (normalized === "fb") {
    return "Facebook";
  }

  if (normalized === "ig") {
    return "Instagram";
  }

  if (normalized === "tik tok") {
    return "TikTok";
  }

  if (normalized === "tiktok") {
    return "TikTok";
  }

  if (normalized === "facebook") {
    return "Facebook";
  }

  if (normalized === "instagram") {
    return "Instagram";
  }

  if (normalized === "youtube" || normalized === "yt") {
    return "YouTube";
  }

  if (normalized === "google ads") {
    return "Google Ads";
  }

  return titleCase(channel);
}

function isMarketAlias(value: string): boolean {
  const normalized = value.toLowerCase();
  const marketAliases = new Set([
    "us",
    "usa",
    "u.s.",
    "u.s.a.",
    "united states",
    "uk",
    "u.k.",
    "united kingdom",
    "vietnam",
    "viet nam",
    "vn",
    "thailand",
    "thai",
    "th",
    "indonesia",
    "id",
    "singapore",
    "sg",
    "hong kong",
    "hk",
    "taiwan",
    "tw",
    "philippines",
    "ph",
  ]);

  return marketAliases.has(normalized);
}

function isChannelAlias(value: string): boolean {
  const normalized = value.toLowerCase();
  const channelAliases = new Set([
    "tiktok",
    "tik tok",
    "facebook",
    "fb",
    "instagram",
    "ig",
    "youtube",
    "yt",
    "google",
    "google ads",
    "app store",
    "play store",
  ]);

  return channelAliases.has(normalized);
}

function formatChannelLabel(channels: string[]): string {
  return channels.join(" + ");
}

function formatMarketLabel(markets: string[]): string {
  return markets.join(" + ");
}

function tagify(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "-");
}

function getMarketGuidance(market: string): MarketGuidance {
  const normalizedMarket = market.toLowerCase();

  if (normalizedMarket.includes("vietnam")) {
    return {
      copyNote:
        "For Vietnam, make the reward loop and upgrade payoff obvious, with mobile-first phrasing and optional Tet/event timing when relevant.",
      visualNote:
        "Use high-readability mobile composition, strong hero progression, and local event cues only when they feel natural.",
      localizationNote:
        "Vietnamese copy should avoid literal English translation and keep the core fantasy short, energetic, and reward-led.",
      marketNote:
        "Vietnam: mobile-first, reward/progression-led, competitive social play cues, strong event hooks such as Tet when relevant.",
      testNote:
        "For Vietnam, compare local-event relevance against pure progression fantasy to see whether cultural timing improves click intent.",
      promptKeywords: [
        "Vietnam mobile game UA",
        "Vietnam localization cues",
        "reward progression",
      ],
    };
  }

  if (normalizedMarket.includes("thailand")) {
    return {
      copyNote:
        "For Thailand, keep the promise clear and approachable, with social/friend play cues and polished fantasy readability.",
      visualNote:
        "Favor colorful readable hero frames, clear reward silhouettes, and local festival cues only when requested.",
      localizationNote:
        "Thai copy should be concise, friendly, and easy to scan on mobile without overloading the frame.",
      marketNote:
        "Thailand: approachable tone, social play cues, mobile readability, polished fantasy visuals, seasonal hooks when relevant.",
      testNote:
        "For Thailand, test friendly social motivation against direct power progression to learn which emotional frame converts.",
      promptKeywords: [
        "Thailand mobile game UA",
        "Thai localization cues",
        "social play",
      ],
    };
  }

  if (normalizedMarket.includes("indonesia")) {
    return {
      copyNote:
        "For Indonesia, use clear value, progression, and community language while keeping claims respectful and brand-safe.",
      visualNote:
        "Prioritize mobile readability, strong reward moments, and broad-appeal fantasy framing without dense text.",
      localizationNote:
        "Indonesian copy should be direct, friendly, and easy to localize for broad mobile audiences.",
      marketNote:
        "Indonesia: broad mobile reach, value clarity, community/social proof, reward progression, respectful localization.",
      testNote:
        "For Indonesia, compare community/social proof against reward-led upgrade framing to identify the stronger install driver.",
      promptKeywords: [
        "Indonesia mobile game UA",
        "Indonesian localization cues",
        "community proof",
      ],
    };
  }

  if (normalizedMarket.includes("singapore")) {
    return {
      copyNote:
        "For Singapore, use clean English, premium quality cues, and efficient benefit-led copy without over-explaining.",
      visualNote:
        "Use polished high-quality composition, premium lighting, and a clean frame that signals production value quickly.",
      localizationNote:
        "Singapore defaults to English for broad UA unless targeting Chinese, Malay, or Tamil segments specifically.",
      marketNote:
        "Singapore: English-first broad UA, premium quality cues, efficient benefit-led copy, high production-value readability.",
      testNote:
        "For Singapore, test premium visual quality against direct competitive progression to see which drives higher-intent clicks.",
      promptKeywords: [
        "Singapore mobile game UA",
        "premium quality",
        "English localization",
      ],
    };
  }

  if (normalizedMarket.includes("hong kong")) {
    return {
      copyNote:
        "For Hong Kong, keep copy compact and premium, with Traditional Chinese or English depending on the segment.",
      visualNote:
        "Favor polished, high-contrast visuals and fast value communication for dense mobile placements.",
      localizationNote:
        "Review Traditional Chinese phrasing carefully and avoid mixing regional idioms without human review.",
      marketNote:
        "Hong Kong: compact premium copy, Traditional Chinese or English segmenting, high-contrast mobile readability.",
      testNote:
        "For Hong Kong, compare premium status framing against direct power progression for higher-quality player intent.",
      promptKeywords: [
        "Hong Kong game UA",
        "Traditional Chinese localization cues",
        "premium mobile creative",
      ],
    };
  }

  if (normalizedMarket.includes("taiwan")) {
    return {
      copyNote:
        "For Taiwan, emphasize collection, upgrade progression, and polished RPG fantasy while keeping Traditional Chinese copy concise.",
      visualNote:
        "Use clear character appeal, collectible upgrade cues, and premium RPG readability.",
      localizationNote:
        "Taiwan copy should be reviewed in Traditional Chinese and avoid simplified-Chinese phrasing unless intentionally targeted.",
      marketNote:
        "Taiwan: Traditional Chinese, RPG/collection appeal, upgrade progression, polished character fantasy.",
      testNote:
        "For Taiwan, compare collection pressure against combat progression to learn which motivation performs better.",
      promptKeywords: [
        "Taiwan game UA",
        "Traditional Chinese localization",
        "collection RPG appeal",
      ],
    };
  }

  if (normalizedMarket.includes("philippines")) {
    return {
      copyNote:
        "For the Philippines, use English-first copy with friendly competitive energy, social proof, and clear reward framing.",
      visualNote:
        "Show readable action, team/social energy when relevant, and a direct reward or upgrade payoff.",
      localizationNote:
        "English is broadly usable; consider Filipino/Taglish variants only when the campaign specifically targets that style.",
      marketNote:
        "Philippines: English-first broad UA, social proof, friendly competitive tone, clear reward and upgrade payoff.",
      testNote:
        "For the Philippines, test social proof against challenge framing to see which creates stronger click motivation.",
      promptKeywords: [
        "Philippines mobile game UA",
        "English-first localization",
        "social competitive energy",
      ],
    };
  }

  if (normalizedMarket.includes("united states") || normalizedMarket === "us") {
    return {
      copyNote:
        "For the United States, prioritize instant clarity, direct benefit, and a strong reason to click now.",
      visualNote:
        "Use broad-appeal fantasy framing, simple readable stakes, and avoid requiring cultural context.",
      localizationNote:
        "US copy should be direct, low-friction, and readable without explanation.",
      marketNote:
        "United States: direct benefit, instant clarity, broad appeal, strong CTA, low-context readability.",
      testNote:
        "For the United States, compare fast power promise against challenge framing to identify the stronger first-click driver.",
      promptKeywords: [
        "US game UA",
        "broad appeal",
        "direct response creative",
      ],
    };
  }

  return {
    copyNote:
      "Use clear market-specific value and avoid cultural assumptions that have not been reviewed.",
    visualNote:
      "Add market cues only when they support readability and brand safety.",
    localizationNote:
      "Human review is recommended for language, idiom, cultural timing, and claims.",
    marketNote:
      `${market}: generic market profile, needs human localization review before launch.`,
    testNote:
      `For ${market}, compare localized relevance against the strongest generic baseline before scaling spend.`,
    promptKeywords: [`${market} localization cues`, "market-safe creative"],
  };
}

function getChannelGuidance(channel: string): ChannelGuidance {
  const normalizedChannel = channel.toLowerCase();

  if (normalizedChannel.includes("tiktok")) {
    return {
      copyNote:
        "Prioritize a first-second hook, short punchy copy, and motion-friendly phrasing that can work without sound.",
      visualNote:
        "Use vertical-first framing, a bold opening silhouette, fast cuts, and large readable subject shapes.",
      formatNote:
        "TikTok: vertical-first 9:16, hook must land in the first 1-2 seconds, minimal on-screen text.",
      localizationNote:
        "Keep phrases short enough for subtitles and avoid dense text that competes with TikTok UI overlays.",
      onScreenPrompt: "First 2 sec hook",
      openingShot:
        "Open on a vertical 9:16 frame with the strongest silhouette visible immediately.",
      closingShot:
        "End with a short CTA frame that remains readable behind TikTok interface overlays.",
      maxOnScreenTextLength: 30,
      promptKeywords: ["9:16 vertical", "first-second hook", "short-form ad"],
    };
  }

  if (normalizedChannel.includes("facebook")) {
    return {
      copyNote:
        "Support both feed and Reels usage with a clear benefit, social proof, and a direct CTA that still makes sense with caption copy.",
      visualNote:
        "Keep the hero readable in feed preview, use a clean benefit frame, and leave room for captions or social UI.",
      formatNote:
        "Facebook: feed/Reels safe, benefit-led copy, social proof or clear value in the first readable frame.",
      localizationNote:
        "Use direct benefit language and avoid overly niche slang because Facebook placements can reach broader age groups.",
      onScreenPrompt: "Why players care",
      openingShot:
        "Open with a readable feed-safe hero frame and a clear benefit cue.",
      closingShot:
        "End with social-proof or value-led CTA copy that works in feed and Reels placements.",
      maxOnScreenTextLength: 38,
      promptKeywords: ["feed safe", "reels safe", "benefit-led", "social proof"],
    };
  }

  if (normalizedChannel.includes("instagram")) {
    return {
      copyNote:
        "Lean into polished visual aspiration, reveal language, and concise story-first copy.",
      visualNote:
        "Use premium, high-contrast composition that works for Reels and Stories.",
      formatNote:
        "Instagram: polished Reels/Stories creative with aspirational reveal language and clean visual hierarchy.",
      localizationNote:
        "Favor premium, concise phrasing and avoid cluttered captions that reduce visual impact.",
      onScreenPrompt: "Watch the reveal",
      openingShot:
        "Open with a premium reveal frame built for Reels and Stories.",
      closingShot:
        "End on a polished CTA frame with safe space for Instagram UI.",
      maxOnScreenTextLength: 34,
      promptKeywords: ["premium reveal", "reels", "stories", "polished visual"],
    };
  }

  if (normalizedChannel.includes("youtube")) {
    return {
      copyNote:
        "Build around a 5-second skip-risk hook, a clear mid-roll payoff, and a CTA that can work after a longer viewing window.",
      visualNote:
        "Start with a strong 16:9 readable frame, then show a clear payoff beat before the viewer can skip.",
      formatNote:
        "YouTube: 16:9 or Shorts-aware, first 5 seconds must justify watching, include a retention beat before CTA.",
      localizationNote:
        "Use slightly fuller copy than short-form channels, but keep the first line clear before the skip point.",
      onScreenPrompt: "Before you skip",
      openingShot:
        "Open with a 5-second skip hook that states the fantasy before the viewer drops.",
      closingShot:
        "End with a payoff shot and install CTA after the retention beat.",
      maxOnScreenTextLength: 42,
      promptKeywords: ["5-second hook", "retention beat", "16:9 readable"],
    };
  }

  return {
    copyNote:
      "Keep the copy direct, readable, and easy to adapt for the channel placement.",
    visualNote:
      "Use a clean game-marketing composition with safe space for platform overlays.",
    formatNote:
      "Generic paid social: clear first frame, readable benefit, channel-safe composition, direct CTA.",
    localizationNote:
      "Keep copy adaptable and review any market-specific claims before launch.",
    onScreenPrompt: "Clear player benefit",
    openingShot:
      "Open with a readable hero frame built around the winning theme.",
    closingShot:
      "End with a direct CTA frame that can be adapted to the placement.",
    maxOnScreenTextLength: 36,
    promptKeywords: ["paid social", "clear first frame", "direct CTA"],
  };
}
