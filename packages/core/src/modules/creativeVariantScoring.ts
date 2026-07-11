import type { CreativeVariant } from "./creativeVariantGeneratorModule";
import {
  createCreativeVariantComplianceReport,
  type CreativeVariantComplianceReport,
} from "./creativeVariantCompliance";

export type CreativeVariantScoreDimension = {
  id: "hook" | "channel" | "market" | "production" | "brand";
  label: string;
  score: number;
  maxScore: number;
  note: string;
};

export type CreativeVariantScore = {
  total: number;
  maxScore: number;
  label: "Strong" | "Needs review" | "Weak";
  dimensions: CreativeVariantScoreDimension[];
  rationale: string;
};

export type CreativeVariantTestCell = {
  id: string;
  rank: number;
  variant: CreativeVariant;
  score: CreativeVariantScore;
  role: "Lead candidate" | "Challenger" | "Hold for revision";
  kpiFocus: string;
  productionNote: string;
};

export type CreativeVariantTestPlan = {
  objective: string;
  primaryKpi: string;
  guardrail: string;
  winnerCriteria: string;
  recommendation: string;
  cells: CreativeVariantTestCell[];
};

export type CreativeVariantAutoShortlistRecommendation = {
  variantKey: string;
  variantName: string;
  channel: string;
  market: string;
  selected: boolean;
  rankInTarget: number;
  score: Pick<CreativeVariantScore, "total" | "maxScore" | "label">;
  compliance: Pick<CreativeVariantComplianceReport, "label" | "passed" | "total">;
  reason: string;
  baselineComparison: string;
  nextAction: string;
};

export type CreativeVariantAutoShortlist = {
  shortlistedVariantKeys: string[];
  recommendations: CreativeVariantAutoShortlistRecommendation[];
  summary: {
    selectedCount: number;
    targetCount: number;
    reviewedCount: number;
    maxSelected: number;
    blockedCount: number;
    baselineCompared: boolean;
  };
};

const DEFAULT_CAMPAIGN_SHORTLIST_LIMIT = 6;

export function scoreCreativeVariant(
  variant: CreativeVariant,
): CreativeVariantScore {
  const dimensions: CreativeVariantScoreDimension[] = [
    scoreHookReadability(variant),
    scoreChannelFit(variant),
    scoreMarketFit(variant),
    scoreProductionReadiness(variant),
    scoreBrandSafety(variant),
  ];
  const total = dimensions.reduce((sum, dimension) => sum + dimension.score, 0);
  const maxScore = dimensions.reduce(
    (sum, dimension) => sum + dimension.maxScore,
    0,
  );

  return {
    total,
    maxScore,
    label: total >= 80 ? "Strong" : total >= 62 ? "Needs review" : "Weak",
    dimensions,
    rationale: createScoreRationale(dimensions),
  };
}

export function createCreativeVariantTestPlan(
  variants: CreativeVariant[],
): CreativeVariantTestPlan {
  const cells = variants
    .map((variant, index) => ({
      variant,
      originalIndex: index,
      score: scoreCreativeVariant(variant),
    }))
    .sort((left, right) => {
      const scoreDifference = right.score.total - left.score.total;

      return scoreDifference === 0
        ? left.originalIndex - right.originalIndex
        : scoreDifference;
    })
    .map<CreativeVariantTestCell>((entry, index) => ({
      id: createTestCellId(index),
      rank: index + 1,
      variant: entry.variant,
      score: entry.score,
      role: getTestCellRole(entry.score, index),
      kpiFocus: createKpiFocus(entry.variant),
      productionNote: createProductionNote(entry.variant, entry.score),
    }));
  const lead = cells[0];

  return {
    objective:
      "Identify which shortlisted creative variant has the strongest signal for channel-specific player acquisition.",
    primaryKpi:
      "CTR and IPM for first-pass creative quality; confirm with CPI, retention, or ROAS before scaling spend.",
    guardrail:
      "Reject variants that win clicks by weakening brand safety, misleading gameplay, or market fit.",
    winnerCriteria:
      "Promote a variant only when it beats the baseline and at least one challenger while staying within brand and production constraints.",
    recommendation: lead
      ? `Start with ${lead.variant.name} as the lead candidate, then test the next strongest challengers against it.`
      : "Shortlist variants before creating a test plan.",
    cells,
  };
}

