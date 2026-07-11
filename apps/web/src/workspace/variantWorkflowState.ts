import type { AssetRecord, CreativeVariant } from "@gameflow/core";

export type ApprovedCandidateSelection = {
  approvalFound: boolean;
  approvedAt?: string;
  source?: string;
  candidateKeys: string[];
  variants: CreativeVariant[];
  missingCandidateKeys: string[];
  invalidCandidateKeyCount: number;
  isStale: boolean;
  isValid: boolean;
};

/**
 * Resolves an approval snapshot against the variants that exist now.
 * Candidate order follows the stored approval rather than the pack order.
 */
export function deriveApprovedCandidateSelection(
  asset: AssetRecord | undefined,
  variants: readonly CreativeVariant[],
): ApprovedCandidateSelection {
  const approvedPlan = asset?.metadata.approvedTestPlan;

  if (!isRecord(approvedPlan)) {
    return createEmptyApprovedCandidateSelection(false);
  }

  if (!Array.isArray(approvedPlan.candidateKeys)) {
    return createEmptyApprovedCandidateSelection(true, {
      approvedAt: getOptionalString(approvedPlan.approvedAt),
      source: getOptionalString(approvedPlan.source),
      isStale: true,
    });
  }

  const rawCandidateKeys = approvedPlan.candidateKeys;
  const storedCandidateKeys = uniqueStrings(rawCandidateKeys);
  const invalidCandidateKeyCount = rawCandidateKeys.filter(
    (candidate) => typeof candidate !== "string" || !candidate.trim(),
  ).length;
  const variantsByKey = new Map<string, CreativeVariant>();

  for (const variant of variants) {
    const key = getCreativeVariantKey(variant);

    if (!variantsByKey.has(key)) {
      variantsByKey.set(key, variant);
    }
  }

  const resolvedVariants: CreativeVariant[] = [];
  const candidateKeys: string[] = [];
  const missingCandidateKeys: string[] = [];

  for (const candidateKey of storedCandidateKeys) {
    const variant = variantsByKey.get(candidateKey);

    if (variant) {
      candidateKeys.push(candidateKey);
      resolvedVariants.push(variant);
    } else {
      missingCandidateKeys.push(candidateKey);
    }
  }

  const isStale =
    storedCandidateKeys.length === 0 ||
    invalidCandidateKeyCount > 0 ||
    missingCandidateKeys.length > 0;

  return {
    approvalFound: true,
    approvedAt: getOptionalString(approvedPlan.approvedAt),
    source: getOptionalString(approvedPlan.source),
    candidateKeys,
    variants: resolvedVariants,
    missingCandidateKeys,
    invalidCandidateKeyCount,
    isStale,
    isValid: !isStale && candidateKeys.length > 0,
  };
}

export function getValidApprovedCandidateKeys(
  asset: AssetRecord | undefined,
  variants: readonly CreativeVariant[],
): string[] {
  const selection = deriveApprovedCandidateSelection(asset, variants);

  return selection.isValid ? selection.candidateKeys : [];
}

export function getValidApprovedCandidateVariants(
  asset: AssetRecord | undefined,
  variants: readonly CreativeVariant[],
): CreativeVariant[] {
  const selection = deriveApprovedCandidateSelection(asset, variants);

  return selection.isValid ? selection.variants : [];
}

export function areVariantKeySetsEqual(
  left: readonly string[],
  right: readonly string[],
): boolean {
  const leftKeys = new Set(left);
  const rightKeys = new Set(right);

  if (leftKeys.size !== rightKeys.size) {
    return false;
  }

  return [...leftKeys].every((key) => rightKeys.has(key));
}

export function doesMiraReviewMatchCompareSet(
  asset: AssetRecord | undefined,
  currentCompareSetKeys?: readonly string[],
): boolean {
  const review = asset?.metadata.miraCampaignReview;

  if (!isRecord(review) || !Array.isArray(review.selectedVariantKeys)) {
    return false;
  }

  const reviewedVariantKeys = Array.isArray(review.reviewedVariantKeys)
    ? uniqueStrings(review.reviewedVariantKeys)
    : uniqueStrings(review.selectedVariantKeys);
  const selectedVariantKeys = uniqueStrings(review.selectedVariantKeys);
  const compareSetKeys = currentCompareSetKeys
    ? [...currentCompareSetKeys]
    : uniqueStrings(asset?.metadata.shortlistedVariantKeys);

  return (
    (selectedVariantKeys.length > 0 &&
      areVariantKeySetsEqual(selectedVariantKeys, compareSetKeys)) ||
    (reviewedVariantKeys.length > 0 &&
      areVariantKeySetsEqual(reviewedVariantKeys, compareSetKeys))
  );
}

export function getCreativeVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}

function createEmptyApprovedCandidateSelection(
  approvalFound: boolean,
  overrides: Partial<ApprovedCandidateSelection> = {},
): ApprovedCandidateSelection {
  return {
    approvalFound,
    candidateKeys: [],
    variants: [],
    missingCandidateKeys: [],
    invalidCandidateKeyCount: 0,
    isStale: false,
    isValid: false,
    ...overrides,
  };
}

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return [
    ...new Set(
      value.filter(
        (candidate): candidate is string =>
          typeof candidate === "string" && candidate.trim().length > 0,
      ),
    ),
  ];
}

function getOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
