import type { CreativeVariantInput } from "../modules/creativeVariantGeneratorModule";

export type CampaignBriefTargetVariant = {
  market: string;
  channel: string;
  ratio?: string;
  tone?: string;
  hookLimit?: string;
  cta?: string;
  language?: string;
  notes: string[];
};

export type CampaignBriefAbDirection = {
  name: string;
  focus: string;
};

export type ParsedCampaignBrief = {
  parameters: Partial<CreativeVariantInput>;
  campaignName?: string;
  gameTitle?: string;
  campaignPhase?: string;
  protectedBrandElements: string[];
  flexibleElements: string[];
  forbiddenChanges: string[];
  targetVariants: CampaignBriefTargetVariant[];
  abTestDirections: CampaignBriefAbDirection[];
  summary: string;
};

type SectionMap = Map<string, string[]>;

const marketLocales: Record<string, string> = {
  "Hong Kong": "Traditional Chinese, English",
  Indonesia: "Indonesian",
  Philippines: "English, Filipino",
  Singapore: "English",
  Taiwan: "Traditional Chinese",
  Thailand: "Thai",
  Vietnam: "Vietnamese",
};

export function parseCampaignBrief(rawBrief: string): ParsedCampaignBrief {
  const text = normalizeWhitespace(rawBrief);
  const sections = collectMarkdownSections(text);
  const campaignSection = sections.get("campaign") ?? [];
  const campaignFields = parseBoldKeyValueLines(campaignSection);
  const targetVariants = parseTargetVariants(getSection(sections, "target variants"));
  const abTestDirections = parseAbTestDirections(
    getSection(sections, "ab test directions", "a/b test directions"),
  );
  const protectedBrandElements = parseBulletSection(
    sections,
    "protected brand elements",
  );
  const flexibleElements = parseBulletSection(sections, "flexible elements");
  const forbiddenChanges = parseBulletSection(sections, "forbidden changes");
  const playerMotivations = parseBulletSection(sections, "player motivations");
  const whyThemeWorks = sectionToSentence(
    getSection(sections, "why the theme works"),
  );
  const requiredOutputs = parseBulletSection(sections, "required outputs per variant");
  const channels = unique(targetVariants.map((variant) => variant.channel));
  const markets = unique(targetVariants.map((variant) => variant.market));
  const locales = unique(
    targetVariants.map((variant) =>
      variant.language?.trim() ||
      marketLocales[variant.market] ||
      "English",
    ),
  );
  const tones = unique(
    targetVariants
      .map((variant) => variant.tone)
      .filter((tone): tone is string => Boolean(tone)),
  );
  const winningTheme =
    campaignFields["winning theme"] ||
    firstNonEmptyLine(sections.get("winning theme") ?? []) ||
    "";
  const gameTitle = campaignFields.game;
  const campaignPhase = campaignFields["campaign phase"];

  const parameters: Partial<CreativeVariantInput> = {
    rawCampaignBrief: text,
    campaignName: campaignPhase,
    gameTitle,
    campaignPhase,
    winningTheme,
    gameGenre: inferGameGenre(text, gameTitle),
    brandGuidelines: createBrandGuidelines({
      protectedBrandElements,
      forbiddenChanges,
      requiredOutputs,
    }),
    baselineCreativeNotes: whyThemeWorks,
    channel: channels.join(", "),
    market: markets.join(", "),
    locale: locales.join(", "),
    seasonalMoment: "",
    playerMotivation: playerMotivations.join(", "),
    tone: tones.join(", "),
    variantCount: abTestDirections.length || 3,
    protectedBrandElements,
    flexibleElements,
    forbiddenChanges,
    targetVariants,
    abTestDirections,
  };

  return {
    parameters: removeEmptyParameters(parameters),
    campaignName: campaignPhase,
    gameTitle,
    campaignPhase,
    protectedBrandElements,
    flexibleElements,
    forbiddenChanges,
    targetVariants,
    abTestDirections,
    summary: createParseSummary({
      abTestDirections,
      channels,
      gameTitle,
      markets,
      targetVariants,
      winningTheme,
    }),
  };
}