export function createCreativeVariantAutoShortlist(
  variants: CreativeVariant[],
  campaignMetadata: Record<string, unknown> | undefined,
): CreativeVariantAutoShortlist {
  const baselineNotes = getOptionalString(campaignMetadata?.baselineCreativeNotes);
  const grouped = groupVariantsByTarget(variants);
  const targetRecommendations = Array.from(grouped.values()).flatMap((targetVariants) =>
    createTargetRecommendations(targetVariants, campaignMetadata, baselineNotes),
  );
  const selectedTargetLeadKeys = new Set(
    targetRecommendations
      .filter((recommendation) => recommendation.selected)
      .map((recommendation) => recommendation.variantKey),
  );
  const campaignSelectedKeys = selectCampaignShortlistKeys(
    targetRecommendations,
    DEFAULT_CAMPAIGN_SHORTLIST_LIMIT,
  );
  const recommendations = targetRecommendations.map((recommendation) =>
    applyCampaignSelection(
      recommendation,
      campaignSelectedKeys,
      selectedTargetLeadKeys,
    ),
  );
  const shortlistedVariantKeys = recommendations
    .filter((recommendation) => recommendation.selected)
    .map((recommendation) => recommendation.variantKey);

  return {
    shortlistedVariantKeys,
    recommendations,
    summary: {
      selectedCount: shortlistedVariantKeys.length,
      targetCount: grouped.size,
      reviewedCount: recommendations.length,
      maxSelected: DEFAULT_CAMPAIGN_SHORTLIST_LIMIT,
      blockedCount: recommendations.filter(
        (recommendation) => recommendation.compliance.label === "Blocked",
      ).length,
      baselineCompared: Boolean(baselineNotes),
    },
  };
}

function selectCampaignShortlistKeys(
  recommendations: CreativeVariantAutoShortlistRecommendation[],
  limit: number,
): Set<string> {
  let targetLeads = recommendations
    .filter(
      (recommendation) =>
        recommendation.selected && recommendation.compliance.label !== "Blocked",
    )
    .sort(compareRecommendationsForCampaignReview);

  if (!targetLeads.length) {
    targetLeads = [...recommendations].sort(compareRecommendationsForCampaignReview);
  }

  const selectedKeys = new Set<string>();
  const selectedChannels = new Set<string>();
  const selectedMarkets = new Set<string>();

  addDiverseRecommendations(targetLeads, selectedKeys, selectedChannels, "channel", limit);
  addDiverseRecommendations(targetLeads, selectedKeys, selectedMarkets, "market", limit);

  for (const recommendation of targetLeads) {
    if (selectedKeys.size >= limit) {
      break;
    }

    selectedKeys.add(recommendation.variantKey);
  }

  return selectedKeys;
}

function addDiverseRecommendations(
  recommendations: CreativeVariantAutoShortlistRecommendation[],
  selectedKeys: Set<string>,
  selectedValues: Set<string>,
  dimension: "channel" | "market",
  limit: number,
) {
  for (const recommendation of recommendations) {
    if (selectedKeys.size >= limit) {
      return;
    }

    const value = recommendation[dimension].toLowerCase();

    if (selectedValues.has(value)) {
      continue;
    }

    selectedKeys.add(recommendation.variantKey);
    selectedValues.add(value);
  }
}

function applyCampaignSelection(
  recommendation: CreativeVariantAutoShortlistRecommendation,
  campaignSelectedKeys: Set<string>,
  selectedTargetLeadKeys: Set<string>,
): CreativeVariantAutoShortlistRecommendation {
  const selected = campaignSelectedKeys.has(recommendation.variantKey);

  if (selected) {
    if (recommendation.compliance.label === "Blocked") {
      return {
        ...recommendation,
        selected: true,
        reason: `Mira selected this as the strongest available repair lead for ${recommendation.channel} / ${recommendation.market}, but it must be fixed before launch because compliance is blocked.`,
        nextAction:
          "Repair failed compliance checks, then prepare the layout preview for the final test pack.",
      };
    }

    return {
      ...recommendation,
      selected: true,
      reason: `Mira selected this for the final campaign test pack because it is the strongest ${recommendation.channel} / ${recommendation.market} candidate and improves channel-market coverage.`,
      nextAction:
        "Prepare the layout preview and include this variant in the exported A/B test pack.",
    };
  }

  if (selectedTargetLeadKeys.has(recommendation.variantKey)) {
    return {
      ...recommendation,
      selected: false,
      reason:
        "Mira marked this as a target lead, but held it as a backup so the final test pack stays focused.",
      nextAction:
        "Keep as a backup challenger; refine only if the selected test pack needs more coverage.",
    };
  }

  return {
    ...recommendation,
    selected: false,
  };
}

