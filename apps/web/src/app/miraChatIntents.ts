import type {
  CampaignBriefPlanParameters,
  CreativeVariantInput,
} from "@gameflow/core";

export type MiraChatStage =
  | "brief"
  | "variants"
  | "review"
  | "approve"
  | "layout"
  | "export";

export type CampaignTargetPair = CreativeVariantInput["targetVariants"][number];

export type TargetPairEdit = {
  action: "add" | "remove";
  channel: string;
  market: string;
};

export type TargetPairEditResult = {
  edits: TargetPairEdit[];
  added: CampaignTargetPair[];
  removed: CampaignTargetPair[];
  targetVariants: CampaignTargetPair[];
  campaignUpdates: CampaignBriefPlanParameters;
  changed: boolean;
};

const channelDefinitions = [
  {
    aliases: ["social feed", "social media", "social"],
    channel: "Social Feed",
    ratio: "1:1",
    hookLimit: "Maximum 70 characters",
  },
  {
    aliases: ["google ads", "google ad"],
    channel: "Google Ads",
    ratio: "1:1",
    hookLimit: "Maximum 30 characters",
  },
  {
    aliases: ["tik tok", "tiktok"],
    channel: "TikTok",
    ratio: "9:16",
    hookLimit: "Maximum 55 characters",
  },
  {
    aliases: ["facebook", "fb"],
    channel: "Facebook",
    ratio: "4:5",
    hookLimit: "Maximum 90 characters",
  },
  {
    aliases: ["instagram", "ig"],
    channel: "Instagram",
    ratio: "4:5",
    hookLimit: "Maximum 70 characters",
  },
  {
    aliases: ["youtube", "yt"],
    channel: "YouTube",
    ratio: "16:9",
    hookLimit: "Maximum 70 characters",
  },
] as const;

const marketDefinitions = [
  {
    aliases: ["united states", "u.s.", "usa", "us"],
    market: "United States",
    language: "English",
    cta: "Play now",
  },
  {
    aliases: ["united kingdom", "great britain", "uk"],
    market: "UK",
    language: "English",
    cta: "Play now",
  },
  {
    aliases: ["hong kong", "hk"],
    market: "Hong Kong",
    language: "Traditional Chinese, English",
    cta: "立即遊玩",
  },
  {
    aliases: ["philippines", "philippine", "ph"],
    market: "Philippines",
    language: "English, Filipino",
    cta: "Install now",
  },
  {
    aliases: ["indonesia", "indonesian"],
    market: "Indonesia",
    language: "Indonesian",
    cta: "Mainkan sekarang",
  },
  {
    aliases: ["singapore", "sg"],
    market: "Singapore",
    language: "English",
    cta: "Play now",
  },
  {
    aliases: ["thailand", "thai"],
    market: "Thailand",
    language: "Thai",
    cta: "เล่นเลย",
  },
  {
    aliases: ["vietnam", "viet nam", "vietnamese"],
    market: "Vietnam",
    language: "Vietnamese",
    cta: "Chơi ngay",
  },
  {
    aliases: ["taiwan", "tw"],
    market: "Taiwan",
    language: "Traditional Chinese",
    cta: "立即遊玩",
  },
] as const;

const addActionPattern = /\b(?:add|include|create|target|use)\b/gi;
const removeActionPattern = /\b(?:remove|delete|drop|exclude)\b/gi;

/**
 * Detects an instruction to execute the registered creative-variant workflow.
 * Short deictic commands are accepted only in the Brief and Variants stages,
 * where "run it" has an unambiguous, safe meaning.
 */
