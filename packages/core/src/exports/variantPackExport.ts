import type { AssetRecord } from "../assets/assetTypes";
import {
  createCreativeVariantComplianceReport,
  type CreativeVariantComplianceReport,
} from "../modules/creativeVariantCompliance";
import {
  creativeVariantSchema,
  type CreativeVariant,
} from "../modules/creativeVariantGeneratorModule";
import {
  createCreativeVariantAutoShortlist,
  createCreativeVariantTestPlan,
  scoreCreativeVariant,
  type CreativeVariantAutoShortlist,
  type CreativeVariantScore,
  type CreativeVariantTestCell,
} from "../modules/creativeVariantScoring";
import type { ProvenanceRecord } from "../provenance/provenanceTypes";

export type VariantPackExportPayload = {
  schemaVersion: "gameflow.variant-pack.v1";
  exportedAt: string;
  asset: {
    id: string;
    name: string;
    version: number;
    createdAt: string;
    updatedAt: string;
    tags: string[];
  };
  campaign: {
    winningTheme: unknown;
    gameGenre: unknown;
    channel: unknown;
    channels: unknown;
    market: unknown;
    markets: unknown;
    locale: unknown;
    seasonalMoment: unknown;
    playerMotivation: unknown;
    tone: unknown;
  };
  variants: unknown;
  handoff: VariantPackExportHandoff;
  compliance: VariantPackExportCompliance;
  review: {
    exportedVariantCount: number;
    shortlistedVariantKeys: string[];
    autoShortlist: CreativeVariantAutoShortlist;
  };
  previewHandoff?: VariantPackExportPreviewHandoff;
  testPlan?: unknown;
  provenance: ProvenanceRecord | undefined;
  markdown: string;
};

export type VariantPackExportPreviewHandoff = Record<string, unknown>;

export type VariantPackExportHandoff = {
  summary: {
    variantCount: number;
    ready: number;
    needsReview: number;
    blocked: number;
    shortlistedCount: number;
    recommendedVariantName: string | undefined;
    recommendedRole: CreativeVariantTestCell["role"] | undefined;
  };
  targetMatrix: VariantPackExportTarget[];
  reviewMatrix: VariantPackExportReviewRow[];
  packageFiles: Array<{
    name: string;
    purpose: string;
  }>;
};

export type VariantPackExportTarget = {
  market: string;
  channel: string;
  ratio?: string;
  cta?: string;
  hookLimit?: string;
  tone?: string;
};

export type VariantPackExportReviewRow = {
  cellId: string;
  rank: number;
  variantKey: string;
  variantName: string;
  channel: string;
  market: string;
  role: CreativeVariantTestCell["role"];
  kpiFocus: string;
  compliance: {
    label: CreativeVariantComplianceReport["label"];
    passed: number;
    total: number;
  };
  score: Pick<CreativeVariantScore, "total" | "maxScore" | "label">;
  shortlisted: boolean;
};

export type VariantPackExportCompliance = {
  summary: {
    ready: number;
    needsReview: number;
    blocked: number;
    total: number;
  };
  reports: VariantPackExportComplianceReport[];
};

export type VariantPackExportComplianceReport = {
  variantKey: string;
  variantName: string;
  channel: string;
  market: string;
  report: CreativeVariantComplianceReport;
};

export type VariantPackExportOptions = {
  variants?: unknown;
  markdown?: string;
  previewHandoff?: VariantPackExportPreviewHandoff;
  shortlistedVariantKeys?: string[];
  testPlan?: unknown;
};

export function createVariantPackExportPayload(
  asset: AssetRecord,
  provenance: ProvenanceRecord | undefined,
  now = new Date(),
  options: VariantPackExportOptions = {},
): VariantPackExportPayload {
  const variants = options.variants ?? asset.metadata.variants ?? [];
  const compliance = createVariantPackExportCompliance(variants, asset.metadata);
  const shortlistedVariantKeys =
    options.shortlistedVariantKeys ?? getStringArray(asset.metadata.shortlistedVariantKeys);
  const handoff = createVariantPackExportHandoff(
    variants,
    asset.metadata,
    compliance,
    shortlistedVariantKeys,
  );
  const autoShortlist = createCreativeVariantAutoShortlist(
    getCreativeVariants(variants),
    asset.metadata,
  );

  return {
    schemaVersion: "gameflow.variant-pack.v1",
    exportedAt: now.toISOString(),
    asset: {
      id: asset.id,
      name: asset.name,
      version: asset.version,
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
      tags: asset.tags,
    },
    campaign: {
      winningTheme: asset.metadata.winningTheme,
      gameGenre: asset.metadata.gameGenre,
      channel: asset.metadata.channel,
      channels: asset.metadata.channels,
      market: asset.metadata.market,
      markets: asset.metadata.markets,
      locale: asset.metadata.locale,
      seasonalMoment: asset.metadata.seasonalMoment,
      playerMotivation: asset.metadata.playerMotivation,
      tone: asset.metadata.tone,
    },
    variants,
    handoff,
    compliance,
    review: {
      exportedVariantCount: Array.isArray(variants) ? variants.length : 0,
      shortlistedVariantKeys,
      autoShortlist,
    },
    previewHandoff: options.previewHandoff,
    testPlan: options.testPlan,
    provenance,
    markdown: options.markdown ?? asset.content ?? "",
  };
}