function collectMarkdownSections(text: string): SectionMap {
  const sections: SectionMap = new Map();
  let current = "root";

  for (const line of text.split("\n")) {
    const heading = line.match(/^(#{1,6})\s+(.+)$/);

    if (heading && (heading[1] ?? "").length <= 3) {
      current = normalizeSectionName(heading[2] ?? "");
      if (!sections.has(current)) {
        sections.set(current, []);
      }
      continue;
    }

    if (!sections.has(current)) {
      sections.set(current, []);
    }

    sections.get(current)?.push(line);
  }

  return sections;
}

function parseBoldKeyValueLines(lines: string[]): Record<string, string> {
  const values: Record<string, string> = {};

  for (const line of lines) {
    const match = line.match(/^\s*\*\*([^*]+):\*\*\s*(.+?)\s*$/);

    if (!match) {
      continue;
    }

    values[normalizeSectionName(match[1] ?? "")] = cleanText(match[2] ?? "");
  }

  return values;
}

function getSection(sections: SectionMap, ...names: string[]): string[] {
  for (const name of names) {
    const section = sections.get(name);

    if (section) {
      return section;
    }
  }

  return [];
}

function parseBulletSection(sections: SectionMap, sectionName: string): string[] {
  return (sections.get(sectionName) ?? [])
    .map((line) => line.match(/^\s*[*-]\s+(.+)$/)?.[1] ?? "")
    .map(cleanText)
    .filter(Boolean);
}

function parseTargetVariants(lines: string[]): CampaignBriefTargetVariant[] {
  const variants: CampaignBriefTargetVariant[] = [];
  let current: CampaignBriefTargetVariant | undefined;

  for (const line of lines) {
    const heading = line.match(/^#{4,6}\s+(.+)$/);

    if (heading) {
      const [market = "", channel = ""] = (heading[1] ?? "")
        .split(/[—-]/)
        .map(cleanText);

      current = {
        channel: normalizeChannel(channel),
        market: normalizeMarket(market),
        notes: [],
      };
      variants.push(current);
      continue;
    }

    if (!current) {
      continue;
    }

    const bullet = line.match(/^\s*[*-]\s+(.+)$/)?.[1];

    if (!bullet) {
      continue;
    }

    const keyValue = bullet.match(/^([^:]+):\s*(.+)$/);

    if (!keyValue) {
      current.notes.push(cleanText(bullet));
      continue;
    }

    const key = normalizeSectionName(keyValue[1] ?? "");
    const value = cleanText(keyValue[2] ?? "");

    if (key === "ratio") {
      current.ratio = value;
    } else if (key === "tone") {
      current.tone = value;
    } else if (key === "hook") {
      current.hookLimit = value;
    } else if (key === "cta") {
      current.cta = value;
    } else if (key === "language") {
      current.language = value;
    } else {
      current.notes.push(`${cleanText(keyValue[1] ?? "")}: ${value}`);
    }
  }

  return variants.filter((variant) => variant.market && variant.channel);
}

function parseAbTestDirections(lines: string[]): CampaignBriefAbDirection[] {
  const directions: CampaignBriefAbDirection[] = [];
  let current: CampaignBriefAbDirection | undefined;

  for (const line of lines) {
    const heading = line.match(/^\s*\*\*([^*]+)\*\*\s*$/);

    if (heading) {
      current = {
        focus: "",
        name: cleanText(heading[1] ?? ""),
      };
      directions.push(current);
      continue;
    }

    if (!current) {
      continue;
    }

    const focus = line.match(/^\s*Focus\s+on\s+(.+)\.?\s*$/i);

    if (focus) {
      current.focus = cleanText(focus[1] ?? "");
    }
  }

  return directions.filter((direction) => direction.name && direction.focus);
}

function createBrandGuidelines({
  forbiddenChanges,
  protectedBrandElements,
  requiredOutputs,
}: {
  forbiddenChanges: string[];
  protectedBrandElements: string[];
  requiredOutputs: string[];
}): string {
  const parts = [
    protectedBrandElements.length
      ? `Protect: ${protectedBrandElements.join(", ")}.`
      : "",
    forbiddenChanges.length ? `Do not: ${forbiddenChanges.join(", ")}.` : "",
    requiredOutputs.length
      ? `Required outputs: ${requiredOutputs.join(", ")}.`
      : "",
    "Keep the first read clear, channel-safe, and truthful to gameplay.",
  ].filter(Boolean);

  return parts.join(" ");
}

function inferGameGenre(text: string, gameTitle: string | undefined): string {
  const normalized = `${text} ${gameTitle ?? ""}`.toLowerCase();

  if (normalized.includes("arcade") || normalized.includes("firepower")) {
    return "arcade action shooter";
  }

  if (normalized.includes("rpg")) {
    return "action RPG";
  }

  return "action game";
}

function createParseSummary({
  abTestDirections,
  channels,
  gameTitle,
  markets,
  targetVariants,
  winningTheme,
}: {
  abTestDirections: CampaignBriefAbDirection[];
  channels: string[];
  gameTitle?: string;
  markets: string[];
  targetVariants: CampaignBriefTargetVariant[];
  winningTheme: string;
}): string {
  return [
    gameTitle ? `Game: ${gameTitle}` : "",
    winningTheme ? `Theme: ${winningTheme}` : "",
    targetVariants.length
      ? `Targets: ${targetVariants.length} channel-market layouts`
      : "",
    channels.length ? `Channels: ${channels.join(", ")}` : "",
    markets.length ? `Markets: ${markets.join(", ")}` : "",
    abTestDirections.length
      ? `A/B directions: ${abTestDirections.map((direction) => direction.name).join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

function removeEmptyParameters(
  parameters: Partial<CreativeVariantInput>,
): Partial<CreativeVariantInput> {
  return Object.fromEntries(
    Object.entries(parameters).filter(([, value]) => {
      if (Array.isArray(value)) {
        return value.length > 0;
      }

      return value !== undefined && value !== "";
    }),
  ) as Partial<CreativeVariantInput>;
}

function firstNonEmptyLine(lines: string[]): string {
  return cleanText(lines.find((line) => line.trim()) ?? "");
}

function sectionToSentence(lines: string[]): string {
  return lines.map(cleanText).filter(Boolean).join(" ");
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\r\n/g, "\n").trim();
}

function normalizeSectionName(value: string): string {
  return cleanText(value).toLowerCase();
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeMarket(value: string): string {
  return value.replace(/\(([^)]*)\)/g, "").trim();
}

function normalizeChannel(value: string): string {
  const normalized = value.toLowerCase();

  if (normalized === "social feed") {
    return "Social Feed";
  }

  return value.trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.map(cleanText).filter(Boolean))];
}