function compareRecommendationsForCampaignReview(
  left: CreativeVariantAutoShortlistRecommendation,
  right: CreativeVariantAutoShortlistRecommendation,
): number {
  const complianceDifference =
    getComplianceRank(right.compliance.label) - getComplianceRank(left.compliance.label);

  if (complianceDifference !== 0) {
    return complianceDifference;
  }

  const scoreDifference = right.score.total - left.score.total;

  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  return left.variantName.localeCompare(right.variantName);
}

function scoreHookReadability(
  variant: CreativeVariant,
): CreativeVariantScoreDimension {
  const words = splitWords(variant.hook);
  const hasMotivation = includesAny(variant.hook, [
    "power",
    "progression",
    "unlock",
    "win",
    "challenge",
    "survive",
    "compete",
    "rank",
  ]);
  const hasClearSubject = includesAny(variant.hook, [
    "hero",
    "knight",
    "armor",
    "skin",
    "weapon",
    "battle",
    "game",
  ]);
  const isConcise = words.length >= 5 && words.length <= 18;
  const score =
    8 + (isConcise ? 8 : 2) + (hasMotivation ? 5 : 0) + (hasClearSubject ? 4 : 0);

  return {
    id: "hook",
    label: "Hook clarity",
    score: clampScore(score, 25),
    maxScore: 25,
    note: isConcise
      ? "Readable opening hook."
      : "Review hook length for first-second clarity.",
  };
}

function scoreChannelFit(
  variant: CreativeVariant,
): CreativeVariantScoreDimension {
  const text = [
    variant.primaryCopy,
    variant.formatNotes,
    variant.conceptBrief,
    variant.comfyPromptDirection,
  ].join(" ");
  const hasChannel = textIncludes(text, variant.channel);
  const hasFormatCue = includesAny(text, [
    "vertical",
    "feed",
    "reels",
    "shorts",
    "first 1-2 seconds",
    "5 seconds",
    "safe space",
    "overlay",
  ]);
  const hasMotionCue = includesAny(text, [
    "cut",
    "motion",
    "fast",
    "opening",
    "frame",
    "shot",
  ]);
  const score = 7 + (hasChannel ? 6 : 0) + (hasFormatCue ? 7 : 0) + (hasMotionCue ? 5 : 0);

  return {
    id: "channel",
    label: "Channel fit",
    score: clampScore(score, 25),
    maxScore: 25,
    note: hasFormatCue
      ? "Includes channel format direction."
      : "Add clearer platform format constraints.",
  };
}

function scoreMarketFit(
  variant: CreativeVariant,
): CreativeVariantScoreDimension {
  const text = [
    variant.primaryCopy,
    variant.marketNotes,
    variant.localizationNotes,
    variant.comfyPromptDirection,
    variant.abHypothesis,
  ].join(" ");
  const hasMarket = textIncludes(text, variant.market);
  const hasLocalization = includesAny(text, [
    "local",
    "localized",
    "localization",
    "culture",
    "festival",
    "market",
    "idiom",
    "language",
    "cta",
  ]);
  const hasTestReason = textIncludes(variant.abHypothesis, variant.market);
  const score = 6 + (hasMarket ? 7 : 0) + (hasLocalization ? 6 : 0) + (hasTestReason ? 6 : 0);

  return {
    id: "market",
    label: "Market fit",
    score: clampScore(score, 25),
    maxScore: 25,
    note: hasMarket
      ? "Market is reflected in copy and notes."
      : "Add explicit market adaptation.",
  };
}

