import type { CreativeVariant } from "./creativeVariantGeneratorModule";

export type CreativeVariantComplianceStatus = "pass" | "warn" | "fail";

export type CreativeVariantComplianceCheck = {
  id:
    | "target"
    | "cta"
    | "hook"
    | "format"
    | "brand"
    | "forbidden"
    | "outputs";
  label: string;
  status: CreativeVariantComplianceStatus;
  note: string;
};

export type CreativeVariantComplianceReport = {
  label: "Ready" | "Needs review" | "Blocked";
  passed: number;
  total: number;
  checks: CreativeVariantComplianceCheck[];
};

type CampaignTargetVariant = {
  market: string;
  channel: string;
  ratio?: string;
  hookLimit?: string;
  cta?: string;
  notes?: string[];
};

type CampaignMetadata = {
  protectedBrandElements?: unknown;
  forbiddenChanges?: unknown;
  targetVariants?: unknown;
};

export function createCreativeVariantComplianceReport(
  variant: CreativeVariant,
  campaignMetadata: CampaignMetadata | undefined,
): CreativeVariantComplianceReport {
  const target = findTargetVariant(variant, campaignMetadata);
  const checks: CreativeVariantComplianceCheck[] = [
    checkTargetVariant(variant, target, campaignMetadata),
    checkCta(variant, target),
    checkHookLength(variant, target),
    checkFormat(variant, target),
    checkProtectedBrandElements(variant, campaignMetadata),
    checkForbiddenChanges(variant, campaignMetadata),
    checkRequiredOutputs(variant),
  ];
  const passed = checks.filter((check) => check.status === "pass").length;
  const hasFail = checks.some((check) => check.status === "fail");
  const hasWarn = checks.some((check) => check.status === "warn");

  return {
    checks,
    label: hasFail ? "Blocked" : hasWarn ? "Needs review" : "Ready",
    passed,
    total: checks.length,
  };
}

function checkTargetVariant(
  variant: CreativeVariant,
  target: CampaignTargetVariant | undefined,
  campaignMetadata: CampaignMetadata | undefined,
): CreativeVariantComplianceCheck {
  const targets = getTargetVariants(campaignMetadata);

  if (!targets.length) {
    return {
      id: "target",
      label: "Target match",
      note: "No parsed target variants were provided.",
      status: "warn",
    };
  }

  return target
    ? {
        id: "target",
        label: "Target match",
        note: `Matches ${target.market} / ${target.channel} from the brief.`,
        status: "pass",
      }
    : {
        id: "target",
        label: "Target match",
        note: `${variant.market} / ${variant.channel} is not listed in the parsed brief targets.`,
        status: "fail",
      };
}

function checkCta(
  variant: CreativeVariant,
  target: CampaignTargetVariant | undefined,
): CreativeVariantComplianceCheck {
  if (!target?.cta) {
    return {
      id: "cta",
      label: "CTA",
      note: "No target CTA was specified for this channel-market pair.",
      status: "warn",
    };
  }

  const text = [variant.cta, ...variant.onScreenText].join(" ");
  const matches = textIncludes(text, target.cta);

  return {
    id: "cta",
    label: "CTA",
    note: matches
      ? `Uses target CTA: ${target.cta}.`
      : `Expected CTA "${target.cta}" but variant uses "${variant.cta}".`,
    status: matches ? "pass" : "fail",
  };
}

function checkHookLength(
  variant: CreativeVariant,
  target: CampaignTargetVariant | undefined,
): CreativeVariantComplianceCheck {
  const maxLength = getHookMaxLength(target?.hookLimit);

  if (!maxLength) {
    return {
      id: "hook",
      label: "Hook length",
      note: variant.hook.length <= 75
        ? "Hook is concise enough for a first-pass review."
        : "Hook is long; review first-screen readability.",
      status: variant.hook.length <= 75 ? "pass" : "warn",
    };
  }

  return {
    id: "hook",
    label: "Hook length",
    note: `${variant.hook.length}/${maxLength} characters.`,
    status: variant.hook.length <= maxLength ? "pass" : "fail",
  };
}

function checkFormat(
  variant: CreativeVariant,
  target: CampaignTargetVariant | undefined,
): CreativeVariantComplianceCheck {
  if (!target?.ratio) {
    return {
      id: "format",
      label: "Format",
      note: "No target ratio was specified.",
      status: "warn",
    };
  }

  const mentionsRatio = textIncludes(variant.formatNotes, target.ratio);

  return {
    id: "format",
    label: "Format",
    note: mentionsRatio
      ? `Includes target ratio ${target.ratio}.`
      : `Target ratio ${target.ratio} is not reflected in format notes.`,
    status: mentionsRatio ? "pass" : "warn",
  };
}

