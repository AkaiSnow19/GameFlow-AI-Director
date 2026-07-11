import type { AssetRecord, CreativeVariant } from "@gameflow/core";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ProjectWorkspace } from "../../app/useProjectWorkspace";
import { VariantResults } from "./VariantResults";

describe("VariantResults stage flow", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: vi.fn(() => null),
    });
  });

  it("keeps Review focused on candidate triage", () => {
    const variants = [createVariant("Instant Hook"), createVariant("Challenge Hook")];
    const pack = createPack(variants, {
      shortlistedVariantKeys: [getVariantKey(variants[0])],
    });

    renderResults("review", pack);

    expect(screen.getByText("Choose the candidates worth testing")).toBeInTheDocument();
    expect(screen.getByText("1 candidate in the compare set")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /continue to approve/i }),
    ).toBeEnabled();
    expect(screen.queryByText(/review comparison/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/approve a\/b plan/i)).not.toBeInTheDocument();
  });

  it("requires a current Mira recommendation before plan approval", () => {
    const variants = [createVariant("Instant Hook"), createVariant("Challenge Hook")];
    const keys = variants.map(getVariantKey);
    const pack = createPack(variants, {
      shortlistedVariantKeys: keys,
      miraCampaignReview: {
        scope: "compare-set",
        source: "rules",
        summary: "Compare the direct hook against the challenge angle.",
        selectedVariantKeys: keys,
        reviewedVariantKeys: keys,
        reviewedVariantCount: variants.length,
        decisions: [],
      },
    });

    renderResults("approval", pack);

    expect(screen.getByText("Approve Mira's A/B test plan")).toBeInTheDocument();
    expect(screen.getByText("Mira's recommendation is ready")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /approve recommended plan/i }),
    ).toBeEnabled();
    expect(screen.queryByLabelText(/filter variants/i)).not.toBeInTheDocument();
  });

  it("carries an unchanged Mira review draft into Approve without another AI run", () => {
    const variants = [
      createVariant("Instant Hook"),
      createVariant("Challenge Hook"),
      createVariant("Progression Hook"),
    ];
    const selectedKeys = variants.slice(0, 2).map(getVariantKey);
    const pack = createPack(variants, {
      shortlistedVariantKeys: selectedKeys,
      miraCampaignReview: {
        scope: "all-variants",
        source: "rules",
        summary: "The focused draft is ready for approval.",
        selectedVariantKeys: selectedKeys,
        reviewedVariantKeys: variants.map(getVariantKey),
        reviewedVariantCount: variants.length,
        decisions: [],
      },
    });

    renderResults("approval", pack);

    expect(screen.getByText("Mira's recommendation is ready")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /approve recommended plan/i }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: /prepare mira recommendation/i }),
    ).not.toBeInTheDocument();
  });

  it("exports only the candidates captured by the approved plan", () => {
    const approved = createVariant("Approved Hook");
    const draftOnly = createVariant("Draft Hook");
    const approvedKey = getVariantKey(approved);
    const pack = createPack([approved, draftOnly], {
      shortlistedVariantKeys: [approvedKey],
      approvedTestPlan: {
        approvedAt: "2026-07-10T10:00:00.000Z",
        candidateKeys: [approvedKey],
        source: "artist-approved",
      },
    });

    renderResults("export", pack);

    expect(screen.getByText("Export the approved creative test pack")).toBeInTheDocument();
    expect(screen.getByText("1 approved creative")).toBeInTheDocument();
    expect(screen.getByText("Approved Hook")).toBeInTheDocument();
    expect(screen.queryByText("Draft Hook")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /download campaign pdf/i }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: /pdf handoff/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /download png/i })).toBeEnabled();
    expect(screen.queryByLabelText(/filter variants/i)).not.toBeInTheDocument();
  });

  it("blocks direct Export when no plan has been approved", () => {
    const pack = createPack([createVariant("Draft Hook")], {});

    renderResults("export", pack);

    expect(screen.getByText("Approve the test plan before export")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /return to approve/i })).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: /download campaign pdf/i }),
    ).not.toBeInTheDocument();
  });
});

function renderResults(
  stage: "review" | "approval" | "layout" | "export",
  pack: AssetRecord,
) {
  const workspace = {
    project: null,
    selectedAsset: undefined,
    selectedVariantPack: pack,
    latestVariantPack: pack,
    variantPacks: [pack],
    directorConfig: { provider: "mock" },
    getPreviewDataUrl: vi.fn(() => undefined),
    updateVariantShortlist: vi.fn(),
    autoShortlistVariantPack: vi.fn(),
    setMiraReviewActivity: vi.fn(),
    approveMiraTestPlan: vi.fn(),
    analyzeLayoutComposition: vi.fn(),
  } as unknown as ProjectWorkspace;

  return render(
    <VariantResults
      stage={stage}
      workspace={workspace}
      onOpenApproval={vi.fn()}
      onOpenExport={vi.fn()}
      onOpenGenerated={vi.fn()}
      onOpenLayout={vi.fn()}
      onOpenReview={vi.fn()}
    />,
  );
}

function createPack(
  variants: CreativeVariant[],
  metadata: Record<string, unknown>,
): AssetRecord {
  return {
    id: "variant-pack",
    kind: "metadata",
    name: "Creative variant pack",
    metadata: {
      type: "creative-variant-pack",
      variants,
      ...metadata,
    },
    tags: ["creative-variant-pack"],
    version: 1,
    parentAssetIds: [],
    createdAt: "2026-07-10T00:00:00.000Z",
    updatedAt: "2026-07-10T00:00:00.000Z",
    status: "generated",
  };
}

function createVariant(name: string): CreativeVariant {
  return {
    name,
    channel: "TikTok",
    market: "Vietnam",
    angle: name.toLowerCase(),
    hook: `${name}. Play now.`,
    primaryCopy: "Arcade action returns with modern firepower.",
    cta: "Play now",
    onScreenText: [name],
    conceptBrief: "Keep the action hero readable against the battlefield.",
    shotList: ["Open on the hero", "Reveal the CTA"],
    renderDirection: "Use a clean action frame.",
    comfyPromptDirection: "Create a polished arcade action key visual.",
    formatNotes: "Use a mobile-first frame.",
    marketNotes: "Localize for Vietnam.",
    localizationNotes: "Keep the CTA concise.",
    abHypothesis: "The hook should improve first-look relevance.",
    constraintsChecklist: ["Protect the hero identity"],
  };
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}