export function isCreativeVariantRunRequest(
  message: string,
  stage: MiraChatStage,
): boolean {
  if (stage !== "brief" && stage !== "variants") {
    return false;
  }

  const normalized = normalizeMessage(message);

  if (
    !normalized ||
    /\b(?:do not|don't|dont|stop|cancel|why|how|explain)\b/.test(normalized) ||
    isReviewSelectionRequest(normalized)
  ) {
    return false;
  }

  const executionVerb =
    /\b(?:generate|run|start|create|build|produce|make)\b/.test(normalized);
  const creativeObject =
    /\b(?:creative\s+)?variants?\b|\b(?:creative|campaign|test)\s+pack\b|\bvariant\s+generator\b/.test(
      normalized,
    );
  const contextualGoAhead =
    /\b(?:go ahead|proceed|run it|start it|generate them|create them|make them)\b/.test(
      normalized,
    );

  return (executionVerb && creativeObject) || contextualGoAhead;
}

/**
 * Extracts only explicit field assignments. General discussion and candidate
 * selection requests intentionally return no campaign changes.
 */
export function inferExplicitCampaignBriefUpdates(
  message: string,
): CampaignBriefPlanParameters {
  const normalized = normalizeMessage(message);

  if (!normalized || isReviewSelectionRequest(normalized)) {
    return {};
  }

  const updates: CampaignBriefPlanParameters = {};

  assignStringField(
    updates,
    "winningTheme",
    extractExplicitValue(message, ["winning theme", "campaign theme", "theme"]),
  );
  assignStringField(
    updates,
    "gameGenre",
    extractExplicitValue(message, ["game genre", "genre"]),
  );
  assignStringField(
    updates,
    "brandGuidelines",
    extractExplicitValue(message, ["brand guidelines", "brand rules"]),
  );
  assignStringField(
    updates,
    "baselineCreativeNotes",
    extractExplicitValue(message, ["baseline creative notes", "baseline notes"]),
  );
  assignStringField(
    updates,
    "playerMotivation",
    extractExplicitValue(message, ["player motivation", "player motivations"]),
  );
  assignStringField(
    updates,
    "seasonalMoment",
    extractExplicitValue(message, ["seasonal moment", "season"]),
  );
  assignStringField(
    updates,
    "tone",
    extractExplicitValue(message, ["creative tone", "tone"]),
  );
  assignStringField(
    updates,
    "locale",
    extractExplicitValue(message, ["locale", "language"]),
  );

  const variantCountValue = extractExplicitValue(message, [
    "variant count",
    "variants each",
  ]);
  const variantCount = variantCountValue?.match(/\b([1-6])\b/)?.[1];

  if (variantCount) {
    updates.variantCount = Number(variantCount);
  }

  return updates;
}

/**
 * Applies explicit channel-market add/remove commands to the existing target
 * matrix. Existing pairs and their authored constraints remain untouched.
 */
export function inferTargetPairEdits(
  message: string,
  currentParameters: Record<string, unknown> = {},
): TargetPairEditResult | undefined {
  const normalized = normalizeMessage(message);

  if (!normalized || isReviewSelectionRequest(normalized)) {
    return undefined;
  }

  const edits = extractTargetPairEdits(normalized);

  if (!edits.length) {
    return undefined;
  }

  const originalTargets = readTargetPairs(currentParameters.targetVariants);
  const nextTargets = [...originalTargets];
  const added: CampaignTargetPair[] = [];
  const removed: CampaignTargetPair[] = [];

  for (const edit of edits) {
    const index = nextTargets.findIndex(
      (target) => targetPairKey(target) === targetPairKey(edit),
    );

    if (edit.action === "add" && index === -1) {
      const target = createTargetPair(edit.channel, edit.market);
      nextTargets.push(target);
      added.push(target);
    } else if (edit.action === "remove" && index !== -1) {
      const [target] = nextTargets.splice(index, 1);

      if (target) {
        removed.push(target);
      }
    }
  }

  const campaignUpdates = createTargetMatrixCampaignUpdates(nextTargets);

  return {
    edits,
    added,
    removed,
    targetVariants: nextTargets,
    campaignUpdates,
    changed: added.length > 0 || removed.length > 0,
  };
}

export function createTargetMatrixCampaignUpdates(
  targetVariants: CampaignTargetPair[],
): CampaignBriefPlanParameters {
  return {
    targetVariants,
    channel: unique(targetVariants.map((target) => target.channel)).join(", "),
    market: unique(targetVariants.map((target) => target.market)).join(", "),
    locale: unique(
      targetVariants.map(
        (target) =>
          target.language || findMarketDefinition(target.market)?.language || "English",
      ),
    ).join(", "),
  };
}

function extractTargetPairEdits(message: string): TargetPairEdit[] {
  const actionMatches = [
    ...message.matchAll(addActionPattern),
    ...message.matchAll(removeActionPattern),
  ].sort((left, right) => (left.index ?? 0) - (right.index ?? 0));
  const edits: TargetPairEdit[] = [];

  for (let index = 0; index < actionMatches.length; index += 1) {
    const actionMatch = actionMatches[index];
    const nextMatch = actionMatches[index + 1];
    const actionWord = actionMatch?.[0]?.toLowerCase() ?? "";
    const action: TargetPairEdit["action"] = /remove|delete|drop|exclude/.test(
      actionWord,
    )
      ? "remove"
      : "add";
    const segmentStart = (actionMatch?.index ?? 0) + (actionMatch?.[0]?.length ?? 0);
    const segmentEnd = nextMatch?.index ?? message.length;
    const segment = message.slice(segmentStart, segmentEnd);

    edits.push(...extractPairsFromSegment(segment, action));
  }

  return dedupeEdits(edits);
}

function extractPairsFromSegment(
  segment: string,
  action: TargetPairEdit["action"],
): TargetPairEdit[] {
  const channelPattern = createAliasPattern(
    channelDefinitions.flatMap((definition) => [...definition.aliases]),
  );
  const marketPattern = createAliasPattern(
    marketDefinitions.flatMap((definition) => [...definition.aliases]),
  );
  const patterns = [
    new RegExp(
      `\\b(${channelPattern})\\b(?:\\s+channel)?\\s+(?:for|in|to)\\s+(?:the\\s+)?(${marketPattern})\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(${marketPattern})\\b(?:\\s+market)?\\s+(?:on|for|with|to)\\s+(?:the\\s+)?(${channelPattern})\\b`,
      "gi",
    ),
    new RegExp(`\\b(${marketPattern})\\s+(${channelPattern})\\b`, "gi"),
  ];
  const pairs: TargetPairEdit[] = [];

  for (const [patternIndex, pattern] of patterns.entries()) {
    for (const match of segment.matchAll(pattern)) {
      const channelAlias = patternIndex === 0 ? match[1] : match[2];
      const marketAlias = patternIndex === 0 ? match[2] : match[1];
      const channel = findChannelDefinition(channelAlias ?? "")?.channel;
      const market = findMarketDefinition(marketAlias ?? "")?.market;

      if (channel && market) {
        pairs.push({ action, channel, market });
      }
    }
  }

  return dedupeEdits(pairs);
}

function extractExplicitValue(message: string, fieldNames: string[]): string | undefined {
  for (const fieldName of fieldNames) {
    const escapedField = escapeRegExp(fieldName);
    const patterns = [
      new RegExp(
        `(?:set|change|update|revise|make)\\s+(?:the\\s+|our\\s+)?${escapedField}\\s+(?:to|as|into)(?:\\s+be)?\\s+(.+)`,
        "i",
      ),
      new RegExp(`${escapedField}\\s*[:=]\\s*(.+)`, "i"),
    ];

    for (const pattern of patterns) {
      const value = message.match(pattern)?.[1];

      if (value) {
        return cleanExplicitValue(value);
      }
    }
  }

  return undefined;
}

function cleanExplicitValue(value: string): string | undefined {
  const cleaned = value
    .split(/\r?\n/)[0]
    ?.replace(/\s+(?:please|thanks|thank you)[.!?]*$/i, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/[.!?]+$/g, "")
    .trim();

  if (
    /^(?:be\s+)?(?:different|new|better|stronger|improved|more creative|more interesting)$/i.test(
      cleaned ?? "",
    )
  ) {
    return undefined;
  }

  return cleaned || undefined;
}

function assignStringField<K extends keyof CampaignBriefPlanParameters>(
  updates: CampaignBriefPlanParameters,
  field: K,
  value: string | undefined,
): void {
  if (value !== undefined) {
    updates[field] = value as CampaignBriefPlanParameters[K];
  }
}

function isReviewSelectionRequest(message: string): boolean {
  const decision =
    /\b(?:review|compare|recommend|rank|shortlist|select|pick|choose|approve|winner|winners|best|strongest)\b/.test(
      message,
    );
  const subject =
    /\b(?:candidate|candidates|variant|variants|creative|creatives|winner|winners|market|markets|approval|approve)\b/.test(
      message,
    );

  return decision && subject;
}

function createTargetPair(channel: string, market: string): CampaignTargetPair {
  const channelDefinition = findChannelDefinition(channel);
  const marketDefinition = findMarketDefinition(market);

  return {
    channel,
    market,
    ratio: channelDefinition?.ratio ?? "1:1",
    hookLimit: channelDefinition?.hookLimit ?? "Maximum 70 characters",
    cta: marketDefinition?.cta ?? "Play now",
    language: marketDefinition?.language ?? "English",
    notes: [],
  };
}

function readTargetPairs(value: unknown): CampaignTargetPair[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((target) => {
    if (
      !target ||
      typeof target !== "object" ||
      !("channel" in target) ||
      !("market" in target) ||
      typeof target.channel !== "string" ||
      typeof target.market !== "string"
    ) {
      return [];
    }

    return [
      {
        ...target,
        channel: target.channel,
        market: target.market,
        notes: Array.isArray((target as CampaignTargetPair).notes)
          ? (target as CampaignTargetPair).notes
          : [],
      } as CampaignTargetPair,
    ];
  });
}

function findChannelDefinition(value: string) {
  const normalized = normalizeMessage(value);

  return channelDefinitions.find(
    (definition) =>
      normalizeMessage(definition.channel) === normalized ||
      definition.aliases.some((alias) => normalizeMessage(alias) === normalized),
  );
}

function findMarketDefinition(value: string) {
  const normalized = normalizeMessage(value);

  return marketDefinitions.find(
    (definition) =>
      normalizeMessage(definition.market) === normalized ||
      definition.aliases.some((alias) => normalizeMessage(alias) === normalized),
  );
}

function targetPairKey(target: Pick<CampaignTargetPair, "channel" | "market">): string {
  return `${normalizeMessage(target.channel)}::${normalizeMessage(target.market)}`;
}

function dedupeEdits(edits: TargetPairEdit[]): TargetPairEdit[] {
  const seen = new Set<string>();

  return edits.filter((edit) => {
    const key = `${edit.action}::${targetPairKey(edit)}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function createAliasPattern(aliases: readonly string[]): string {
  return [...aliases]
    .sort((left, right) => right.length - left.length)
    .map(escapeRegExp)
    .join("|");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMessage(message: string): string {
  return message.toLowerCase().replace(/\s+/g, " ").trim();
}