function createVariantPackExportHandoff(
  variants: unknown,
  campaignMetadata: AssetRecord["metadata"],
  compliance: VariantPackExportCompliance,
  shortlistedVariantKeys: string[],
): VariantPackExportHandoff {
  const creativeVariants = getCreativeVariants(variants);
  const shortlisted = new Set(shortlistedVariantKeys);
  const testPlan = createCreativeVariantTestPlan(creativeVariants);
  const leadCell = testPlan.cells[0];

  return {
    summary: {
      variantCount: creativeVariants.length,
      ready: compliance.summary.ready,
      needsReview: compliance.summary.needsReview,
      blocked: compliance.summary.blocked,
      shortlistedCount: shortlistedVariantKeys.length,
      recommendedVariantName: leadCell?.variant.name,
      recommendedRole: leadCell?.role,
    },
    targetMatrix: getTargetMatrix(campaignMetadata),
    reviewMatrix: testPlan.cells.map((cell) =>
      createReviewMatrixRow(cell, campaignMetadata, shortlisted),
    ),
    packageFiles: [
      {
        name: "PDF creative handoffs",
        purpose:
          "Presentation-ready approved variant briefs with layout previews and production guidance.",
      },
      {
        name: "Markdown handoff",
        purpose: "Human-readable A/B test brief and production notes.",
      },
      {
        name: "JSON metadata",
        purpose:
          "Machine-readable variants, compliance reports, scores, and provenance.",
      },
      {
        name: "Layout preview PNG",
        purpose: "Export-ready selected creative preview for the chosen format.",
      },
    ],
  };
}

export function createExportFileName(
  asset: AssetRecord,
  extension: "json" | "md",
): string {
  return `${slugify(asset.name)}-v${asset.version}.${extension}`;
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "gameflow-export";
}

function getCreativeVariants(variants: unknown): CreativeVariant[] {
  return Array.isArray(variants)
    ? variants.flatMap((variant) => {
        const parsed = creativeVariantSchema.safeParse(variant);

        return parsed.success ? [parsed.data] : [];
      })
    : [];
}

function createReviewMatrixRow(
  cell: CreativeVariantTestCell,
  campaignMetadata: AssetRecord["metadata"],
  shortlisted: Set<string>,
): VariantPackExportReviewRow {
  const variantKey = getVariantKey(cell.variant);
  const compliance = createCreativeVariantComplianceReport(
    cell.variant,
    campaignMetadata,
  );
  const score = scoreCreativeVariant(cell.variant);

  return {
    cellId: cell.id,
    rank: cell.rank,
    variantKey,
    variantName: cell.variant.name,
    channel: cell.variant.channel,
    market: cell.variant.market,
    role: cell.role,
    kpiFocus: cell.kpiFocus,
    compliance: {
      label: compliance.label,
      passed: compliance.passed,
      total: compliance.total,
    },
    score: {
      total: score.total,
      maxScore: score.maxScore,
      label: score.label,
    },
    shortlisted: shortlisted.has(variantKey),
  };
}

function getTargetMatrix(
  campaignMetadata: AssetRecord["metadata"],
): VariantPackExportTarget[] {
  if (!Array.isArray(campaignMetadata.targetVariants)) {
    return [];
  }

  return campaignMetadata.targetVariants.flatMap((target) => {
    if (
      !isRecord(target) ||
      typeof target.market !== "string" ||
      typeof target.channel !== "string"
    ) {
      return [];
    }

    return [
      {
        market: target.market,
        channel: target.channel,
        ratio: getOptionalString(target.ratio),
        cta: getOptionalString(target.cta),
        hookLimit: getOptionalString(target.hookLimit),
        tone: getOptionalString(target.tone),
      },
    ];
  });
}

function createVariantPackExportCompliance(
  variants: unknown,
  campaignMetadata: AssetRecord["metadata"],
): VariantPackExportCompliance {
  const reports = Array.isArray(variants)
    ? variants
        .map((variant) => createComplianceReportForVariant(variant, campaignMetadata))
        .filter(
          (report): report is VariantPackExportComplianceReport =>
            report !== undefined,
        )
    : [];

  return {
    reports,
    summary: {
      ready: reports.filter((item) => item.report.label === "Ready").length,
      needsReview: reports.filter((item) => item.report.label === "Needs review")
        .length,
      blocked: reports.filter((item) => item.report.label === "Blocked").length,
      total: reports.length,
    },
  };
}

function createComplianceReportForVariant(
  variant: unknown,
  campaignMetadata: AssetRecord["metadata"],
): VariantPackExportComplianceReport | undefined {
  const parsed = creativeVariantSchema.safeParse(variant);

  if (!parsed.success) {
    return undefined;
  }

  const creativeVariant = parsed.data;

  return {
    variantKey: getVariantKey(creativeVariant),
    variantName: creativeVariant.name,
    channel: creativeVariant.channel,
    market: creativeVariant.market,
    report: createCreativeVariantComplianceReport(creativeVariant, campaignMetadata),
  };
}

function getVariantKey(variant: CreativeVariant): string {
  return [variant.channel, variant.market, variant.name].join("-");
}

function getOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((candidate): candidate is string => typeof candidate === "string")
    : [];
}