function checkProtectedBrandElements(
  variant: CreativeVariant,
  campaignMetadata: CampaignMetadata | undefined,
): CreativeVariantComplianceCheck {
  const protectedElements = toStringArray(campaignMetadata?.protectedBrandElements);

  if (!protectedElements.length) {
    return {
      id: "brand",
      label: "Brand protection",
      note: "No protected brand elements were parsed.",
      status: "warn",
    };
  }

  const variantText = getVariantComplianceText(variant);
  const covered = protectedElements.filter((element) =>
    textIncludes(variantText, element),
  );

  return {
    id: "brand",
    label: "Brand protection",
    note:
      covered.length > 0
        ? `${covered.length}/${protectedElements.length} protected elements acknowledged.`
        : "Protected elements were parsed but not explicitly acknowledged in the handoff.",
    status:
      covered.length === protectedElements.length
        ? "pass"
        : "warn",
  };
}

function checkForbiddenChanges(
  variant: CreativeVariant,
  campaignMetadata: CampaignMetadata | undefined,
): CreativeVariantComplianceCheck {
  const forbiddenChanges = toStringArray(campaignMetadata?.forbiddenChanges);

  if (!forbiddenChanges.length) {
    return {
      id: "forbidden",
      label: "Forbidden changes",
      note: "No forbidden changes were parsed.",
      status: "warn",
    };
  }

  const variantText = getVariantComplianceText(variant);
  const acknowledged = forbiddenChanges.filter((change) =>
    textIncludes(variantText, change),
  );

  return {
    id: "forbidden",
    label: "Forbidden changes",
    note:
      acknowledged.length > 0
        ? `${acknowledged.length}/${forbiddenChanges.length} forbidden rules acknowledged.`
        : "Forbidden rules were parsed but not explicitly acknowledged in the handoff.",
    status:
      acknowledged.length === forbiddenChanges.length
        ? "pass"
        : "warn",
  };
}

function checkRequiredOutputs(
  variant: CreativeVariant,
): CreativeVariantComplianceCheck {
  const requiredFields = [
    variant.hook,
    variant.primaryCopy,
    variant.cta,
    variant.conceptBrief,
    variant.renderDirection,
    variant.comfyPromptDirection,
  ];
  const hasRequiredText = requiredFields.every((value) => value.trim().length > 0);
  const hasLists =
    variant.onScreenText.length > 0 &&
    variant.shotList.length > 0 &&
    variant.constraintsChecklist.length > 0;

  return {
    id: "outputs",
    label: "Required outputs",
    note: hasRequiredText && hasLists
      ? "Copy, concept, production notes, prompt direction, and checklist are present."
      : "Missing one or more handoff fields.",
    status: hasRequiredText && hasLists ? "pass" : "fail",
  };
}

function findTargetVariant(
  variant: CreativeVariant,
  campaignMetadata: CampaignMetadata | undefined,
): CampaignTargetVariant | undefined {
  return getTargetVariants(campaignMetadata).find(
    (target) =>
      normalizeForMatch(target.channel) === normalizeForMatch(variant.channel) &&
      normalizeForMatch(target.market) === normalizeForMatch(variant.market),
  );
}

function getTargetVariants(
  campaignMetadata: CampaignMetadata | undefined,
): CampaignTargetVariant[] {
  if (!Array.isArray(campaignMetadata?.targetVariants)) {
    return [];
  }

  return campaignMetadata.targetVariants.filter(
    (target): target is CampaignTargetVariant =>
      isRecord(target) &&
      typeof target.channel === "string" &&
      typeof target.market === "string",
  );
}

function getHookMaxLength(hookLimit: string | undefined): number | undefined {
  if (!hookLimit) {
    return undefined;
  }

  const match = hookLimit.match(/\d+/);

  return match ? Number(match[0]) : undefined;
}

function getVariantComplianceText(variant: CreativeVariant): string {
  return [
    variant.primaryCopy,
    variant.conceptBrief,
    variant.renderDirection,
    variant.formatNotes,
    variant.marketNotes,
    variant.localizationNotes,
    variant.constraintsChecklist.join(" "),
  ].join(" ");
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && Boolean(item))
    : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeForMatch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function textIncludes(value: string, search: string): boolean {
  return value.toLowerCase().includes(search.toLowerCase());
}