function scoreProductionReadiness(
  variant: CreativeVariant,
): CreativeVariantScoreDimension {
  const hasShotList = variant.shotList.length >= 3;
  const hasPrompt = splitWords(variant.comfyPromptDirection).length >= 8;
  const hasChecklist = variant.constraintsChecklist.length >= 3;
  const hasOnScreenText = variant.onScreenText.length >= 2;
  const score =
    4 +
    (hasShotList ? 4 : 0) +
    (hasPrompt ? 4 : 0) +
    (hasChecklist ? 3 : 0) +
    (hasOnScreenText ? 3 : 0);

  return {
    id: "production",
    label: "Production readiness",
    score: clampScore(score, 18),
    maxScore: 18,
    note: hasShotList && hasPrompt
      ? "Ready for visual briefing."
      : "Needs more production detail.",
  };
}

function scoreBrandSafety(
  variant: CreativeVariant,
): CreativeVariantScoreDimension {
  const text = [
    variant.primaryCopy,
    variant.conceptBrief,
    variant.formatNotes,
    variant.constraintsChecklist.join(" "),
  ].join(" ");
  const mentionsNoMisleading = includesAny(text, [
    "no misleading",
    "accurate",
    "readable",
    "brand",
    "premium",
    "safe",
  ]);
  const noUnsafeClaim = !includesAny(text, [
    "guaranteed",
    "official",
    "free money",
    "real cash",
    "impossible to lose",
  ]);
  const score = 3 + (mentionsNoMisleading ? 5 : 0) + (noUnsafeClaim ? 4 : 0);

  return {
    id: "brand",
    label: "Brand safety",
    score: clampScore(score, 12),
    maxScore: 12,
    note: noUnsafeClaim
      ? "No obvious risky claim detected."
      : "Review risky or misleading claims.",
  };
}

function createScoreRationale(
  dimensions: CreativeVariantScoreDimension[],
): string {
  const strongest = [...dimensions].sort((a, b) => b.score - a.score)[0];
  const weakest = [...dimensions].sort(
    (a, b) => a.score / a.maxScore - b.score / b.maxScore,
  )[0];

  return `${strongest.label} is the strongest signal. ${weakest.label} is the first area to review.`;
}

function createTestCellId(index: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  return `Cell ${alphabet[index] ?? index + 1}`;
}

function getTestCellRole(
  score: CreativeVariantScore,
  index: number,
): CreativeVariantTestCell["role"] {
  if (score.label === "Weak") {
    return "Hold for revision";
  }

  return index === 0 ? "Lead candidate" : "Challenger";
}

function createKpiFocus(variant: CreativeVariant): string {
  return `${variant.channel} ${variant.market}: compare hook click-through first, then check install quality before scaling.`;
}

function createProductionNote(
  variant: CreativeVariant,
  score: CreativeVariantScore,
): string {
  const weakest = [...score.dimensions].sort(
    (left, right) => left.score / left.maxScore - right.score / right.maxScore,
  )[0];

  return `${variant.angle}: produce with the current brief, then review ${weakest.label.toLowerCase()} before launch.`;
}

function createTargetRecommendations(
  variants: CreativeVariant[],
  campaignMetadata: Record<string, unknown> | undefined,
  baselineNotes: string | undefined,
): CreativeVariantAutoShortlistRecommendation[] {
  const ranked = variants
    .map((variant, originalIndex) => ({
      variant,
      originalIndex,
      score: scoreCreativeVariant(variant),
      compliance: createCreativeVariantComplianceReport(variant, campaignMetadata),
    }))
    .sort((left, right) => {
      const complianceDifference =
        getComplianceRank(right.compliance.label) -
        getComplianceRank(left.compliance.label);

      if (complianceDifference !== 0) {
        return complianceDifference;
      }

      const scoreDifference = right.score.total - left.score.total;

      return scoreDifference === 0
        ? left.originalIndex - right.originalIndex
        : scoreDifference;
    });
  const selected = ranked.find((entry) => entry.compliance.label !== "Blocked");

  return ranked.map((entry, index) => {
    const selectedForTarget =
      selected !== undefined && getVariantKey(entry.variant) === getVariantKey(selected.variant);

    return {
      variantKey: getVariantKey(entry.variant),
      variantName: entry.variant.name,
      channel: entry.variant.channel,
      market: entry.variant.market,
      selected: selectedForTarget,
      rankInTarget: index + 1,
      score: {
        total: entry.score.total,
        maxScore: entry.score.maxScore,
        label: entry.score.label,
      },
      compliance: {
        label: entry.compliance.label,
        passed: entry.compliance.passed,
        total: entry.compliance.total,
      },
      reason: createShortlistReason(entry, selectedForTarget, selected),
      baselineComparison: createBaselineComparison(entry.variant, baselineNotes),
      nextAction: createShortlistNextAction(entry, selectedForTarget),
    };
  });
}

function createShortlistReason(
  entry: {
    variant: CreativeVariant;
    score: CreativeVariantScore;
    compliance: CreativeVariantComplianceReport;
  },
  selected: boolean,
  selectedEntry:
    | {
        variant: CreativeVariant;
        score: CreativeVariantScore;
        compliance: CreativeVariantComplianceReport;
      }
    | undefined,
): string {
  if (selected) {
    return `Selected as the strongest non-blocked candidate for ${entry.variant.channel} in ${entry.variant.market}: ${entry.score.total}/${entry.score.maxScore} Mira score and ${entry.compliance.passed}/${entry.compliance.total} compliance checks.`;
  }

  if (entry.compliance.label === "Blocked") {
    const failedChecks = entry.compliance.checks
      .filter((check) => check.status === "fail")
      .map((check) => check.label)
      .join(", ");

    return `Do not test yet. Compliance is blocked${failedChecks ? ` by ${failedChecks}` : ""}.`;
  }

  if (!selectedEntry) {
    return "Hold for manual review because no non-blocked lead was found for this target.";
  }

  return `Hold as a challenger or revision. It scores below ${selectedEntry.variant.name} for the same channel-market target.`;
}

function createBaselineComparison(
  variant: CreativeVariant,
  baselineNotes: string | undefined,
): string {
  if (!baselineNotes) {
    return "No baseline notes were provided; compare this variant against the current best creative before scaling spend.";
  }

  return `Against the baseline: ${baselineNotes} This variant responds with ${variant.angle}, clearer ${variant.channel} format direction, ${variant.market} localization, and an explicit ${variant.cta} CTA.`;
}

function createShortlistNextAction(
  entry: {
    variant: CreativeVariant;
    score: CreativeVariantScore;
    compliance: CreativeVariantComplianceReport;
  },
  selected: boolean,
): string {
  if (entry.compliance.label === "Blocked") {
    return "Revise failed compliance checks before adding this variant to the test pack.";
  }

  if (selected) {
    return "Prepare a layout preview and export this as the lead A/B candidate.";
  }

  const weakest = [...entry.score.dimensions].sort(
    (left, right) => left.score / left.maxScore - right.score / right.maxScore,
  )[0];

  return `Revise ${weakest.label.toLowerCase()} before using this as a challenger.`;
}

function groupVariantsByTarget(
  variants: CreativeVariant[],
): Map<string, CreativeVariant[]> {
  const grouped = new Map<string, CreativeVariant[]>();

  variants.forEach((variant) => {
    const key = `${variant.channel}::${variant.market}`.toLowerCase();
    grouped.set(key, [...(grouped.get(key) ?? []), variant]);
  });

  return grouped;
}

function getComplianceRank(label: CreativeVariantComplianceReport["label"]): number {
  if (label === "Ready") {
    return 2;
  }

  if (label === "Needs review") {
    return 1;
  }

  return 0;
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}

function getOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length ? value : undefined;
}

function splitWords(value: string): string[] {
  return value.trim().split(/\s+/).filter(Boolean);
}

function textIncludes(value: string, search: string): boolean {
  return value.toLowerCase().includes(search.toLowerCase());
}

function includesAny(value: string, keywords: string[]): boolean {
  const normalized = value.toLowerCase();

  return keywords.some((keyword) => normalized.includes(keyword.toLowerCase()));
}

function clampScore(score: number, maxScore: number): number {
  return Math.max(0, Math.min(maxScore, score));
}
