import {
  createCreativeVariantComplianceReport,
  createCreativeVariantAutoShortlist,
  createCreativeVariantTestPlan,
  createVariantPackExportPayload,
  isImageAsset,
  scoreCreativeVariant,
  type AssetRecord,
  type CreativeVariantComplianceReport,
  type CreativeVariantAutoShortlist,
  type CreativeVariantAutoShortlistRecommendation,
  type CreativeVariantTestPlan,
  type CreativeVariantScore,
  type CreativeVariant,
  type DirectorCompositionAnalysis,
  type VariantPackExportPreviewHandoff,
} from "@gameflow/core";
import {
  ArrowLeft,
  Clipboard,
  Download,
  FileJson,
  FileText,
  ImageDown,
  Star,
  Wand2,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { ProjectWorkspace } from "../../app/useProjectWorkspace";
import { ChannelBadge } from "./ChannelBadge";
import {
  createCampaignHandoffPdfFileName,
  createCreativeHandoffPdfBlob,
  createCreativeHandoffPdfFileName,
  createCreativeHandoffPngFileName,
  type CreativeHandoffReport,
} from "../creativeHandoffPdf";
import type {
  LayoutMiraCompositionAction,
  LayoutMiraCompositionResult,
  OnLayoutMiraCompositionActionChange,
} from "../layoutMiraComposition";
import {
  deriveApprovedCandidateSelection,
  doesMiraReviewMatchCompareSet,
} from "../variantWorkflowState";
import {
  creativePreviewTemplates,
  getCreativePreviewTemplate,
  type CreativePreviewTemplateId,
} from "../creativePreview/creativePreviewTemplates";
import {
  analyzeImageDataUrlLayout,
  createCompactVisionImageDataUrl,
  validateImageCropForTarget,
  type ImageLayoutAnalysis,
  type ImageTextPlacement,
  type ImageTextTone,
} from "../creativePreview/imageLayoutAnalysis";
import {
  adaptMiraVisionAnalysisForLayout,
  createCompositionProposal,
  createLocalFallbackCompositionAnalysis,
  createMiraVisionCompositionProposal,
  mapSourceBoxIntoCrop,
  type CompositionProposal,
} from "../creativePreview/compositionProposal";
import {
  createPreviewLayoutBoxes,
  exportCreativePreviewPng,
  getPreviewLayoutRenderSize,
  type PreviewPngBoxPreset,
  type PreviewPngCompositionElement,
  type PreviewPngCompositionOverrides,
  type PreviewPngCopyBackingStyle,
  type PreviewPngElementHorizontal,
  type PreviewPngElementSize,
  type PreviewPngElementVertical,
  type PreviewPngLayoutBox,
  type PreviewPngLayoutBoxes,
  type PreviewPngNormalizedBox,
  type PreviewPngTextBox,
  toPreviewNormalizedBox,
} from "../creativePreview/previewPngExport";

type VariantResultsProps = {
  initialSelectedVariantKey?: string;
  onLayoutMiraCompositionActionChange?: OnLayoutMiraCompositionActionChange;
  stage: "review" | "approval" | "layout" | "export";
  workspace: ProjectWorkspace;
  onOpenGenerated: () => void;
  onOpenReview: () => void;
  onOpenApproval: () => void;
  onOpenLayout: (variantKey?: string) => void;
  onOpenExport: () => void;
};

type VariantResultsMode = "review" | "compare" | "preview" | "export";
type MiraReviewScope = "shortlist" | "all";

type PreviewLayoutPreset = {
  id: "9:16" | "4:5" | "1:1" | "16:9";
  name: string;
  placement: string;
  aspectRatio: string;
  className: string;
};

type PreviewBackgroundAsset = {
  id: string;
  name: string;
  dataUrl: string;
};

type PreviewBackgroundFit = "cover" | "contain";
type PreviewBackgroundFocus =
  | "auto"
  | "center"
  | "top"
  | "bottom"
  | "left"
  | "right";
type PreviewTextPlacementControl = "auto" | ImageTextPlacement;
type PreviewTextStyle = "action" | "fantasy" | "clean";
type PreviewCopyBackingStyle = PreviewPngCopyBackingStyle;
type PreviewRenderState = Partial<Record<PreviewLayoutPreset["id"], string>>;
type PreviewLayoutState<T> = Partial<Record<PreviewLayoutPreset["id"], T>>;
type MiraVisionApplicationState = PreviewLayoutState<boolean>;
type PreviewCompositionGuide = "hide" | "show";
type MiraReviewStepStatus = "pending" | "running" | "complete";
type MiraReviewRunState = {
  status: "running" | "complete";
  summary: string;
  steps: Array<{
    id: string;
    label: string;
    detail: string;
    status: MiraReviewStepStatus;
  }>;
};
type MiraCampaignReviewDecision = {
  variantKey: string;
  recommendation: string;
  reason: string;
  risk?: string;
  metric?: string;
  nextAction: string;
  productionNote?: string;
};
type MiraCampaignReviewMetadata = {
  scope: "all-variants" | "compare-set";
  source: "ai" | "rules";
  summary: string;
  selectedVariantKeys: string[];
  reviewedVariantKeys?: string[];
  reviewedVariantCount: number;
  decisions: MiraCampaignReviewDecision[];
  fallbackReason?: string;
  model?: string;
  createdAt?: string;
};
type PreviewHandoffSettings = VariantPackExportPreviewHandoff & {
  renderer: "gameflow.canvas-preview.v1";
  selectedVariant: {
    key: string;
    name: string;
    channel: string;
    market: string;
    angle: string;
  };
  selectedLayout: {
    id: PreviewLayoutPreset["id"];
    name: string;
    placement: string;
    aspectRatio: string;
  };
  template: {
    id: CreativePreviewTemplateId;
    name: string;
    description: string;
  };
  background: {
    assetId: string | undefined;
    assetName: string | undefined;
    crop?: PreviewPngNormalizedBox;
    fit: PreviewBackgroundFit;
    focus: PreviewBackgroundFocus;
  };
  brand: {
    logoAssetId: string | undefined;
    logoAssetName: string | undefined;
  };
  typography: {
    textStyle: PreviewTextStyle;
    textPlacement: PreviewTextPlacementControl;
  };
  composition: {
    boxPreset: PreviewPngBoxPreset;
    copyBackingStyle: PreviewCopyBackingStyle;
    overrides: Array<{
      element: PreviewPngCompositionElement;
      box?: PreviewPngNormalizedBox;
      horizontal?: PreviewPngElementHorizontal;
      size?: PreviewPngElementSize;
      vertical?: PreviewPngElementVertical;
      visible?: boolean;
    }>;
  };
};
type ExportFileSet = {
  campaignPdfFileName: string;
  markdownFileName: string;
  jsonFileName: string;
  previewPngFileName?: string;
};

const COMPOSITION_ELEMENTS: Array<{
  id: PreviewPngCompositionElement;
  label: string;
}> = [
  { id: "logo", label: "Logo" },
  { id: "meta", label: "Meta" },
];

const PREVIEW_LAYOUTS: PreviewLayoutPreset[] = [
  {
    id: "9:16",
    name: "Vertical",
    placement: "TikTok / Reels / Shorts",
    aspectRatio: "9 / 16",
    className: "vertical",
  },
  {
    id: "4:5",
    name: "Portrait feed",
    placement: "Facebook / Instagram",
    aspectRatio: "4 / 5",
    className: "portrait-feed",
  },
  {
    id: "1:1",
    name: "Square",
    placement: "Social feed",
    aspectRatio: "1 / 1",
    className: "square",
  },
  {
    id: "16:9",
    name: "Landscape",
    placement: "YouTube / Web",
    aspectRatio: "16 / 9",
    className: "landscape",
  },
];

export function VariantResults({
  initialSelectedVariantKey,
  onLayoutMiraCompositionActionChange,
  stage,
  workspace,
  onOpenGenerated,
  onOpenReview,
  onOpenApproval,
  onOpenLayout,
  onOpenExport,
}: VariantResultsProps) {
  const [selectedChannel, setSelectedChannel] = useState("All");
  const [selectedMarket, setSelectedMarket] = useState("All");
  const [reviewFilter, setReviewFilter] = useState<"All" | "Shortlisted">("All");
  const [selectedVariantKey, setSelectedVariantKey] = useState<string | null>(
    initialSelectedVariantKey ?? null,
  );
  const [selectedBackgroundAssetId, setSelectedBackgroundAssetId] =
    useState<string>("");
  const [selectedBrandLogoAssetId, setSelectedBrandLogoAssetId] =
    useState<string>("");
  const [backgroundFit, setBackgroundFit] = useState<PreviewBackgroundFit>("cover");
  const [backgroundFocus, setBackgroundFocus] =
    useState<PreviewBackgroundFocus>("auto");
  const [textPlacementsByLayout, setTextPlacementsByLayout] =
    useState<PreviewLayoutState<PreviewTextPlacementControl>>({});
  const [textStyle, setTextStyle] = useState<PreviewTextStyle>("clean");
  const [copyBackingStyle, setCopyBackingStyle] =
    useState<PreviewCopyBackingStyle>("none");
  const [boxPreset, setBoxPreset] = useState<PreviewPngBoxPreset>("balanced");
  const [compositionGuide, setCompositionGuide] =
    useState<PreviewCompositionGuide>("hide");
  const [previewTemplateId, setPreviewTemplateId] =
    useState<CreativePreviewTemplateId>("launch-poster");
  const [selectedPreviewLayoutId, setSelectedPreviewLayoutId] =
    useState<PreviewLayoutPreset["id"]>("9:16");
  const [selectedCompositionElement, setSelectedCompositionElement] =
    useState<PreviewPngCompositionElement>("logo");
  const [compositionOverridesByLayout, setCompositionOverridesByLayout] =
    useState<PreviewLayoutState<PreviewPngCompositionOverrides>>({});
  const [backgroundCropsByLayout, setBackgroundCropsByLayout] =
    useState<PreviewLayoutState<PreviewPngNormalizedBox>>({});
  const [isExportingTestPack, setIsExportingTestPack] = useState(false);
  const [exportingVariantKey, setExportingVariantKey] = useState<string | null>(
    null,
  );
  const [exportPackError, setExportPackError] = useState("");
  const [miraReviewRun, setMiraReviewRun] = useState<MiraReviewRunState | null>(
    null,
  );
  const displayMode =
    stage === "approval"
      ? "compare"
      : stage === "layout"
        ? "preview"
        : stage === "export"
          ? "export"
          : "review";
  const variantPack = workspace.selectedVariantPack;
  const variants = getVariantPackVariants(variantPack);
  const shortlistedVariantKeys = getShortlistedVariantKeys(variantPack);
  const campaignReview = getMiraCampaignReview(variantPack);
  const approvedSelection = deriveApprovedCandidateSelection(
    variantPack,
    variants,
  );
  const channels = useMemo(() => getVariantChannels(variants), [variants]);
  const markets = useMemo(() => getVariantMarkets(variants), [variants]);
  const filteredVariants =
    variants.filter(
      (variant) =>
        (selectedChannel === "All" || variant.channel === selectedChannel) &&
        (selectedMarket === "All" || variant.market === selectedMarket) &&
        (reviewFilter === "All" ||
          shortlistedVariantKeys.includes(getVariantKey(variant))),
    );
  const shortlistedVariants = variants.filter((variant) =>
    shortlistedVariantKeys.includes(getVariantKey(variant)),
  );
  const approvedVariantKeys = approvedSelection.isValid
    ? approvedSelection.candidateKeys
    : [];
  const approvedVariants = approvedSelection.isValid
    ? approvedSelection.variants
    : [];
  const backgroundAssets = useMemo(
    () => getPreviewBackgroundAssets(workspace),
    [workspace],
  );
  const selectableVariants =
    stage === "layout" || stage === "export"
      ? approvedVariants
      : filteredVariants;
  const selectedVariant =
    selectableVariants.find(
      (variant) => getVariantKey(variant) === selectedVariantKey,
    ) ?? selectableVariants[0];
  const exportVariants = approvedVariants;
  const exportScopeLabel = "Approved A/B plan";
  const selectedExportVariant =
    selectedVariant &&
    exportVariants.some(
      (variant) => getVariantKey(variant) === getVariantKey(selectedVariant),
    )
      ? selectedVariant
      : exportVariants[0];
  const selectedVariantKeyValue = selectedVariant
    ? getVariantKey(selectedVariant)
    : undefined;
  const selectedVariantScore = selectedVariant
    ? scoreCreativeVariant(selectedVariant)
    : undefined;
  const selectedVariantCompliance =
    selectedVariant && variantPack
      ? createCreativeVariantComplianceReport(selectedVariant, variantPack.metadata)
      : undefined;
  const autoShortlist = useMemo(
    () =>
      variantPack
        ? createCreativeVariantAutoShortlist(variants, variantPack.metadata)
        : undefined,
    [variantPack, variants],
  );
  const shortlistReview = useMemo(
    () =>
      variantPack && shortlistedVariants.length
        ? createCreativeVariantAutoShortlist(
            shortlistedVariants,
            variantPack.metadata,
          )
        : undefined,
    [shortlistedVariants, variantPack],
  );
  const isSelectedVariantShortlisted = selectedVariantKeyValue
    ? shortlistedVariantKeys.includes(selectedVariantKeyValue)
    : false;
  const hasMiraPlanRecommendation = Boolean(
    campaignReview &&
      doesMiraReviewMatchCompareSet(variantPack, shortlistedVariantKeys),
  );
  const selectedRecommendation =
    autoShortlist && selectedVariantKeyValue
      ? autoShortlist.recommendations.find(
          (recommendation) => recommendation.variantKey === selectedVariantKeyValue,
        )
      : undefined;
  const selectedPreviewLayout = getPreviewLayoutById(selectedPreviewLayoutId);
  const textPlacement = textPlacementsByLayout[selectedPreviewLayoutId] ?? "auto";
  const compositionOverrides =
    compositionOverridesByLayout[selectedPreviewLayoutId] ?? {};

  function setTextPlacement(placement: PreviewTextPlacementControl) {
    setTextPlacementForLayout(selectedPreviewLayoutId, placement);
  }

  function setTextPlacementForLayout(
    layoutId: PreviewLayoutPreset["id"],
    placement: PreviewTextPlacementControl,
  ) {
    setTextPlacementsByLayout((current) => ({
      ...current,
      [layoutId]: placement,
    }));
  }

  function setCompositionOverrides(overrides: PreviewPngCompositionOverrides) {
    setCompositionOverridesForLayout(selectedPreviewLayoutId, overrides);
  }

  function setCompositionOverridesForLayout(
    layoutId: PreviewLayoutPreset["id"],
    overrides: PreviewPngCompositionOverrides,
  ) {
    setCompositionOverridesByLayout((current) => ({
      ...current,
      [layoutId]: overrides,
    }));
  }

  function setBackgroundCrop(
    layoutId: PreviewLayoutPreset["id"],
    crop: PreviewPngNormalizedBox,
  ) {
    setBackgroundCropsByLayout((current) => ({
      ...current,
      [layoutId]: crop,
    }));
  }

  function resetBackgroundCrop(layoutId: PreviewLayoutPreset["id"]) {
    setBackgroundCropsByLayout((current) => {
      const next = { ...current };
      delete next[layoutId];
      return next;
    });
  }
  const selectedPreviewTemplate = getCreativePreviewTemplate(previewTemplateId);
  const selectedPreviewBackground =
    backgroundAssets.find((asset) => asset.id === selectedBackgroundAssetId) ??
    backgroundAssets[0];
  const selectedBrandLogo =
    backgroundAssets.find((asset) => asset.id === selectedBrandLogoAssetId);
  const previewHandoff = selectedExportVariant
    ? createPreviewHandoffSettings({
        backgroundAsset: selectedPreviewBackground,
        backgroundCrop: backgroundCropsByLayout[selectedPreviewLayoutId],
        backgroundFit,
        backgroundFocus,
        boxPreset,
        compositionOverrides,
        copyBackingStyle,
        logoAsset: selectedBrandLogo,
        layout: selectedPreviewLayout,
        template: selectedPreviewTemplate,
        textPlacement,
        textStyle,
        variant: selectedExportVariant,
      })
    : undefined;

  useEffect(() => {
    setBackgroundCropsByLayout({});
    setCompositionOverridesByLayout({});
    setTextPlacementsByLayout({});
  }, [selectedBackgroundAssetId]);

  async function createApprovedVariantHandoff(
    variant: CreativeVariant,
    sharedLayoutAnalysis?: ImageLayoutAnalysis | null,
  ): Promise<CreativeHandoffReport> {
    if (!variantPack) {
      throw new Error("The approved variant pack is no longer available.");
    }

    const layout = getExportLayoutForVariant(variant, variantPack);
    const layoutAnalysis =
      sharedLayoutAnalysis !== undefined
        ? sharedLayoutAnalysis
        : selectedPreviewBackground
          ? await analyzePreviewBackgroundForExport(selectedPreviewBackground)
          : null;
    const previewDataUrl = await renderPreviewLayout({
      background: selectedPreviewBackground,
      backgroundCrop: backgroundCropsByLayout[layout.id],
      backgroundFit,
      backgroundFocus,
      boxPreset,
      brandLogo: selectedBrandLogo,
      compositionOverrides: compositionOverridesByLayout[layout.id] ?? {},
      copyBackingStyle,
      layout,
      layoutAnalysis,
      textPlacement: textPlacementsByLayout[layout.id] ?? "auto",
      textStyle,
      variant,
    });
    const testCell = createCreativeVariantTestPlan(exportVariants).cells.find(
      (cell) => getVariantKey(cell.variant) === getVariantKey(variant),
    );
    const reviewDecision = campaignReview?.decisions.find(
      (decision) => decision.variantKey === getVariantKey(variant),
    );

    return {
      approvalLabel: formatApprovedAt(approvedSelection.approvedAt),
      campaignName:
        getMetadataText(variantPack.metadata.campaignName) ?? variantPack.name,
      compliance: createCreativeVariantComplianceReport(
        variant,
        variantPack.metadata,
      ),
      exportedAt: new Date().toISOString(),
      layout,
      miraRationale: reviewDecision?.reason,
      packName: variantPack.name,
      previewDataUrl,
      projectName: workspace.project?.name ?? "GameFlow project",
      score: scoreCreativeVariant(variant),
      testCell,
      variant,
    };
  }

  async function handleExportCampaignPdf() {
    if (!variantPack || !exportVariants.length) {
      return;
    }

    setExportPackError("");
    setIsExportingTestPack(true);

    try {
      const layoutAnalysis = selectedPreviewBackground
        ? await analyzePreviewBackgroundForExport(selectedPreviewBackground)
        : null;
      const reports: CreativeHandoffReport[] = [];

      for (const variant of exportVariants) {
        reports.push(
          await createApprovedVariantHandoff(variant, layoutAnalysis),
        );
      }

      const pdf = await createCreativeHandoffPdfBlob(reports);
      downloadBlobFile(
        pdf,
        createCampaignHandoffPdfFileName(
          getMetadataText(variantPack.metadata.campaignName) ?? variantPack.name,
        ),
      );
    } catch (error) {
      setExportPackError(
        toHandoffExportMessage(error),
      );
    } finally {
      setIsExportingTestPack(false);
    }
  }

  async function handleExportVariantPdf(variant: CreativeVariant) {
    const variantKey = getVariantKey(variant);
    setExportPackError("");
    setExportingVariantKey(variantKey);

    try {
      const report = await createApprovedVariantHandoff(variant);
      const pdf = await createCreativeHandoffPdfBlob([report]);
      downloadBlobFile(pdf, createCreativeHandoffPdfFileName(report));
    } catch (error) {
      setExportPackError(toHandoffExportMessage(error));
    } finally {
      setExportingVariantKey(null);
    }
  }

  async function handleExportVariantPng(variant: CreativeVariant) {
    const variantKey = getVariantKey(variant);
    setExportPackError("");
    setExportingVariantKey(variantKey);

    try {
      const report = await createApprovedVariantHandoff(variant);
      downloadDataUrlFile(
        report.previewDataUrl,
        createCreativeHandoffPngFileName(report),
      );
    } catch (error) {
      setExportPackError(toHandoffExportMessage(error));
    } finally {
      setExportingVariantKey(null);
    }
  }

  function updateMiraReviewRun(nextRun: MiraReviewRunState) {
    setMiraReviewRun(nextRun);
    const currentStep =
      nextRun.steps.find((step) => step.status === "running")?.label ??
      (nextRun.status === "complete" ? "Recommendation ready" : "Preparing review");

    workspace.setMiraReviewActivity({
      completedSteps: nextRun.steps.filter((step) => step.status === "complete").length,
      currentStep,
      status: nextRun.status,
      summary: nextRun.summary,
      totalSteps: nextRun.steps.length,
    });
  }

  async function handleRunMiraCampaignReview(scope: MiraReviewScope) {
    if (!variantPack || miraReviewRun?.status === "running") {
      return;
    }

    const shouldReviewShortlist = scope === "shortlist" && shortlistedVariants.length > 0;
    const reviewVariants = shouldReviewShortlist ? shortlistedVariants : variants;
    const reviewShortlist = shouldReviewShortlist
      ? shortlistReview
      : autoShortlist;
    const usesAiJudge = workspace.directorConfig.provider === "local-openai-compatible";

    if (!reviewShortlist || reviewVariants.length === 0) {
      return;
    }

    let steps = createMiraReviewSteps({
      blockedCount: reviewShortlist.summary.blockedCount,
      selectedCount: reviewShortlist.summary.selectedCount,
      sourceLabel: shouldReviewShortlist ? "compare set" : "generated",
      targetCount: reviewShortlist.summary.targetCount,
      usesAiJudge,
      variantCount: reviewVariants.length,
    });
    const summary = shouldReviewShortlist
      ? `Reviewing ${reviewVariants.length} compare-set candidate${reviewVariants.length === 1 ? "" : "s"} to recommend an A/B plan.`
      : `Reviewing all ${reviewVariants.length} generated variants to propose a focused compare set.`;
    let reviewResult:
      | Awaited<ReturnType<ProjectWorkspace["autoShortlistVariantPack"]>>
      | undefined;

    updateMiraReviewRun({
      status: "running",
      summary,
      steps,
    });

    for (let index = 0; index < steps.length; index += 1) {
      steps = setMiraReviewStepStatus(steps, index, "running");
      updateMiraReviewRun({
        status: "running",
        summary,
        steps,
      });

      if (steps[index].id === "judge" || (steps[index].id === "apply" && !usesAiJudge)) {
        reviewResult = await workspace.autoShortlistVariantPack(
          variantPack.id,
          shouldReviewShortlist ? shortlistedVariantKeys : undefined,
          !shouldReviewShortlist,
          shouldReviewShortlist
            ? { maxSelected: shortlistedVariantKeys.length }
            : undefined,
        );
      }

      if (steps[index].id === "apply") {
        setSelectedChannel("All");
        setSelectedMarket("All");
        setReviewFilter("All");
        setSelectedVariantKey(null);
      }

      await waitForMiraReviewStep();

      steps = setMiraReviewStepStatus(steps, index, "complete");
      updateMiraReviewRun({
        status: index === steps.length - 1 ? "complete" : "running",
        summary:
          index === steps.length - 1
            ? formatMiraReviewCompleteSummary(
                reviewResult,
                reviewShortlist.summary.selectedCount,
                reviewVariants.length,
                shouldReviewShortlist ? "compare set" : "generated",
              )
            : summary,
        steps,
      });
    }
  }

  return (
    <section
      className={
        displayMode === "review"
          ? "variant-results review-workspace"
          : displayMode === "compare"
            ? "variant-results compare-workspace approval-workspace"
            : displayMode === "preview"
              ? "variant-results layout-workspace"
              : "variant-results export-workspace"
      }
      aria-label="Generated variants"
    >
      <div className="variant-results-header">
        <div>
          <p className="eyebrow">
            {stage === "review"
              ? "Creative review"
              : stage === "approval"
                ? "A/B test plan"
              : stage === "layout"
                ? "Layout preparation"
                : "Approved package"}
          </p>
          <h2>
            {stage === "review"
              ? "Choose the candidates worth testing"
              : stage === "approval"
                ? "Approve Mira's A/B test plan"
              : stage === "layout"
                ? selectedVariant
                  ? `Prepare ${selectedVariant.channel} ${selectedVariant.market} layout`
                  : "Prepare a clean, channel-ready layout"
                : "Export the approved creative test pack"}
          </h2>
          <small className="pack-view-state">
            {variantPack?.id === workspace.latestVariantPack?.id
              ? "Viewing latest pack"
              : "Viewing saved pack"}
          </small>
        </div>
        <div className="export-actions" aria-label="Variant pack actions">
          <button
            className="secondary-action"
            onClick={
              stage === "review"
                ? onOpenGenerated
                : stage === "approval"
                  ? onOpenReview
                  : stage === "layout"
                    ? onOpenApproval
                    : () => onOpenLayout(approvedVariantKeys[0])
            }
          >
            <ArrowLeft aria-hidden="true" />
            {stage === "review"
              ? "Variants"
              : stage === "approval"
                ? "Review"
                : stage === "layout"
                  ? "Approve"
                  : "Layout"}
          </button>
          {stage === "layout" && approvedVariants.length > 1 ? (
            <label className="layout-candidate-picker">
              <span>Approved creative</span>
              <select
                aria-label="Choose approved creative for layout"
                value={selectedVariant ? getVariantKey(selectedVariant) : ""}
                onChange={(event) =>
                  setSelectedVariantKey(event.currentTarget.value)
                }
              >
                {approvedVariants.map((variant) => (
                  <option key={getVariantKey(variant)} value={getVariantKey(variant)}>
                    {variant.channel} / {variant.market} · {variant.angle}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {stage === "layout" && approvedSelection.isValid ? (
            <button className="primary-action compact" onClick={onOpenExport}>
              Continue to Export
            </button>
          ) : null}
        </div>
      </div>
      {exportPackError ? (
        <p className="export-error" role="status">
          {exportPackError}
        </p>
      ) : null}

      {displayMode === "review" ? (
        <ReviewDraftSummary
          candidateCount={shortlistedVariants.length}
          isReviewing={miraReviewRun?.status === "running"}
          onAskMira={() => void handleRunMiraCampaignReview("all")}
          onContinue={onOpenApproval}
          reviewMetadata={campaignReview}
          variantCount={variants.length}
        />
      ) : null}

      {displayMode === "review" ? (
        <div className="variant-command-bar">
        <label className="variant-filter-control">
          <span>Channel</span>
          <strong>{selectedChannel === "All" ? "All channels" : selectedChannel}</strong>
          <select
            aria-label="Filter variants by channel"
            value={selectedChannel}
            onChange={(event) => setSelectedChannel(event.currentTarget.value)}
          >
            {["All", ...channels].map((channel) => (
              <option key={channel} value={channel}>
                {channel}
              </option>
            ))}
          </select>
        </label>
        <label className="variant-filter-control">
          <span>Markets</span>
          <strong>{selectedMarket === "All" ? "All markets" : selectedMarket}</strong>
          <select
            aria-label="Filter variants by market"
            value={selectedMarket}
            onChange={(event) => setSelectedMarket(event.currentTarget.value)}
          >
            {["All", ...markets].map((market) => (
              <option key={market} value={market}>
                {market}
              </option>
            ))}
          </select>
        </label>
        <label className="variant-filter-control">
          <span>Status</span>
          <strong>
            {reviewFilter === "Shortlisted"
              ? `Compare set (${shortlistedVariantKeys.length})`
              : "All variants"}
          </strong>
          <select
            aria-label="Filter variants by review status"
            value={reviewFilter}
            onChange={(event) =>
              setReviewFilter(event.currentTarget.value as typeof reviewFilter)
            }
          >
            <option value="All">All variants</option>
            <option value="Shortlisted">
              Compare set ({shortlistedVariantKeys.length})
            </option>
          </select>
        </label>
        <div className="variant-command-actions">
          <button
            className="variant-clear-filters"
            type="button"
            onClick={() => {
              setSelectedChannel("All");
              setSelectedMarket("All");
              setReviewFilter("All");
            }}
          >
            Clear all
          </button>
        </div>
        <small className="variant-result-count">
          {filteredVariants.length} shown / {shortlistedVariantKeys.length} selected
        </small>
      </div>
      ) : null}

      {displayMode === "compare" ? (
        <>
          <ApprovalStageBanner
            candidateCount={
              approvedSelection.isValid
                ? approvedVariantKeys.length
                : shortlistedVariants.length
            }
            hasRecommendation={hasMiraPlanRecommendation}
            isApproved={approvedSelection.isValid}
            isReviewing={miraReviewRun?.status === "running"}
            onContinue={() => onOpenLayout(approvedVariantKeys[0])}
            onRequestPlan={() => void handleRunMiraCampaignReview("shortlist")}
          />
          <VariantCompare
            autoShortlist={autoShortlist}
            hasMiraPlanRecommendation={hasMiraPlanRecommendation}
            isTestPlanApproved={approvedSelection.isValid}
            reviewMetadata={
              hasMiraPlanRecommendation ? campaignReview : undefined
            }
            variants={shortlistedVariants}
            onApproveTestPlan={() => {
              if (variantPack && hasMiraPlanRecommendation) {
                workspace.approveMiraTestPlan(variantPack.id);
              }
            }}
            onPrepareLayout={(variant) => {
              onOpenLayout(getVariantKey(variant));
            }}
            onSelectVariant={(variant) => {
              setSelectedChannel(variant.channel);
              setSelectedMarket(variant.market);
              setReviewFilter("All");
              setSelectedVariantKey(getVariantKey(variant));
              onOpenReview();
            }}
          />
        </>
      ) : displayMode === "preview" ? (
        approvedSelection.isValid && selectedVariant ? (
          <CreativePreviewComposer
          backgroundAssets={backgroundAssets}
          backgroundCropsByLayout={backgroundCropsByLayout}
          boxPreset={boxPreset}
          compositionOverrides={compositionOverrides}
          compositionOverridesByLayout={compositionOverridesByLayout}
          compositionGuide={compositionGuide}
          backgroundFocus={backgroundFocus}
          backgroundFit={backgroundFit}
          brandLogoAssetId={selectedBrandLogoAssetId}
          copyBackingStyle={copyBackingStyle}
          previewTemplateId={previewTemplateId}
          selectedBackgroundAssetId={selectedBackgroundAssetId}
          selectedLayoutId={selectedPreviewLayoutId}
          textPlacement={textPlacement}
          textPlacementsByLayout={textPlacementsByLayout}
          textStyle={textStyle}
          onBackgroundFocusChange={setBackgroundFocus}
          onBackgroundCropChange={setBackgroundCrop}
          onBackgroundCropReset={resetBackgroundCrop}
          onBackgroundFitChange={setBackgroundFit}
          onBrandLogoAssetChange={setSelectedBrandLogoAssetId}
          onBoxPresetChange={setBoxPreset}
          onCompositionGuideChange={setCompositionGuide}
          onCompositionOverridesChange={setCompositionOverrides}
          onCompositionOverridesForLayoutChange={setCompositionOverridesForLayout}
          onCopyBackingStyleChange={setCopyBackingStyle}
          onPreviewTemplateChange={setPreviewTemplateId}
          onSelectBackgroundAsset={setSelectedBackgroundAssetId}
          onSelectedLayoutChange={setSelectedPreviewLayoutId}
          onSelectedCompositionElementChange={setSelectedCompositionElement}
          onTextPlacementChange={setTextPlacement}
          onTextPlacementForLayoutChange={setTextPlacementForLayout}
          onTextStyleChange={setTextStyle}
          onAnalyzeComposition={(imageDataUrl, variant, target) =>
            workspace.analyzeLayoutComposition(imageDataUrl, variant, target)
          }
          onMiraCompositionActionChange={
            onLayoutMiraCompositionActionChange
          }
          selectedCompositionElement={selectedCompositionElement}
          variant={selectedVariant}
          />
        ) : (
          <StageBlockedState
            actionLabel="Return to Approve"
            description="Approve a current A/B plan before preparing final layouts."
            onAction={onOpenApproval}
            title="No approved candidate is ready for layout"
          />
        )
      ) : displayMode === "export" ? (
        <ApprovedExportStage
          approvedAt={approvedSelection.approvedAt}
          exportingVariantKey={exportingVariantKey}
          isExporting={isExportingTestPack}
          isValid={approvedSelection.isValid}
          onCopy={() =>
            copyVariantPack(
              variantPack,
              exportVariants,
              displayMode,
              exportScopeLabel,
              previewHandoff,
            )
          }
          onExport={() => void handleExportCampaignPdf()}
          onExportVariantPdf={(variant) =>
            void handleExportVariantPdf(variant)
          }
          onExportVariantPng={(variant) =>
            void handleExportVariantPng(variant)
          }
          onExportJson={() =>
            exportVariantPackJson(
              workspace,
              exportVariants,
              displayMode,
              exportScopeLabel,
              approvedVariantKeys,
              previewHandoff,
            )
          }
          onOpenApproval={onOpenApproval}
          onOpenLayout={(variant) => onOpenLayout(getVariantKey(variant))}
          variants={approvedVariants}
        />
      ) : (
        <VariantReviewStage
          backgroundAsset={selectedPreviewBackground}
          backgroundFit={backgroundFit}
          backgroundFocus={backgroundFocus}
          boxPreset={boxPreset}
          brandLogo={selectedBrandLogo}
          compositionOverrides={compositionOverrides}
          copyBackingStyle={copyBackingStyle}
          isSelectedVariantShortlisted={isSelectedVariantShortlisted}
          layout={selectedPreviewLayout}
          recommendation={selectedRecommendation}
          selectedVariant={selectedVariant}
          selectedVariantCompliance={selectedVariantCompliance}
          selectedVariantKeyValue={selectedVariantKeyValue}
          selectedVariantScore={selectedVariantScore}
          shortlistedVariantKeys={shortlistedVariantKeys}
          textPlacement={textPlacement}
          textStyle={textStyle}
          targetLeadName={undefined}
          variantPackId={variantPack?.id}
          variants={filteredVariants}
          onSelectVariant={(variant) => setSelectedVariantKey(getVariantKey(variant))}
          onFocusMira={() => {
            if (!variantPack || !selectedVariant || !selectedVariantKeyValue) {
              return;
            }

            workspace.focusVariantForMira(
              variantPack.id,
              selectedVariantKeyValue,
              selectedVariant,
            );
          }}
          onToggleShortlist={() => {
            if (!variantPack || !selectedVariantKeyValue) {
              return;
            }

            workspace.updateVariantShortlist(
              variantPack.id,
              selectedVariantKeyValue,
              !isSelectedVariantShortlisted,
            );
          }}
        />
      )}
    </section>
  );
}

function ReviewDraftSummary({
  candidateCount,
  isReviewing,
  onAskMira,
  onContinue,
  reviewMetadata,
  variantCount,
}: {
  candidateCount: number;
  isReviewing: boolean;
  onAskMira: () => void;
  onContinue: () => void;
  reviewMetadata: MiraCampaignReviewMetadata | undefined;
  variantCount: number;
}) {
  return (
    <section
      className={`review-draft-summary ${candidateCount ? "ready" : ""}`}
      aria-label="Review draft status"
      aria-live="polite"
    >
      <div className="review-draft-copy">
        <p className="eyebrow">
          {candidateCount && reviewMetadata?.scope === "all-variants"
            ? "Mira draft applied"
            : "Candidate draft"}
        </p>
        <h3>
          {candidateCount
            ? `${candidateCount} candidate${candidateCount === 1 ? "" : "s"} in the compare set`
            : "Build a focused candidate set"}
        </h3>
        <p>
          {candidateCount
            ? "The highlighted cards are the current draft. You can edit it, ask Mira for a different mix, or continue to the A/B plan."
            : `Tell Mira what to select in chat, choose candidates yourself, or build a balanced draft from all ${variantCount} variants.`}
        </p>
        {reviewMetadata?.scope === "all-variants" ? (
          <small>
            Mira reviewed {reviewMetadata.reviewedVariantCount} variant
            {reviewMetadata.reviewedVariantCount === 1 ? "" : "s"}. {reviewMetadata.summary}
          </small>
        ) : null}
      </div>
      <ol className="review-path" aria-label="Review progress">
        <li className="complete">
          <span>1</span>
          <div>
            <strong>Variants ready</strong>
            <small>{variantCount} generated</small>
          </div>
        </li>
        <li className={candidateCount ? "complete" : "active"}>
          <span>2</span>
          <div>
            <strong>Review draft</strong>
            <small>{candidateCount ? `${candidateCount} selected` : "Choose candidates"}</small>
          </div>
        </li>
        <li className={candidateCount ? "active" : undefined}>
          <span>3</span>
          <div>
            <strong>Approve plan</strong>
            <small>Human confirmation</small>
          </div>
        </li>
      </ol>
      <div className="review-draft-actions">
        <button
          className="secondary-action"
          disabled={isReviewing || variantCount === 0}
          type="button"
          onClick={onAskMira}
        >
          <Wand2 aria-hidden="true" />
          {isReviewing
            ? "Mira is reviewing"
            : candidateCount
              ? "Rebuild balanced draft"
              : "Build balanced draft"}
        </button>
        <button
          className="primary-action compact"
          disabled={candidateCount === 0}
          type="button"
          onClick={onContinue}
        >
          Continue to Approve
        </button>
      </div>
    </section>
  );
}

function ApprovalStageBanner({
  candidateCount,
  hasRecommendation,
  isApproved,
  isReviewing,
  onContinue,
  onRequestPlan,
}: {
  candidateCount: number;
  hasRecommendation: boolean;
  isApproved: boolean;
  isReviewing: boolean;
  onContinue: () => void;
  onRequestPlan: () => void;
}) {
  return (
    <section className={`approval-stage-banner ${isApproved ? "approved" : ""}`}>
      <div>
        <p className="eyebrow">Decision checkpoint</p>
        <h3>
          {isApproved
            ? "A/B plan approved"
            : hasRecommendation
              ? "Mira's recommendation is ready"
              : "Ask Mira to compare the draft"}
        </h3>
        <p>
          {isApproved
            ? `${candidateCount} approved candidate${candidateCount === 1 ? "" : "s"} can move into layout.`
            : hasRecommendation
              ? "Review the concise rationale below. Approval remains your decision."
              : "Mira will compare only the candidates you selected in Review."}
        </p>
      </div>
      <div className="approval-stage-actions">
        <button
          className={isApproved ? "secondary-action compact" : "primary-action compact"}
          disabled={isReviewing || candidateCount === 0}
          type="button"
          onClick={onRequestPlan}
        >
          <Wand2 aria-hidden="true" />
          {isReviewing
            ? "Mira is comparing"
            : isApproved
              ? "Re-evaluate with Mira"
              : hasRecommendation
                ? "Refresh recommendation"
                : "Prepare Mira recommendation"}
        </button>
        {isApproved ? (
          <button className="primary-action compact" type="button" onClick={onContinue}>
            Continue to Layout
          </button>
        ) : null}
      </div>
    </section>
  );
}

function StageBlockedState({
  actionLabel,
  description,
  onAction,
  title,
}: {
  actionLabel: string;
  description: string;
  onAction: () => void;
  title: string;
}) {
  return (
    <section className="stage-blocked-state">
      <Star aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <button className="primary-action compact" type="button" onClick={onAction}>
        {actionLabel}
      </button>
    </section>
  );
}

function ApprovedExportStage({
  approvedAt,
  exportingVariantKey,
  isExporting,
  isValid,
  onCopy,
  onExport,
  onExportJson,
  onExportVariantPdf,
  onExportVariantPng,
  onOpenApproval,
  onOpenLayout,
  variants,
}: {
  approvedAt?: string;
  exportingVariantKey: string | null;
  isExporting: boolean;
  isValid: boolean;
  onCopy: () => void;
  onExport: () => void;
  onExportJson: () => void;
  onExportVariantPdf: (variant: CreativeVariant) => void;
  onExportVariantPng: (variant: CreativeVariant) => void;
  onOpenApproval: () => void;
  onOpenLayout: (variant: CreativeVariant) => void;
  variants: CreativeVariant[];
}) {
  if (!isValid || !variants.length) {
    return (
      <StageBlockedState
        actionLabel="Return to Approve"
        description="Export is limited to candidates in a current, human-approved A/B plan."
        onAction={onOpenApproval}
        title="Approve the test plan before export"
      />
    );
  }

  const testPlan = createCreativeVariantTestPlan(variants);
  const cellByKey = new Map(
    testPlan.cells.map((cell) => [getVariantKey(cell.variant), cell]),
  );
  const approvalDate = approvedAt ? new Date(approvedAt) : undefined;
  const approvalLabel =
    approvalDate && !Number.isNaN(approvalDate.getTime())
      ? approvalDate.toLocaleString()
      : "Current session";

  return (
    <section className="approved-export-stage" aria-label="Approved export package">
      <header className="approved-export-hero">
        <div>
          <p className="eyebrow">Ready for handoff</p>
          <h3>
            {variants.length} approved creative{variants.length === 1 ? "" : "s"}
          </h3>
          <p>
            Only the human-approved test plan is included. Draft and rejected
            variants are excluded automatically.
          </p>
        </div>
        <span className="approval-stamp">
          <strong>Approved</strong>
          <small>{approvalLabel}</small>
        </span>
      </header>

      <div className="approved-export-metrics">
        <span>
          <strong>{variants.length}</strong>
          <small>Approved candidates</small>
        </span>
        <span>
          <strong>{getUniqueStrings(variants.map((variant) => variant.channel)).length}</strong>
          <small>Channels covered</small>
        </span>
        <span>
          <strong>{getUniqueStrings(variants.map((variant) => variant.market)).length}</strong>
          <small>Markets covered</small>
        </span>
        <span>
          <strong>Auto</strong>
          <small>Channel-ready formats</small>
        </span>
      </div>

      <div className="approved-export-list">
        <div className="approved-export-list-heading">
          <div>
            <p className="eyebrow">Package manifest</p>
            <h4>Reviewed candidates</h4>
          </div>
          <small>Approval order is preserved</small>
        </div>
        {variants.map((variant) => {
          const cell = cellByKey.get(getVariantKey(variant));
          const variantKey = getVariantKey(variant);
          const isPreparingVariant = exportingVariantKey === variantKey;

          return (
            <article key={variantKey}>
              <span
                aria-label={cell?.id ?? "Test cell"}
                className="approved-export-cell"
              >
                {formatCellMarker(cell?.id)}
              </span>
              <div>
                <strong>{variant.name}</strong>
                <small>
                  <ChannelBadge channel={variant.channel} compact />
                  {variant.channel} · {variant.market} · {variant.angle}
                </small>
              </div>
              <span className="approved-export-score">
                {getScorePercent(scoreCreativeVariant(variant))}% ready
              </span>
              <div className="approved-export-row-actions">
                <button
                  className="secondary-action"
                  disabled={isPreparingVariant || isExporting}
                  type="button"
                  onClick={() => onExportVariantPdf(variant)}
                >
                  <FileText aria-hidden="true" />
                  {isPreparingVariant ? "Preparing" : "PDF handoff"}
                </button>
                <button
                  className="secondary-action icon-only"
                  disabled={isPreparingVariant || isExporting}
                  title={`Download approved PNG for ${variant.name}`}
                  type="button"
                  onClick={() => onExportVariantPng(variant)}
                >
                  <ImageDown aria-hidden="true" />
                  <span className="sr-only">Download PNG</span>
                </button>
                <button
                  className="export-layout-link"
                  disabled={isPreparingVariant || isExporting}
                  type="button"
                  onClick={() => onOpenLayout(variant)}
                >
                  Edit layout
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <section className="approved-export-contents">
        <div>
          <p className="eyebrow">Included</p>
          <h4>Creative handoff package</h4>
          <p>Presentation-ready documents plus exact creative previews and audit data.</p>
        </div>
        <ul>
          <li>campaign-handoffs.pdf</li>
          <li>one PDF + PNG per approved creative</li>
          <li>manifest.json</li>
        </ul>
      </section>

      <footer className="approved-export-actions">
        <button className="secondary-action" type="button" onClick={onCopy}>
          <Clipboard aria-hidden="true" />
          Copy handoff
        </button>
        <button className="secondary-action" type="button" onClick={onExportJson}>
          <FileJson aria-hidden="true" />
          Download JSON
        </button>
        <button
          className="primary-action"
          disabled={isExporting}
          type="button"
          onClick={onExport}
        >
          <Download aria-hidden="true" />
          {isExporting ? "Preparing campaign PDF" : "Download campaign PDF"}
        </button>
      </footer>
    </section>
  );
}

function createMiraReviewSteps({
  blockedCount,
  selectedCount,
  sourceLabel,
  targetCount,
  usesAiJudge,
  variantCount,
}: {
  blockedCount: number;
  selectedCount: number;
  sourceLabel: "generated" | "compare set";
  targetCount: number;
  usesAiJudge: boolean;
  variantCount: number;
}): MiraReviewRunState["steps"] {
  const steps: MiraReviewRunState["steps"] = [
    {
      id: "read",
      label: "Read variant pack",
      detail: `${variantCount} ${sourceLabel} variants loaded for campaign review.`,
      status: "pending",
    },
    {
      id: "check",
      label: "Check rules",
      detail: `${targetCount} channel-market targets checked against brief and compliance rules.`,
      status: "pending",
    },
    {
      id: "rank",
      label: "Compare candidates",
      detail: "Hooks, channel fit, market fit, production readiness, and brand safety ranked.",
      status: "pending",
    },
  ];

  if (usesAiJudge) {
    steps.push({
      id: "judge",
      label: "Ask local model",
      detail: "Configured LM Studio model judges the candidate list and returns final picks as JSON.",
      status: "pending",
    });
  }

  steps.push(
    {
      id: "select",
      label: "Recommend test candidates",
      detail: `${selectedCount} candidate${selectedCount === 1 ? "" : "s"} recommended; ${blockedCount} blocked variant${blockedCount === 1 ? "" : "s"} held for repair.`,
      status: "pending",
    },
    {
      id: "apply",
      label: "Keep artist control",
      detail: "Mira's recommendation is ready. The compare set stays editable until you apply or approve it.",
      status: "pending",
    },
  );

  return steps;
}

function formatMiraReviewCompleteSummary(
  reviewResult: Awaited<ReturnType<ProjectWorkspace["autoShortlistVariantPack"]>> | undefined,
  fallbackSelectedCount: number,
  variantCount: number,
  sourceLabel: "generated" | "compare set",
): string {
  if (!reviewResult) {
    return `Review complete: ${fallbackSelectedCount} candidate${fallbackSelectedCount === 1 ? "" : "s"} recommended from ${variantCount} ${sourceLabel} variants.`;
  }

  const prefix = reviewResult.source === "ai" ? "AI review complete" : "Rule review complete";
  const fallback = reviewResult.fallbackReason
    ? ` Local model review fell back to rules: ${reviewResult.fallbackReason}`
    : "";

  return `${prefix}: ${reviewResult.selectedCount} candidate${reviewResult.selectedCount === 1 ? "" : "s"} recommended from ${reviewResult.reviewedCount} ${sourceLabel} variants.${fallback}`;
}

function setMiraReviewStepStatus(
  steps: MiraReviewRunState["steps"],
  index: number,
  status: MiraReviewStepStatus,
): MiraReviewRunState["steps"] {
  return steps.map((step, stepIndex) =>
    stepIndex === index
      ? {
          ...step,
          status,
        }
      : step,
  );
}

function waitForMiraReviewStep(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 360);
  });
}

function VariantReviewStage({
  backgroundAsset,
  backgroundFit,
  backgroundFocus,
  boxPreset,
  brandLogo,
  compositionOverrides,
  copyBackingStyle,
  isSelectedVariantShortlisted,
  layout,
  recommendation,
  selectedVariant,
  selectedVariantCompliance,
  selectedVariantKeyValue,
  selectedVariantScore,
  shortlistedVariantKeys,
  textPlacement,
  textStyle,
  targetLeadName,
  variantPackId,
  variants,
  onSelectVariant,
  onFocusMira,
  onToggleShortlist,
}: {
  backgroundAsset: PreviewBackgroundAsset | undefined;
  backgroundFit: PreviewBackgroundFit;
  backgroundFocus: PreviewBackgroundFocus;
  boxPreset: PreviewPngBoxPreset;
  brandLogo: PreviewBackgroundAsset | undefined;
  compositionOverrides: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewCopyBackingStyle;
  isSelectedVariantShortlisted: boolean;
  layout: PreviewLayoutPreset;
  recommendation: CreativeVariantAutoShortlistRecommendation | undefined;
  selectedVariant: CreativeVariant | undefined;
  selectedVariantCompliance: CreativeVariantComplianceReport | undefined;
  selectedVariantKeyValue: string | undefined;
  selectedVariantScore: CreativeVariantScore | undefined;
  shortlistedVariantKeys: string[];
  textPlacement: PreviewTextPlacementControl;
  textStyle: PreviewTextStyle;
  targetLeadName: string | undefined;
  variantPackId: string | undefined;
  variants: CreativeVariant[];
  onSelectVariant: (variant: CreativeVariant) => void;
  onFocusMira: () => void;
  onToggleShortlist: () => void;
}) {
  const canActOnSelected = Boolean(variantPackId && selectedVariantKeyValue);
  const targetFamilyVariantCount = selectedVariant
    ? variants.filter(
        (variant) =>
          variant.channel === selectedVariant.channel &&
          variant.market === selectedVariant.market,
      ).length
    : 0;

  if (!selectedVariant) {
    return (
      <article className="variant-review-empty">
        <div>
          <h3>No variants match these filters</h3>
          <p>Clear a channel, market, or compare-set filter to review more variants.</p>
        </div>
      </article>
    );
  }

  return (
    <div className="variant-review-stage">
      <VariantReviewList
        backgroundAsset={backgroundAsset}
        selectedVariantKeyValue={selectedVariantKeyValue}
        shortlistedVariantKeys={shortlistedVariantKeys}
        variants={variants}
        onSelectVariant={onSelectVariant}
      />

      <VariantReviewPreviewPanel
        backgroundAsset={backgroundAsset}
        backgroundFit={backgroundFit}
        backgroundFocus={backgroundFocus}
        boxPreset={boxPreset}
        brandLogo={brandLogo}
        canActOnSelected={canActOnSelected}
        compositionOverrides={compositionOverrides}
        copyBackingStyle={copyBackingStyle}
        isSelectedVariantShortlisted={isSelectedVariantShortlisted}
        layout={layout}
        selectedVariant={selectedVariant}
        targetFamilyVariantCount={targetFamilyVariantCount}
        textPlacement={textPlacement}
        textStyle={textStyle}
        targetLeadName={targetLeadName}
        onFocusMira={onFocusMira}
        onToggleShortlist={onToggleShortlist}
      />

      <VariantReviewEvaluationPanel
        recommendation={recommendation}
        selectedVariant={selectedVariant}
        selectedVariantCompliance={selectedVariantCompliance}
        selectedVariantScore={selectedVariantScore}
      />
    </div>
  );
}

function VariantReviewList({
  backgroundAsset,
  selectedVariantKeyValue,
  shortlistedVariantKeys,
  variants,
  onSelectVariant,
}: {
  backgroundAsset: PreviewBackgroundAsset | undefined;
  selectedVariantKeyValue: string | undefined;
  shortlistedVariantKeys: string[];
  variants: CreativeVariant[];
  onSelectVariant: (variant: CreativeVariant) => void;
}) {
  return (
    <section className="variant-review-list-panel" aria-label="Variant list">
      <div className="variant-review-list-header">
        <div>
          <span>Variants</span>
          <strong>{variants.length} shown</strong>
        </div>
        <small>Sort by: Score</small>
      </div>
      <div className="variant-review-list">
        {variants.map((variant) => {
          const variantKey = getVariantKey(variant);
          const score = scoreCreativeVariant(variant);
          const isSelected = variantKey === selectedVariantKeyValue;
          const isShortlisted = shortlistedVariantKeys.includes(variantKey);

          return (
            <button
              aria-pressed={isShortlisted}
              className={[
                "variant-review-card",
                isSelected ? "selected" : "",
                isShortlisted ? "in-compare-set" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              key={variantKey}
              onClick={() => onSelectVariant(variant)}
            >
              <span className="variant-review-thumb">
                {isSelected ? (
                  <span className="variant-review-selected-mark" aria-hidden="true">
                    Selected
                  </span>
                ) : null}
                {backgroundAsset ? (
                  <img alt="" src={backgroundAsset.dataUrl} />
                ) : (
                  <span aria-hidden="true" />
                )}
              </span>
              <span className="variant-review-card-body">
                <span className="variant-review-meta">
                  <ChannelBadge channel={variant.channel} compact />
                  {variant.channel} / {variant.market}
                </span>
                <strong>{getReviewVariantTitle(variant)}</strong>
                <small>"{variant.hook}"</small>
                <span className="variant-review-tags">
                  <span>{variant.angle}</span>
                  {isShortlisted ? <span>In compare set</span> : null}
                </span>
              </span>
              <span className="variant-review-score">{getScorePercent(score)}%</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function VariantReviewPreviewPanel({
  backgroundAsset,
  backgroundFit,
  backgroundFocus,
  boxPreset,
  brandLogo,
  canActOnSelected,
  compositionOverrides,
  copyBackingStyle,
  isSelectedVariantShortlisted,
  layout,
  selectedVariant,
  targetFamilyVariantCount,
  textPlacement,
  textStyle,
  targetLeadName,
  onToggleShortlist,
  onFocusMira,
}: {
  backgroundAsset: PreviewBackgroundAsset | undefined;
  backgroundFit: PreviewBackgroundFit;
  backgroundFocus: PreviewBackgroundFocus;
  boxPreset: PreviewPngBoxPreset;
  brandLogo: PreviewBackgroundAsset | undefined;
  canActOnSelected: boolean;
  compositionOverrides: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewCopyBackingStyle;
  isSelectedVariantShortlisted: boolean;
  layout: PreviewLayoutPreset;
  selectedVariant: CreativeVariant;
  targetFamilyVariantCount: number;
  textPlacement: PreviewTextPlacementControl;
  textStyle: PreviewTextStyle;
  targetLeadName: string | undefined;
  onToggleShortlist: () => void;
  onFocusMira: () => void;
}) {
  return (
    <section
      className="variant-review-preview-panel"
      aria-label="Selected creative preview"
    >
      <div className="variant-review-preview-header">
        <div>
          <p className="eyebrow">Selected variant</p>
          <h3>{selectedVariant.name}</h3>
          <small className="variant-review-selected-channel">
            <ChannelBadge channel={selectedVariant.channel} compact />
            {selectedVariant.channel} / {selectedVariant.market} /{" "}
            {selectedVariant.angle}
          </small>
          <small className="variant-review-family-context">
            {targetFamilyVariantCount} generated for this target · {getScorePercent(scoreCreativeVariant(selectedVariant))}% readiness
          </small>
          {targetLeadName ? (
            <small className="variant-review-target-lead">
              Current target lead: {targetLeadName}
            </small>
          ) : null}
        </div>
        <span
          className={
            isSelectedVariantShortlisted
              ? "variant-review-lead-state selected"
              : "variant-review-lead-state"
          }
        >
          <Star aria-hidden="true" />
          {isSelectedVariantShortlisted ? "In compare set" : "Not in compare set"}
        </span>
      </div>
      <VariantReviewPreview
        backgroundAsset={backgroundAsset}
        backgroundFit={backgroundFit}
        backgroundFocus={backgroundFocus}
        boxPreset={boxPreset}
        brandLogo={brandLogo}
        compositionOverrides={compositionOverrides}
        copyBackingStyle={copyBackingStyle}
        layout={layout}
        textPlacement={textPlacement}
        textStyle={textStyle}
        variant={selectedVariant}
      />
      <div className="variant-review-primary-actions">
        <button
          className="secondary-action"
          disabled={!canActOnSelected}
          onClick={onFocusMira}
          type="button"
        >
          <Wand2 aria-hidden="true" />
          Refine with Mira
        </button>
        <button
          className="primary-action"
          disabled={!canActOnSelected}
          onClick={onToggleShortlist}
        >
          <Star aria-hidden="true" />
          {isSelectedVariantShortlisted
            ? "Remove from compare set"
            : "Add to compare set"}
        </button>
      </div>
    </section>
  );
}

function VariantReviewEvaluationPanel({
  recommendation,
  selectedVariant,
  selectedVariantCompliance,
  selectedVariantScore,
}: {
  recommendation: CreativeVariantAutoShortlistRecommendation | undefined;
  selectedVariant: CreativeVariant;
  selectedVariantCompliance: CreativeVariantComplianceReport | undefined;
  selectedVariantScore: CreativeVariantScore | undefined;
}) {
  return (
    <aside className="variant-review-inspector" aria-label="Variant evaluation">
      <VariantDecisionSummary
        recommendation={recommendation}
        score={selectedVariantScore}
        compliance={selectedVariantCompliance}
      />
      {selectedVariantScore ? (
        <details className="variant-review-details" open>
          <summary>Score details</summary>
          <VariantScoreCard score={selectedVariantScore} />
        </details>
      ) : null}
      {recommendation ? (
        <details className="variant-review-details">
          <summary>Mira rationale</summary>
          <VariantRecommendationCard recommendation={recommendation} />
        </details>
      ) : null}
      <details className="variant-review-details">
        <summary>Copy brief</summary>
        <section>
          <h4>Hook</h4>
          <p>{selectedVariant.hook}</p>
        </section>
        <section>
          <h4>On-screen text</h4>
          <ul>
            {selectedVariant.onScreenText.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <section>
          <h4>Primary copy</h4>
          <p>{selectedVariant.primaryCopy}</p>
        </section>
      </details>
      <details className="variant-review-details">
        <summary>Production notes</summary>
        <section>
          <h4>Concept</h4>
          <p>{selectedVariant.conceptBrief}</p>
        </section>
        <section>
          <h4>Shot list</h4>
          <ul>
            {selectedVariant.shotList.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <section>
          <h4>ComfyUI direction</h4>
          <p>{selectedVariant.comfyPromptDirection}</p>
        </section>
      </details>
      <details className="variant-review-details">
        <summary>Compliance details</summary>
        {selectedVariantCompliance ? (
          <VariantComplianceCard report={selectedVariantCompliance} />
        ) : (
          <p>No compliance report available.</p>
        )}
      </details>
    </aside>
  );
}

function VariantDecisionSummary({
  compliance,
  recommendation,
  score,
}: {
  compliance: CreativeVariantComplianceReport | undefined;
  recommendation: CreativeVariantAutoShortlistRecommendation | undefined;
  score: CreativeVariantScore | undefined;
}) {
  const readiness = score ? `${getScorePercent(score)}% ready` : "Readiness pending";
  const complianceLabel = compliance
    ? `${compliance.passed}/${compliance.total} checks passed`
    : "Compliance pending";

  return (
    <section className="variant-decision-summary">
      <span>Decision snapshot</span>
      <strong>{readiness}</strong>
      <small>{complianceLabel}</small>
      <p>
        {recommendation?.selected
          ? "Mira sees this as a test candidate."
          : recommendation
            ? "Mira recommends holding or revising this candidate."
            : "Add it to the compare set when it supports the test objective."}
      </p>
    </section>
  );
}

function VariantReviewPreview({
  backgroundAsset,
  backgroundFit,
  backgroundFocus,
  boxPreset,
  brandLogo,
  compositionOverrides,
  copyBackingStyle,
  layout,
  textPlacement,
  textStyle,
  variant,
}: {
  backgroundAsset: PreviewBackgroundAsset | undefined;
  backgroundFit: PreviewBackgroundFit;
  backgroundFocus: PreviewBackgroundFocus;
  boxPreset: PreviewPngBoxPreset;
  brandLogo: PreviewBackgroundAsset | undefined;
  compositionOverrides: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewCopyBackingStyle;
  layout: PreviewLayoutPreset;
  textPlacement: PreviewTextPlacementControl;
  textStyle: PreviewTextStyle;
  variant: CreativeVariant;
}) {
  const [layoutAnalysis, setLayoutAnalysis] = useState<ImageLayoutAnalysis | null>(
    null,
  );
  const [previewDataUrl, setPreviewDataUrl] = useState("");

  useEffect(() => {
    let isCancelled = false;

    if (!backgroundAsset) {
      setLayoutAnalysis(null);
      return;
    }

    void analyzePreviewBackgroundForExport(backgroundAsset).then((analysis) => {
      if (!isCancelled) {
        setLayoutAnalysis(analysis);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [backgroundAsset]);

  useEffect(() => {
    let isCancelled = false;

    setPreviewDataUrl("");

    void renderPreviewLayout({
      background: backgroundAsset,
      backgroundFit,
      backgroundFocus,
      boxPreset,
      brandLogo,
      compositionOverrides,
      copyBackingStyle,
      layout,
      layoutAnalysis,
      textPlacement,
      textStyle,
      variant,
    })
      .then((dataUrl) => {
        if (!isCancelled) {
          setPreviewDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setPreviewDataUrl("");
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [
    backgroundAsset,
    backgroundFit,
    backgroundFocus,
    boxPreset,
    brandLogo,
    compositionOverrides,
    copyBackingStyle,
    layout,
    layoutAnalysis,
    textPlacement,
    textStyle,
    variant,
  ]);

  return (
    <div className="variant-review-preview-stage">
      <div
        className={`variant-review-device ${layout.className}`}
        style={{ aspectRatio: layout.aspectRatio }}
      >
        {previewDataUrl ? (
          <img alt={`${layout.name} preview`} src={previewDataUrl} />
        ) : (
          <span>Rendering preview</span>
        )}
      </div>
      <small>
        {layout.name} / {layout.placement}
      </small>
    </div>
  );
}

function VariantRecommendationCard({
  recommendation,
}: {
  recommendation: CreativeVariantAutoShortlistRecommendation;
}) {
  return (
    <section className="variant-recommendation-card">
      <div className="variant-recommendation-header">
        <h4>Mira recommendation</h4>
        <span
          className={
            recommendation.selected
              ? "recommendation-status selected"
              : "recommendation-status"
          }
        >
          {recommendation.selected ? "Final pick" : "Hold"}
        </span>
      </div>
      <p>{recommendation.reason}</p>
      <p>{recommendation.baselineComparison}</p>
      <p>
        <strong>Next action:</strong> {recommendation.nextAction}
      </p>
    </section>
  );
}

type VariantCompareProps = {
  autoShortlist: CreativeVariantAutoShortlist | undefined;
  hasMiraPlanRecommendation: boolean;
  isTestPlanApproved: boolean;
  reviewMetadata: MiraCampaignReviewMetadata | undefined;
  variants: CreativeVariant[];
  onApproveTestPlan: () => void;
  onPrepareLayout: (variant: CreativeVariant) => void;
  onSelectVariant: (variant: CreativeVariant) => void;
};

function VariantCompare({
  autoShortlist,
  hasMiraPlanRecommendation,
  isTestPlanApproved,
  reviewMetadata,
  variants,
  onApproveTestPlan,
  onPrepareLayout,
  onSelectVariant,
}: VariantCompareProps) {
  const testPlan = createCreativeVariantTestPlan(variants);
  const [isReviewDetailsOpen, setIsReviewDetailsOpen] = useState(false);
  const [isComparisonTableOpen, setIsComparisonTableOpen] = useState(false);
  const reviewKey = reviewMetadata
    ? `${reviewMetadata.createdAt ?? ""}:${reviewMetadata.summary}:${reviewMetadata.selectedVariantKeys.join("|")}`
    : "not-reviewed";
  const decisions = new Map(
    reviewMetadata?.decisions.map((decision) => [decision.variantKey, decision]) ??
      [],
  );

  useEffect(() => {
    setIsReviewDetailsOpen(false);
    setIsComparisonTableOpen(false);
  }, [reviewKey, variants.length]);
  const recommendations = new Map(
    autoShortlist?.recommendations.map((recommendation) => [
      recommendation.variantKey,
      recommendation,
    ]) ?? [],
  );

  if (!variants.length) {
    return (
      <article className="variant-compare-empty">
        <div>
          <h3>No compare-set candidates yet</h3>
          <p>
            Open the review cards to add candidates, or ask Mira to prepare a
            focused compare set before building the A/B plan.
          </p>
        </div>
      </article>
    );
  }

  return (
    <section className="variant-compare" aria-label="Compare-set variant comparison">
      <header className="shortlist-compare-header">
        <div>
          <span>Compare set</span>
          <h3>{variants.length} candidates ready to compare</h3>
          <p>Compare hooks, channel fit, and market fit. Mira recommends a plan; you approve the final A/B test set.</p>
        </div>
        <div className="compare-header-actions">
          <span>{getUniqueStrings(variants.map((variant) => variant.channel)).length} channels / {getUniqueStrings(variants.map((variant) => variant.market)).length} markets</span>
          {hasMiraPlanRecommendation ? (
            isTestPlanApproved ? (
              <span className="approved-plan-state">A/B plan approved</span>
            ) : (
              <button
                className="primary-action compact"
                type="button"
                onClick={onApproveTestPlan}
              >
                Approve recommended plan
              </button>
            )
          ) : null}
        </div>
      </header>
      {reviewMetadata ? (
        <>
          <MiraShortlistVerdict
            isTestPlanApproved={isTestPlanApproved}
            onPrepareLayout={onPrepareLayout}
            reviewMetadata={reviewMetadata}
            testPlan={testPlan}
            variants={variants}
          />
          <details
            className="mira-review-details"
            open={isReviewDetailsOpen}
            onToggle={(event) =>
              setIsReviewDetailsOpen(event.currentTarget.open)
            }
          >
            <summary>
              <span>Review rationale and A/B test plan</span>
              <small>
                {isReviewDetailsOpen
                  ? "Hide supporting evidence"
                  : "Show supporting evidence"}
              </small>
            </summary>
            <FinalTestPackSummary
              reviewMetadata={reviewMetadata}
              testPlan={testPlan}
              variants={variants}
            />
            <AbTestPlanSummary testPlan={testPlan} />
          </details>
        </>
      ) : null}
      <details
        className="variant-compare-details"
        open={isComparisonTableOpen}
        onToggle={(event) =>
          setIsComparisonTableOpen(event.currentTarget.open)
        }
      >
        <summary>
          <span>Detailed comparison table</span>
          <small>
            {isComparisonTableOpen
              ? "Hide comparison table"
              : `${testPlan.cells.length} cells with score, rationale, and hypothesis`}
          </small>
        </summary>
        <div className="variant-compare-scroll">
          <table className="variant-compare-table">
            <thead>
              <tr>
                <th>Cell</th>
                <th>Variant</th>
                <th>Score</th>
                <th>Role</th>
                <th>Channel</th>
                <th>Market</th>
                <th>Hook</th>
                <th>CTA</th>
                <th>Mira rationale</th>
                <th>Metric / risk</th>
                <th>Next action</th>
                <th>Market notes</th>
                <th>A/B hypothesis</th>
              </tr>
            </thead>
            <tbody>
              {testPlan.cells.map((cell) => {
                const variantKey = getVariantKey(cell.variant);
                const decision = decisions.get(variantKey);
                const recommendation = recommendations.get(variantKey);

                return (
                  <tr key={variantKey}>
                    <td>{cell.id}</td>
                    <td>
                      <div className="compare-variant-title">
                        <strong>{cell.variant.name}</strong>
                        <small>{cell.variant.angle}</small>
                        <button
                          className="compare-open-button"
                          onClick={() => onSelectVariant(cell.variant)}
                        >
                          Open
                        </button>
                      </div>
                    </td>
                    <td>
                      <VariantScoreBadge score={cell.score} />
                    </td>
                    <td>{cell.role}</td>
                    <td>{cell.variant.channel}</td>
                    <td>{cell.variant.market}</td>
                    <td>{cell.variant.hook}</td>
                    <td>{cell.variant.cta}</td>
                    <td>{decision?.reason ?? recommendation?.reason ?? "Selected for test coverage and readiness."}</td>
                    <td>
                      {decision?.metric ?? "CTR / IPM"}
                      {decision?.risk ? `; risk: ${decision.risk}` : ""}
                    </td>
                    <td>{decision?.nextAction ?? recommendation?.nextAction ?? "Prepare the selected layout preview and validate localization."}</td>
                    <td>{cell.variant.marketNotes}</td>
                    <td>{cell.variant.abHypothesis}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function MiraShortlistVerdict({
  isTestPlanApproved,
  onPrepareLayout,
  reviewMetadata,
  testPlan,
  variants,
}: {
  isTestPlanApproved: boolean;
  onPrepareLayout: (variant: CreativeVariant) => void;
  reviewMetadata: MiraCampaignReviewMetadata;
  testPlan: CreativeVariantTestPlan;
  variants: CreativeVariant[];
}) {
  const report = createMiraReviewReport(reviewMetadata, testPlan, variants);
  const sourceLabel =
    reviewMetadata.source === "ai" ? "Mira AI reviewed" : "Mira rule review";

  return (
    <section className="mira-shortlist-verdict" aria-label="Mira recommendation">
      <header>
        <div>
          <p className="eyebrow">Mira recommendation</p>
          <h3>{report.title}</h3>
          <p>{report.summary}</p>
        </div>
        <span className="mira-shortlist-verdict-status">
          <strong>{sourceLabel}</strong>
          <small>{report.coverage}</small>
        </span>
      </header>

      <ol className="mira-shortlist-picks">
        {report.finalPicks.map((pick) => {
          const variant = variants.find((candidate) => getVariantKey(candidate) === pick.key);

          return (
          <li key={pick.key}>
            <span aria-label={pick.cell}>{formatCellMarker(pick.cell)}</span>
            <div>
              <span className="mira-pick-title">
                {variant ? <ChannelBadge channel={variant.channel} compact /> : null}
                <strong>{pick.name}</strong>
              </span>
              <small>{pick.reason}</small>
              {isTestPlanApproved && variant ? (
                <button
                  className="mira-pick-layout-action"
                  type="button"
                  onClick={() => onPrepareLayout(variant)}
                >
                  Prepare layout
                </button>
              ) : null}
            </div>
          </li>
          );
        })}
      </ol>
    </section>
  );
}

function FinalTestPackSummary({
  reviewMetadata,
  testPlan,
  variants,
}: {
  reviewMetadata: MiraCampaignReviewMetadata | undefined;
  testPlan: CreativeVariantTestPlan;
  variants: CreativeVariant[];
}) {
  const report = createMiraReviewReport(reviewMetadata, testPlan, variants);
  const sourceLabel =
    reviewMetadata?.source === "ai"
      ? "Mira AI review"
      : reviewMetadata
        ? "Mira rule review"
        : "Local readiness review";
  const modelLabel = reviewMetadata ? "Mira Creative Review" : "Local readiness review";

  return (
    <div className="mira-review-report" aria-label="Mira campaign review report">
      <header className="mira-review-report-header">
        <div>
          <p className="eyebrow">Mira campaign review</p>
          <h3>{report.title}</h3>
          <p>{report.summary}</p>
        </div>
        <div className="mira-review-report-status">
          <strong>{report.statusLabel}</strong>
          <small>{report.statusDetail}</small>
        </div>
      </header>

      <div className="final-test-pack-metrics">
        <span>
          <strong>Review source</strong>
          <small>{sourceLabel}</small>
        </span>
        <span>
          <strong>Review method</strong>
          <small>{modelLabel}</small>
        </span>
        <span>
          <strong>Coverage</strong>
          <small>{report.coverage}</small>
        </span>
        <span>
          <strong>Lead cell</strong>
          <small>{testPlan.cells[0]?.variant.name ?? "Not selected"}</small>
        </span>
      </div>

      <div className="mira-review-report-grid">
        <article>
          <strong>What Mira reviewed</strong>
          <p>{report.reviewedScope}</p>
        </article>
        <article>
          <strong>Selection logic</strong>
          <p>{report.selectionLogic}</p>
        </article>
        <article>
          <strong>A/B learning goal</strong>
          <p>{report.learningGoal}</p>
        </article>
        <article>
          <strong>Guardrail</strong>
          <p>{report.guardrail}</p>
        </article>
      </div>

      {report.finalPicks.length ? (
        <div className="mira-final-picks">
          <div className="mira-final-picks-header">
            <strong>Final picks</strong>
            <small>{report.finalPicks.length} cells prepared for test setup</small>
          </div>
          <ol>
            {report.finalPicks.map((pick) => (
              <li key={pick.key}>
                <span aria-label={pick.cell}>{formatCellMarker(pick.cell)}</span>
                <div>
                  <strong>{pick.name}</strong>
                  <small>{pick.reason}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="mira-next-actions">
        <strong>Next actions</strong>
        <ul>
          {report.nextActions.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ul>
      </div>

      {reviewMetadata?.fallbackReason ? (
        <p className="final-test-pack-warning">
          Local model fallback: {reviewMetadata.fallbackReason}
        </p>
      ) : null}
    </div>
  );
}

type MiraReviewReport = {
  title: string;
  summary: string;
  statusLabel: string;
  statusDetail: string;
  coverage: string;
  reviewedScope: string;
  selectionLogic: string;
  learningGoal: string;
  guardrail: string;
  finalPicks: Array<{
    key: string;
    cell: string;
    name: string;
    reason: string;
  }>;
  nextActions: string[];
};

function createMiraReviewReport(
  reviewMetadata: MiraCampaignReviewMetadata | undefined,
  testPlan: CreativeVariantTestPlan,
  variants: CreativeVariant[],
): MiraReviewReport {
  const channelLabels = getUniqueVariantLabels(variants, "channel");
  const marketLabels = getUniqueVariantLabels(variants, "market");
  const reviewedCount = reviewMetadata?.reviewedVariantCount ?? variants.length;
  const selectedCount =
    reviewMetadata?.selectedVariantKeys.length ?? testPlan.cells.length;
  const heldCount = Math.max(0, reviewedCount - selectedCount);
  const decisions = new Map(
    reviewMetadata?.decisions.map((decision) => [decision.variantKey, decision]) ??
      [],
  );
  const selectedVariantKeys = new Set(
    reviewMetadata?.selectedVariantKeys ??
      testPlan.cells.map((cell) => getVariantKey(cell.variant)),
  );
  const finalPicks = testPlan.cells
    .filter((cell) => selectedVariantKeys.has(getVariantKey(cell.variant)))
    .slice(0, 6)
    .map((cell) => {
    const key = getVariantKey(cell.variant);
    const decision = decisions.get(key);

    return {
      key,
      cell: cell.id,
      name: cell.variant.name,
      reason:
        decision?.reason ??
        `${cell.variant.channel} / ${cell.variant.market}: ${cell.kpiFocus}`,
    };
    });
  const decisionActions =
    reviewMetadata?.decisions
      .filter((decision) => reviewMetadata.selectedVariantKeys.includes(decision.variantKey))
      .map((decision) => decision.nextAction) ?? [];
  const nextActions = getUniqueStrings([
    ...decisionActions,
    "Preview layouts for the final cells.",
    "Export PNG, Markdown, and JSON test-pack artifacts.",
    "Validate localized copy with a native speaker before launch.",
  ]).slice(0, 4);
  const topMetric =
    reviewMetadata?.decisions.find((decision) => decision.metric)?.metric ??
    testPlan.primaryKpi;
  const topRisk =
    reviewMetadata?.decisions.find((decision) => decision.risk)?.risk ??
    testPlan.guardrail;

  return {
    title: `${selectedCount} final candidate${selectedCount === 1 ? "" : "s"} ready for A/B setup`,
    summary:
      reviewMetadata?.summary ??
      "Mira has not reviewed this shortlist yet. Run review to turn shortlisted variants into a focused final test pack.",
    statusLabel: reviewMetadata
      ? reviewMetadata.source === "ai"
        ? "AI reviewed"
        : "Rule reviewed"
      : "Needs review",
    statusDetail: reviewMetadata
      ? `${heldCount} candidates held or rejected`
      : "Run Mira review when the shortlist is ready",
    coverage: `${channelLabels.length} channels / ${marketLabels.length} markets`,
    reviewedScope: `${reviewedCount} variants across ${formatInlineList(channelLabels)} and ${formatInlineList(marketLabels)}.`,
    selectionLogic:
      reviewMetadata?.source === "ai"
        ? "Mira prioritized channel fit, market fit, first-second hook clarity, production readiness, and brand safety."
        : "Local scoring prioritized non-blocked variants with strong hook clarity, channel fit, and market coverage.",
    learningGoal: `${testPlan.objective} Primary signal: ${topMetric}.`,
    guardrail: topRisk,
    finalPicks,
    nextActions,
  };
}

function getUniqueVariantLabels(
  variants: CreativeVariant[],
  field: "channel" | "market",
): string[] {
  return getUniqueStrings(variants.map((variant) => variant[field]));
}

function getUniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function formatInlineList(values: string[]): string {
  if (!values.length) {
    return "no targets";
  }

  if (values.length <= 3) {
    return values.join(", ");
  }

  return `${values.slice(0, 3).join(", ")} + ${values.length - 3} more`;
}

function AbTestPlanSummary({ testPlan }: { testPlan: CreativeVariantTestPlan }) {
  const lead = testPlan.cells[0];

  return (
    <div className="ab-test-plan-card" aria-label="A/B test plan summary">
      <div>
        <p className="eyebrow">A/B test plan</p>
        <h3>{lead ? `${lead.id}: ${lead.variant.name}` : "No lead selected"}</h3>
        <p>{testPlan.recommendation}</p>
      </div>
      <div className="ab-test-plan-meta">
        <span>
          <strong>Primary KPI</strong>
          <small>{testPlan.primaryKpi}</small>
        </span>
        <span>
          <strong>Winner criteria</strong>
          <small>{testPlan.winnerCriteria}</small>
        </span>
        <span>
          <strong>Guardrail</strong>
          <small>{testPlan.guardrail}</small>
        </span>
      </div>
    </div>
  );
}

type CreativePreviewComposerProps = {
  backgroundAssets: PreviewBackgroundAsset[];
  backgroundCropsByLayout: PreviewLayoutState<PreviewPngNormalizedBox>;
  boxPreset: PreviewPngBoxPreset;
  compositionOverrides: PreviewPngCompositionOverrides;
  compositionOverridesByLayout: PreviewLayoutState<PreviewPngCompositionOverrides>;
  compositionGuide: PreviewCompositionGuide;
  backgroundFocus: PreviewBackgroundFocus;
  backgroundFit: PreviewBackgroundFit;
  brandLogoAssetId: string;
  copyBackingStyle: PreviewCopyBackingStyle;
  previewTemplateId: CreativePreviewTemplateId;
  selectedBackgroundAssetId: string;
  selectedLayoutId: PreviewLayoutPreset["id"];
  textPlacement: PreviewTextPlacementControl;
  textPlacementsByLayout: PreviewLayoutState<PreviewTextPlacementControl>;
  textStyle: PreviewTextStyle;
  onBackgroundFocusChange: (focus: PreviewBackgroundFocus) => void;
  onBackgroundCropChange: (
    layoutId: PreviewLayoutPreset["id"],
    crop: PreviewPngNormalizedBox,
  ) => void;
  onBackgroundCropReset: (layoutId: PreviewLayoutPreset["id"]) => void;
  onBackgroundFitChange: (fit: PreviewBackgroundFit) => void;
  onBrandLogoAssetChange: (assetId: string) => void;
  onBoxPresetChange: (preset: PreviewPngBoxPreset) => void;
  onCompositionGuideChange: (guide: PreviewCompositionGuide) => void;
  onCompositionOverridesChange: (overrides: PreviewPngCompositionOverrides) => void;
  onCompositionOverridesForLayoutChange: (
    layoutId: PreviewLayoutPreset["id"],
    overrides: PreviewPngCompositionOverrides,
  ) => void;
  onCopyBackingStyleChange: (style: PreviewCopyBackingStyle) => void;
  onPreviewTemplateChange: (templateId: CreativePreviewTemplateId) => void;
  onSelectBackgroundAsset: (assetId: string) => void;
  onSelectedLayoutChange: (layoutId: PreviewLayoutPreset["id"]) => void;
  onSelectedCompositionElementChange: (element: PreviewPngCompositionElement) => void;
  onTextPlacementChange: (placement: PreviewTextPlacementControl) => void;
  onTextPlacementForLayoutChange: (
    layoutId: PreviewLayoutPreset["id"],
    placement: PreviewTextPlacementControl,
  ) => void;
  onTextStyleChange: (style: PreviewTextStyle) => void;
  onAnalyzeComposition: (
    imageDataUrl: string,
    variant: CreativeVariant,
    target: { layoutId: "9:16" | "4:5" | "1:1" | "16:9"; placement: string },
  ) => Promise<DirectorCompositionAnalysis>;
  onMiraCompositionActionChange?: OnLayoutMiraCompositionActionChange;
  selectedCompositionElement: PreviewPngCompositionElement;
  variant: CreativeVariant | undefined;
};

function CreativePreviewComposer({
  backgroundAssets,
  backgroundCropsByLayout,
  boxPreset,
  compositionOverrides,
  compositionOverridesByLayout,
  compositionGuide,
  backgroundFocus,
  backgroundFit,
  brandLogoAssetId,
  copyBackingStyle,
  previewTemplateId,
  selectedBackgroundAssetId,
  selectedLayoutId,
  textPlacement,
  textPlacementsByLayout,
  textStyle,
  onBackgroundFocusChange,
  onBackgroundCropChange,
  onBackgroundCropReset,
  onBackgroundFitChange,
  onBrandLogoAssetChange,
  onBoxPresetChange,
  onCompositionGuideChange,
  onCompositionOverridesChange,
  onCompositionOverridesForLayoutChange,
  onCopyBackingStyleChange,
  onPreviewTemplateChange,
  onSelectBackgroundAsset,
  onSelectedLayoutChange,
  onSelectedCompositionElementChange,
  onTextPlacementChange,
  onTextPlacementForLayoutChange,
  onTextStyleChange,
  onAnalyzeComposition,
  onMiraCompositionActionChange,
  selectedCompositionElement,
  variant,
}: CreativePreviewComposerProps) {
  const [layoutAnalysis, setLayoutAnalysis] = useState<ImageLayoutAnalysis | null>(
    null,
  );
  const [miraVisionAnalyses, setMiraVisionAnalyses] =
    useState<PreviewLayoutState<DirectorCompositionAnalysis>>({});
  const [appliedMiraVisionLayouts, setAppliedMiraVisionLayouts] =
    useState<MiraVisionApplicationState>({});
  const [isAnalyzingComposition, setIsAnalyzingComposition] = useState(false);
  const [miraVisionError, setMiraVisionError] = useState("");
  const [compositionAnalysisMethod, setCompositionAnalysisMethod] = useState<
    "vision" | "local-fallback" | null
  >(null);
  const [isExportingPreview, setIsExportingPreview] = useState(false);
  const [exportError, setExportError] = useState("");
  const [previewRenders, setPreviewRenders] = useState<PreviewRenderState>({});
  const [isRenderingPreviews, setIsRenderingPreviews] = useState(false);
  const miraCompositionActionRef = useRef<LayoutMiraCompositionAction | null>(
    null,
  );
  const selectedBackground =
    backgroundAssets.find((asset) => asset.id === selectedBackgroundAssetId) ??
    backgroundAssets[0];
  const selectedBrandLogo = backgroundAssets.find(
    (asset) => asset.id === brandLogoAssetId,
  );
  const selectedBackgroundDataUrl = selectedBackground?.dataUrl;
  const selectedBackgroundId = selectedBackground?.id;
  const selectedLayout =
    PREVIEW_LAYOUTS.find((layout) => layout.id === selectedLayoutId) ??
    PREVIEW_LAYOUTS[0];
  const miraVisionAnalysis = miraVisionAnalyses[selectedLayout.id] ?? null;
  const selectedTemplate = getCreativePreviewTemplate(previewTemplateId);
  const selectedElementOverride =
    compositionOverrides[selectedCompositionElement] ?? {};
  const localCompositionProposal = createCompositionProposal(layoutAnalysis);
  const compositionProposal = miraVisionAnalysis
    ? createMiraVisionCompositionProposal(miraVisionAnalysis)
    : localCompositionProposal;
  const isMiraProposalApplied = Boolean(
    miraVisionAnalysis && appliedMiraVisionLayouts[selectedLayout.id],
  );
  const isPreviewingMiraProposal = Boolean(
    miraVisionAnalysis && !appliedMiraVisionLayouts[selectedLayout.id],
  );
  const preparedFormatCount = Object.keys(miraVisionAnalyses).length;
  const recommendedCopyPlacement = compositionProposal.recommendedPlacement;
  const proposalPreviewOverrides = isPreviewingMiraProposal
    ? applyProposalToCompositionOverrides(compositionOverrides, compositionProposal)
    : compositionOverrides;
  const proposalFocalInOutput =
    compositionProposal.source === "mira-vision"
      ? mapSourceBoxIntoCrop(
          compositionProposal.focalBox,
          compositionProposal.cropBox,
        )
      : undefined;

  function applyCompositionProposal(
    analyses: PreviewLayoutState<DirectorCompositionAnalysis> = miraVisionAnalyses,
  ): number {
    const preparedEntries = Object.entries(analyses).filter(
      (entry): entry is [string, DirectorCompositionAnalysis] => Boolean(entry[1]),
    );

    preparedEntries.forEach(([layoutId, analysis]) => {
      if (analysis) {
        const typedLayoutId = layoutId as PreviewLayoutPreset["id"];
        onBackgroundCropChange(
          typedLayoutId,
          analysis.cropBox,
        );
        onCompositionOverridesForLayoutChange(
          typedLayoutId,
          applyProposalToCompositionOverrides(
            compositionOverridesByLayout[typedLayoutId] ?? {},
            createMiraVisionCompositionProposal(analysis),
          ),
        );
        onTextPlacementForLayoutChange(
          typedLayoutId,
          analysis.recommendedPlacement,
        );
      }
    });
    setAppliedMiraVisionLayouts((current) => {
      const next = { ...current };

      preparedEntries.forEach(([layoutId]) => {
        next[layoutId as PreviewLayoutPreset["id"]] = true;
      });

      return next;
    });
    onSelectedCompositionElementChange("logo");
    onCompositionGuideChange("show");
    return preparedEntries.length;
  }

  async function handleAnalyzeWithMira(
    { apply = false }: { apply?: boolean } = {},
  ): Promise<LayoutMiraCompositionResult> {
    if (!selectedBackgroundDataUrl || !variant) {
      const message = "Choose source art before asking Mira to inspect composition.";
      setMiraVisionError(message);
      throw new Error(message);
    }

    setMiraVisionError("");
    setIsAnalyzingComposition(true);

    try {
      const compactImageDataUrl = await createCompactVisionImageDataUrl(
        selectedBackgroundDataUrl,
      );
      const analysis = await onAnalyzeComposition(compactImageDataUrl, variant, {
        layoutId: selectedLayout.id,
        placement: selectedLayout.placement,
      });
      const formatAnalyses = await createFormatCompositionAnalyses(
        analysis,
        true,
      );

      const analyses = Object.fromEntries(
        formatAnalyses,
      ) as PreviewLayoutState<DirectorCompositionAnalysis>;

      setMiraVisionAnalyses(analyses);
      setAppliedMiraVisionLayouts({});
      setCompositionAnalysisMethod("vision");
      onSelectedCompositionElementChange("headline");
      onCompositionGuideChange("show");
      const appliedFormatCount = apply ? applyCompositionProposal(analyses) : 0;

      return {
        appliedFormatCount,
        summary: apply
          ? `I inspected the selected source and applied editable crop and copy boxes for ${appliedFormatCount} format${appliedFormatCount === 1 ? "" : "s"}. The wide layout uses a face-and-upper-body framing when the full silhouette will not fit.`
          : "Mira prepared an editable crop and copy-box proposal for every format. Review it on the artboard, then apply it when you are ready.",
      };
    } catch (error) {
      try {
        const fallbackAnalysis = createLocalFallbackCompositionAnalysis(
          layoutAnalysis,
        );
        const formatAnalyses = await createFormatCompositionAnalyses(
          fallbackAnalysis,
          false,
        );
        const analyses = Object.fromEntries(
          formatAnalyses,
        ) as PreviewLayoutState<DirectorCompositionAnalysis>;
        const visionMessage =
          "Mira vision was unavailable, so GameFlow applied editable safe-area boxes using local image analysis.";

        setMiraVisionAnalyses(analyses);
        setAppliedMiraVisionLayouts({});
        setCompositionAnalysisMethod("local-fallback");
        setMiraVisionError(visionMessage);
        onSelectedCompositionElementChange("headline");
        onCompositionGuideChange("show");
        const appliedFormatCount = apply
          ? applyCompositionProposal(analyses)
          : 0;

        return {
          appliedFormatCount,
          summary: `${visionMessage} ${appliedFormatCount} format${appliedFormatCount === 1 ? " was" : "s were"} framed; start or reconnect the local vision model, then ask Mira to refine them for character-aware placement.`,
        };
      } catch {
        const message =
          error instanceof Error
            ? error.message
            : "Mira could not prepare this layout. Check the source image and local model, then try again.";
        setMiraVisionError(message);
        throw new Error(message);
      }
    } finally {
      setIsAnalyzingComposition(false);
    }
  }

  async function createFormatCompositionAnalyses(
    analysis: DirectorCompositionAnalysis,
    keepSelectedModelBoxes: boolean,
  ) {
    return Promise.all(
      PREVIEW_LAYOUTS.map(async (layout) => {
        const cropBox = await validateImageCropForTarget(
          selectedBackgroundDataUrl!,
          analysis.cropBox,
          analysis.subjectBox,
          getPreviewLayoutRenderSize(layout.id),
          analysis.focalBox,
        );

        return [
          layout.id,
          adaptMiraVisionAnalysisForLayout(
            analysis,
            cropBox,
            layout.id,
            keepSelectedModelBoxes && layout.id === selectedLayout.id,
          ),
        ] as const;
      }),
    );
  }

  miraCompositionActionRef.current = () =>
    handleAnalyzeWithMira({ apply: true });

  useEffect(() => {
    if (!onMiraCompositionActionChange) {
      return;
    }

    const action: LayoutMiraCompositionAction = () => {
      const currentAction = miraCompositionActionRef.current;

      if (!currentAction) {
        return Promise.reject(
          new Error("Mira's layout action is not ready yet. Try again in a moment."),
        );
      }

      return currentAction();
    };

    onMiraCompositionActionChange(action);

    return () => {
      onMiraCompositionActionChange(null);
    };
  }, [onMiraCompositionActionChange]);

  function useDefaultFormatFraming() {
    onBackgroundCropReset(selectedLayout.id);
    onCompositionOverridesChange({});
    onTextPlacementChange("auto");
    setMiraVisionAnalyses((current) => {
      const next = { ...current };
      delete next[selectedLayout.id];
      return next;
    });
    setAppliedMiraVisionLayouts((current) => {
      const next = { ...current };
      delete next[selectedLayout.id];
      return next;
    });
    setMiraVisionError("");
    setCompositionAnalysisMethod(null);
    onCompositionGuideChange("hide");
  }

  function applyPreviewTemplate(templateId: CreativePreviewTemplateId) {
    const template = getCreativePreviewTemplate(templateId);

    onPreviewTemplateChange(template.id);
    onBoxPresetChange(template.boxPreset);
    onCopyBackingStyleChange("none");
    onBackgroundFitChange(template.backgroundFit);
    onTextPlacementChange(template.textPlacement);
    onTextStyleChange(template.textStyle);
    onCompositionOverridesChange(template.compositionOverrides);
    onCompositionGuideChange("hide");
  }

  useEffect(() => {
    setMiraVisionError("");
  }, [selectedLayout.id]);

  useEffect(() => {
    let isCancelled = false;

    if (!selectedBackgroundDataUrl) {
      setLayoutAnalysis(null);
      setMiraVisionAnalyses({});
      setAppliedMiraVisionLayouts({});
      setMiraVisionError("");
      setCompositionAnalysisMethod(null);
      return;
    }

    setMiraVisionAnalyses({});
    setAppliedMiraVisionLayouts({});
    setMiraVisionError("");
    setCompositionAnalysisMethod(null);

    void analyzeImageDataUrlLayout(selectedBackgroundDataUrl)
      .then((analysis) => {
        if (isCancelled) {
          return;
        }

        setLayoutAnalysis(analysis);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setLayoutAnalysis(null);
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedBackgroundDataUrl, selectedBackgroundId]);

  useEffect(() => {
    let isCancelled = false;

    if (!variant) {
      setPreviewRenders({});
      return;
    }

    setIsRenderingPreviews(true);
    setExportError("");

    void Promise.all(
      PREVIEW_LAYOUTS.map(async (layout) => {
        const formatVisionAnalysis = miraVisionAnalyses[layout.id];
        const isPendingFormatProposal = Boolean(
          formatVisionAnalysis && !appliedMiraVisionLayouts[layout.id],
        );
        const committedOverrides = compositionOverridesByLayout[layout.id] ?? {};
        const layoutOverrides =
          isPendingFormatProposal && formatVisionAnalysis
            ? applyProposalToCompositionOverrides(
                committedOverrides,
                createMiraVisionCompositionProposal(formatVisionAnalysis),
              )
            : committedOverrides;
        const backgroundCrop = isPendingFormatProposal
          ? formatVisionAnalysis?.cropBox
          : backgroundCropsByLayout[layout.id];
        const dataUrl = await renderPreviewLayout({
          background: selectedBackground,
          backgroundCrop,
          backgroundFit,
          backgroundFocus,
          boxPreset,
          brandLogo: selectedBrandLogo,
          compositionOverrides: layoutOverrides,
          copyBackingStyle,
          layout,
          layoutAnalysis,
          textPlacement:
            isPendingFormatProposal && formatVisionAnalysis
              ? formatVisionAnalysis.recommendedPlacement
              : (textPlacementsByLayout[layout.id] ?? "auto"),
          textTone: formatVisionAnalysis?.textTone,
          textStyle,
          variant,
        });

        return [layout.id, dataUrl] as const;
      }),
    )
      .then((entries) => {
        if (isCancelled) {
          return;
        }

        setPreviewRenders(Object.fromEntries(entries) as PreviewRenderState);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        setPreviewRenders({});
        setExportError("The layout previews could not be rendered.");
      })
      .finally(() => {
        if (!isCancelled) {
          setIsRenderingPreviews(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [
    backgroundFit,
    backgroundFocus,
    backgroundCropsByLayout,
    appliedMiraVisionLayouts,
    boxPreset,
    selectedBrandLogo,
    compositionOverridesByLayout,
    copyBackingStyle,
    isPreviewingMiraProposal,
    layoutAnalysis,
    miraVisionAnalysis,
    miraVisionAnalyses,
    selectedBackground,
    selectedLayout.id,
    textPlacementsByLayout,
    textStyle,
    variant,
  ]);

  if (!variant) {
    return (
      <article className="variant-compare-empty">
        <div>
          <h3>No variant selected</h3>
          <p>Select a visible variant before opening layout previews.</p>
        </div>
      </article>
    );
  }

  const activeCompositionBoxes =
    compositionGuide === "show"
      ? createPreviewLayoutBoxes({
          boxPreset,
          compositionOverrides: proposalPreviewOverrides,
          layoutId: selectedLayout.id,
          placement: getPreviewTextPlacement(
            selectedLayout,
            layoutAnalysis,
            isPreviewingMiraProposal && compositionProposal.source === "mira-vision"
              ? compositionProposal.recommendedPlacement
              : textPlacement,
            variant,
          ),
          size: getPreviewLayoutRenderSize(selectedLayout.id),
        })
      : undefined;

  async function handleExportSelectedPreview() {
    if (!variant) {
      return;
    }

    const exportVariant = variant;

    setExportError("");
    setIsExportingPreview(true);

    try {
      const dataUrl =
        previewRenders[selectedLayout.id] ??
        (await renderPreviewLayout({
          background: selectedBackground,
          backgroundCrop: backgroundCropsByLayout[selectedLayout.id],
          backgroundFit,
          backgroundFocus,
          boxPreset,
          brandLogo: selectedBrandLogo,
          compositionOverrides,
          copyBackingStyle,
          layout: selectedLayout,
          layoutAnalysis,
          textPlacement: recommendedCopyPlacement,
          textStyle,
          variant: exportVariant,
        }));

      downloadDataUrlFile(
        dataUrl,
        createPreviewPngFileName(exportVariant, selectedLayout, previewTemplateId),
      );
    } catch {
      setExportError("The selected layout could not be exported as a PNG.");
    } finally {
      setIsExportingPreview(false);
    }
  }

  return (
    <section className="creative-preview-composer" aria-label="Creative layout previews">
      <div className="preview-composer-header">
        <div>
          <p className="eyebrow">Layout previews</p>
          <h3>{variant.name}</h3>
          <small>
            {variant.channel} / {variant.market} / {variant.angle}
          </small>
        </div>
        <div
          className={
            compositionGuide === "show"
              ? "preview-composer-controls edit-mode"
              : "preview-composer-controls preview-mode"
          }
        >
          <div className="preview-mode-toggle" aria-label="Layout preview mode">
            <button
              type="button"
              className={compositionGuide === "hide" ? "selected" : ""}
              onClick={() => onCompositionGuideChange("hide")}
            >
              Preview
            </button>
            <button
              type="button"
              className={compositionGuide === "show" ? "selected" : ""}
              onClick={() => onCompositionGuideChange("show")}
            >
              Edit boxes
            </button>
          </div>
          <label className="template-control">
            <span>Template</span>
            <select
              value={selectedTemplate.id}
              onChange={(event) =>
                applyPreviewTemplate(
                  event.currentTarget.value as CreativePreviewTemplateId,
                )
              }
            >
              {creativePreviewTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </label>
          <details className="layout-advanced-controls">
            <summary>Advanced controls</summary>
            <div>
          <label>
            <span>Background</span>
            <select
              value={selectedBackground?.id ?? ""}
              onChange={(event) => onSelectBackgroundAsset(event.currentTarget.value)}
            >
              {backgroundAssets.length ? (
                backgroundAssets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name}
                  </option>
                ))
              ) : (
                <option value="">Placeholder art</option>
              )}
            </select>
          </label>
          <label>
            <span>Logo</span>
            <select
              value={selectedBrandLogo?.id ?? ""}
              onChange={(event) => onBrandLogoAssetChange(event.currentTarget.value)}
            >
              <option value="">Placeholder logo</option>
              {backgroundAssets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Focus</span>
            <select
              value={backgroundFocus}
              onChange={(event) =>
                onBackgroundFocusChange(
                  event.currentTarget.value as PreviewBackgroundFocus,
                )
              }
            >
              <option value="auto">Auto</option>
              <option value="center">Center</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label>
            <span>Text</span>
            <select
              value={textPlacement}
              onChange={(event) =>
                onTextPlacementChange(
                  event.currentTarget.value as PreviewTextPlacementControl,
                )
              }
            >
              <option value="auto">Auto</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label>
            <span>Box</span>
            <select
              value={boxPreset}
              onChange={(event) =>
                onBoxPresetChange(event.currentTarget.value as PreviewPngBoxPreset)
              }
            >
              <option value="balanced">Balanced</option>
              <option value="bold-lower">Bold lower</option>
              <option value="compact-side">Compact side</option>
            </select>
          </label>
          <label className="guide-control">
            <span>Guide</span>
            <select
              value={compositionGuide}
              onChange={(event) =>
                onCompositionGuideChange(
                  event.currentTarget.value as PreviewCompositionGuide,
                )
              }
            >
              <option value="hide">Hide boxes</option>
              <option value="show">Show boxes</option>
            </select>
          </label>
          <label>
            <span>Element</span>
            <select
              value={selectedCompositionElement}
              onChange={(event) =>
                onSelectedCompositionElementChange(
                  event.currentTarget.value as PreviewPngCompositionElement,
                )
              }
            >
              {COMPOSITION_ELEMENTS.map((element) => (
                <option key={element.id} value={element.id}>
                  {element.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Horizontal</span>
            <select
              value={selectedElementOverride.horizontal ?? ""}
              onChange={(event) =>
                onCompositionOverridesChange(
                  setCompositionOverride(
                    compositionOverrides,
                    selectedCompositionElement,
                    {
                      box: undefined,
                      horizontal:
                        event.currentTarget.value === ""
                          ? undefined
                          : (event.currentTarget.value as PreviewPngElementHorizontal),
                    },
                  ),
                )
              }
            >
              <option value="">Auto</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label>
            <span>Vertical</span>
            <select
              value={selectedElementOverride.vertical ?? ""}
              onChange={(event) =>
                onCompositionOverridesChange(
                  setCompositionOverride(
                    compositionOverrides,
                    selectedCompositionElement,
                    {
                      box: undefined,
                      vertical:
                        event.currentTarget.value === ""
                          ? undefined
                          : (event.currentTarget.value as PreviewPngElementVertical),
                    },
                  ),
                )
              }
            >
              <option value="">Auto</option>
              <option value="top">Top</option>
              <option value="middle">Middle</option>
              <option value="bottom">Bottom</option>
            </select>
          </label>
          <label>
            <span>Size</span>
            <select
              value={selectedElementOverride.size ?? ""}
              onChange={(event) =>
                onCompositionOverridesChange(
                  setCompositionOverride(
                    compositionOverrides,
                    selectedCompositionElement,
                    {
                      box: undefined,
                      size:
                        event.currentTarget.value === ""
                          ? undefined
                          : (event.currentTarget.value as PreviewPngElementSize),
                    },
                  ),
                )
              }
            >
              <option value="">Auto</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </label>
          <label className="preview-toggle-control">
            <span>Visible</span>
            <input
              checked={selectedElementOverride.visible ?? true}
              type="checkbox"
              onChange={(event) =>
                onCompositionOverridesChange(
                  setCompositionOverride(
                    compositionOverrides,
                    selectedCompositionElement,
                    {
                      visible: event.currentTarget.checked,
                    },
                  ),
                )
              }
            />
          </label>
          <label>
            <span>Style</span>
            <select
              value={textStyle}
              onChange={(event) =>
                onTextStyleChange(event.currentTarget.value as PreviewTextStyle)
              }
            >
              <option value="clean">Clean UA</option>
              <option value="action">Action promo</option>
              <option value="fantasy">Fantasy premium</option>
            </select>
          </label>
          <label>
            <span>Fit</span>
            <select
              value={backgroundFit}
              onChange={(event) =>
                onBackgroundFitChange(event.currentTarget.value as PreviewBackgroundFit)
              }
            >
              <option value="cover">Cover frame</option>
              <option value="contain">Contain full image</option>
            </select>
          </label>
            </div>
          </details>
          <VariantScoreBadge score={scoreCreativeVariant(variant)} />
          <button
            className="primary-action compact"
            disabled={isExportingPreview}
            onClick={() => void handleExportSelectedPreview()}
          >
            <Download aria-hidden="true" />
            {isExportingPreview ? "Exporting" : "Export PNG"}
          </button>
        </div>
      </div>
      <div className="creative-preview-stage">
        <div className="layout-artboard">
          <CreativePreviewCard
            displayMode="featured"
            compositionBoxes={activeCompositionBoxes}
            layout={selectedLayout}
            previewDataUrl={previewRenders[selectedLayout.id]}
            isSelected
            isEditable={compositionGuide === "show"}
            selectedCompositionElement={selectedCompositionElement}
            statusLabel={
              isMiraProposalApplied
                ? compositionAnalysisMethod === "local-fallback"
                  ? "Safe layout applied"
                  : "Mira layout applied"
                : miraVisionAnalysis
                  ? "Mira layout proposal"
                  : backgroundCropsByLayout[selectedLayout.id]
                    ? "Custom crop"
                    : "Selected"
            }
            visionSubjectBox={
              compositionGuide === "show"
                ? proposalFocalInOutput
                : undefined
            }
            onSelectLayout={onSelectedLayoutChange}
            onMoveCompositionElement={(element, box) => {
              onCompositionOverridesChange(
                setCompositionOverride(compositionOverrides, element, {
                  box,
                  horizontal: undefined,
                  size: undefined,
                  vertical: undefined,
                }),
              );
            }}
            onSelectedCompositionElementChange={onSelectedCompositionElementChange}
          />
        </div>
        <aside className="layout-guidance" aria-label="Mira composition guidance">
          <section
            className="composition-proposal-card"
            aria-label="Mira composition proposal"
          >
            <div>
              <span>
                {compositionProposal.source === "mira-vision"
                  ? compositionAnalysisMethod === "local-fallback"
                    ? `Safe ${selectedLayout.id} fallback`
                    : `Mira ${selectedLayout.id} crop proposal`
                  : "Local layout suggestion"}
              </span>
              <strong>
                {formatPreviewControlLabel(recommendedCopyPlacement)}
                {" "}
                {compositionProposal.source === "mira-vision"
                  ? compositionAnalysisMethod === "local-fallback"
                    ? "safe-area framing"
                    : "character-aware crop"
                  : "safe area"}
              </strong>
              <p>{miraVisionError || exportError || compositionProposal.explanation}</p>
              <small>
                {compositionProposal.source === "mira-vision"
                  ? compositionAnalysisMethod === "local-fallback"
                    ? `Local image analysis · ${compositionProposal.confidence} confidence · ${compositionProposal.textTone} text`
                    : `Gemma vision · ${compositionProposal.confidence} confidence · ${compositionProposal.textTone} text`
                  : `Local analysis · ${compositionProposal.confidence} confidence · ${compositionProposal.textTone} text`}
              </small>
            </div>
            {compositionProposal.source === "mira-vision" && isMiraProposalApplied ? (
              <small className="proposal-preview-note">
                {compositionAnalysisMethod === "local-fallback"
                  ? "Safe fallback"
                  : "Mira"} framed {preparedFormatCount} format{preparedFormatCount === 1 ? "" : "s"}. Every crop and box remains editable on the artboard.
              </small>
            ) : null}
            <button
              className="secondary-action"
              type="button"
              disabled={isAnalyzingComposition}
              onClick={() => {
                void handleAnalyzeWithMira({ apply: true }).catch(() => undefined);
              }}
            >
              {isAnalyzingComposition
                ? "Mira is framing all formats…"
                : preparedFormatCount
                  ? "Refine all formats with Mira"
                  : "Frame all formats with Mira"}
            </button>
            {backgroundCropsByLayout[selectedLayout.id] ? (
              <button
                className="secondary-action"
                type="button"
                onClick={useDefaultFormatFraming}
              >
                Use default {selectedLayout.id} framing
              </button>
            ) : null}
            {isPreviewingMiraProposal ? (
              <small className="proposal-preview-note">
                Teal outline marks the hero focal area. Headline, CTA, logo, and meta boxes are previewed before you apply them.
              </small>
            ) : null}
            {isRenderingPreviews ? <small>Updating previews…</small> : null}
          </section>
        </aside>
      </div>
      <div className="layout-format-strip" aria-label="Choose layout ratio">
        {PREVIEW_LAYOUTS.map((layout) => (
          <CreativePreviewCard
            key={layout.id}
            displayMode="thumbnail"
            compositionBoxes={undefined}
            layout={layout}
            previewDataUrl={previewRenders[layout.id]}
            isSelected={layout.id === selectedLayout.id}
            isEditable={false}
            selectedCompositionElement={selectedCompositionElement}
            statusLabel={
              appliedMiraVisionLayouts[layout.id]
                ? compositionAnalysisMethod === "local-fallback"
                  ? "Safe layout"
                  : "Mira layout"
                : miraVisionAnalyses[layout.id]
                  ? "Proposal"
                  : backgroundCropsByLayout[layout.id]
                    ? "Custom crop"
                    : layout.id === selectedLayout.id
                      ? "Selected"
                      : layout.id
            }
            onSelectLayout={onSelectedLayoutChange}
            onMoveCompositionElement={(element, box) =>
              onCompositionOverridesChange(
                setCompositionOverride(compositionOverrides, element, {
                  box,
                  horizontal: undefined,
                  size: undefined,
                  vertical: undefined,
                }),
              )
            }
            onSelectedCompositionElementChange={onSelectedCompositionElementChange}
          />
        ))}
      </div>
    </section>
  );
}

function CreativePreviewCard({
  displayMode = "card",
  compositionBoxes,
  layout,
  previewDataUrl,
  isEditable,
  isSelected,
  selectedCompositionElement,
  statusLabel,
  visionSubjectBox,
  onMoveCompositionElement,
  onSelectLayout,
  onSelectedCompositionElementChange,
}: {
  displayMode?: "card" | "featured" | "thumbnail";
  compositionBoxes: PreviewPngLayoutBoxes | undefined;
  layout: PreviewLayoutPreset;
  previewDataUrl: string | undefined;
  isEditable: boolean;
  isSelected: boolean;
  selectedCompositionElement: PreviewPngCompositionElement;
  statusLabel?: string;
  visionSubjectBox?: PreviewPngNormalizedBox;
  onMoveCompositionElement: (
    element: PreviewPngCompositionElement,
    box: PreviewPngNormalizedBox,
  ) => void;
  onSelectLayout: (layoutId: PreviewLayoutPreset["id"]) => void;
  onSelectedCompositionElementChange: (element: PreviewPngCompositionElement) => void;
}) {
  function handlePreviewKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();
    onSelectLayout(layout.id);
  }

  const classNames = ["creative-preview-card"];

  if (isSelected) {
    classNames.push("selected-preview-card");
  }

  if (displayMode === "featured") {
    classNames.push("featured-preview-card");
  }

  if (displayMode === "thumbnail") {
    classNames.push("thumbnail-preview-card");
  }

  return (
    <article className={classNames.join(" ")}>
      <div className="creative-preview-card-header">
        <strong>{layout.name}</strong>
        <small>{statusLabel ?? (isSelected ? "Selected" : layout.id)}</small>
      </div>
      <div
        className={`ad-preview-frame ${layout.className} rendered-preview-frame`}
        role="button"
        style={{ aspectRatio: layout.aspectRatio }}
        tabIndex={0}
        onClick={() => onSelectLayout(layout.id)}
        onKeyDown={handlePreviewKeyDown}
      >
        {previewDataUrl ? (
          <img
            alt={`${layout.name} rendered preview`}
            className="ad-preview-rendered-image"
            src={previewDataUrl}
          />
        ) : (
          <div className="ad-preview-loading">Rendering preview</div>
        )}
        {compositionBoxes ? (
          <CompositionGuideOverlay
            boxes={compositionBoxes}
            isEditable={isEditable}
            layoutId={layout.id}
            selectedCompositionElement={selectedCompositionElement}
            onMoveCompositionElement={onMoveCompositionElement}
            onSelectedCompositionElementChange={onSelectedCompositionElementChange}
          />
        ) : null}
        {visionSubjectBox ? (
          <div
            className="mira-subject-box"
            style={toNormalizedBoxStyle(visionSubjectBox)}
          >
            <span>Hero focal area</span>
          </div>
        ) : null}
      </div>
      <small>{layout.placement}</small>
    </article>
  );
}

function applyProposalToCompositionOverrides(
  overrides: PreviewPngCompositionOverrides,
  proposal: CompositionProposal,
): PreviewPngCompositionOverrides {
  return setCompositionOverride(
    setCompositionOverride(
      setCompositionOverride(
        setCompositionOverride(overrides, "logo", {
          box: proposal.logoSafeBox,
        }),
        "headline",
        { box: proposal.headlineSafeBox },
      ),
      "cta",
      { box: proposal.ctaSafeBox },
    ),
    "meta",
    { box: proposal.metaSafeBox },
  );
}

function toNormalizedBoxStyle(
  box: PreviewPngNormalizedBox,
): CSSProperties {
  return {
    height: `${box.height * 100}%`,
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
  };
}

function setCompositionOverride(
  overrides: PreviewPngCompositionOverrides,
  element: PreviewPngCompositionElement,
  patch: Partial<PreviewPngCompositionOverrides[PreviewPngCompositionElement]>,
): PreviewPngCompositionOverrides {
  const current = overrides[element] ?? {};
  const next = { ...current, ...patch };

  (Object.keys(next) as Array<keyof typeof next>).forEach((key) => {
    if (next[key] === undefined) {
      delete next[key];
    }
  });

  return {
    ...overrides,
    [element]: next,
  };
}

function CompositionGuideOverlay({
  boxes,
  isEditable,
  layoutId,
  selectedCompositionElement,
  onMoveCompositionElement,
  onSelectedCompositionElementChange,
}: {
  boxes: PreviewPngLayoutBoxes;
  isEditable: boolean;
  layoutId: PreviewLayoutPreset["id"];
  selectedCompositionElement: PreviewPngCompositionElement;
  onMoveCompositionElement: (
    element: PreviewPngCompositionElement,
    box: PreviewPngNormalizedBox,
  ) => void;
  onSelectedCompositionElementChange: (element: PreviewPngCompositionElement) => void;
}) {
  const size = getPreviewLayoutRenderSize(layoutId);
  const guideBoxes: CompositionGuideItem[] = [];

  if (boxes.visibility.logo) {
    guideBoxes.push({
      box: getLogoCompositionGuideBox(boxes),
      className: "logo",
      element: "logo",
      label: "Logo",
    });
  }

  if (boxes.visibility.headline) {
    guideBoxes.push({
      box: boxes.headline,
      className: "headline",
      element: "headline",
      label: "Headline",
    });
  }

  if (boxes.visibility.subline) {
    guideBoxes.push({
      box: boxes.subline,
      className: "subline",
      element: "subline",
      label: "Subline",
    });
  }

  if (boxes.visibility.cta) {
    guideBoxes.push({
      box: boxes.cta,
      className: "cta",
      element: "cta",
      label: "CTA",
    });
  }

  if (boxes.visibility.meta) {
    guideBoxes.push({
      box: boxes.meta,
      className: "meta",
      element: "meta",
      label: "Meta",
    });
  }

  return (
    <div
      aria-hidden={!isEditable}
      className={
        isEditable
          ? "composition-guide-overlay editable"
          : "composition-guide-overlay"
      }
    >
      {guideBoxes.map(({ box, className, element, label }) => {
        const rect = toPreviewNormalizedBox(box, size);
        const isSelected = element === selectedCompositionElement;

        return (
          <button
            aria-label={`Move ${label} box`}
            className={
              isSelected
                ? `composition-guide-box ${className} selected`
                : `composition-guide-box ${className}`
            }
            disabled={!isEditable}
            key={element}
            style={{
              height: `${rect.height * 100}%`,
              left: `${rect.x * 100}%`,
              top: `${rect.y * 100}%`,
              width: `${rect.width * 100}%`,
            }}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSelectedCompositionElementChange(element);
            }}
            onPointerDown={(event) =>
              handleCompositionBoxPointerDown({
                box: rect,
                element,
                event,
                isEditable,
                mode: "move",
                onMoveCompositionElement,
                onSelectedCompositionElementChange,
              })
            }
          >
            <span>{label}</span>
            {isEditable ? (
              <>
                <i
                  aria-hidden="true"
                  className="composition-guide-handle top-left"
                  onPointerDown={(event) =>
                    handleCompositionBoxPointerDown({
                      box: rect,
                      element,
                      event,
                      isEditable,
                      mode: "resize-top-left",
                      onMoveCompositionElement,
                      onSelectedCompositionElementChange,
                    })
                  }
                />
                <i
                  aria-hidden="true"
                  className="composition-guide-handle top-right"
                  onPointerDown={(event) =>
                    handleCompositionBoxPointerDown({
                      box: rect,
                      element,
                      event,
                      isEditable,
                      mode: "resize-top-right",
                      onMoveCompositionElement,
                      onSelectedCompositionElementChange,
                    })
                  }
                />
                <i
                  aria-hidden="true"
                  className="composition-guide-handle bottom-left"
                  onPointerDown={(event) =>
                    handleCompositionBoxPointerDown({
                      box: rect,
                      element,
                      event,
                      isEditable,
                      mode: "resize-bottom-left",
                      onMoveCompositionElement,
                      onSelectedCompositionElementChange,
                    })
                  }
                />
                <i
                  aria-hidden="true"
                  className="composition-guide-handle bottom-right"
                  onPointerDown={(event) =>
                    handleCompositionBoxPointerDown({
                      box: rect,
                      element,
                      event,
                      isEditable,
                      mode: "resize-bottom-right",
                      onMoveCompositionElement,
                      onSelectedCompositionElementChange,
                    })
                  }
                />
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

type CompositionGuideItem = {
  box: PreviewPngLayoutBox | PreviewPngTextBox;
  className: string;
  element: PreviewPngCompositionElement;
  label: string;
};

function handleCompositionBoxPointerDown({
  box,
  element,
  event,
  isEditable,
  mode,
  onMoveCompositionElement,
  onSelectedCompositionElementChange,
}: {
  box: PreviewPngNormalizedBox;
  element: PreviewPngCompositionElement;
  event: ReactPointerEvent<HTMLElement>;
  isEditable: boolean;
  mode: CompositionBoxDragMode;
  onMoveCompositionElement: (
    element: PreviewPngCompositionElement,
    box: PreviewPngNormalizedBox,
  ) => void;
  onSelectedCompositionElementChange: (element: PreviewPngCompositionElement) => void;
}) {
  if (!isEditable) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  onSelectedCompositionElementChange(element);

  const target = event.currentTarget.closest(".composition-guide-box");

  if (!(target instanceof HTMLElement)) {
    return;
  }

  const frame = target.closest(".ad-preview-frame");

  if (!(frame instanceof HTMLElement)) {
    return;
  }

  const frameRect = frame.getBoundingClientRect();
  const startClientX = event.clientX;
  const startClientY = event.clientY;
  let nextBox = box;

  const updateBox = (clientX: number, clientY: number) => {
    const deltaX = (clientX - startClientX) / frameRect.width;
    const deltaY = (clientY - startClientY) / frameRect.height;

    nextBox = getNextCompositionBox(box, deltaX, deltaY, mode);

    target.style.left = `${nextBox.x * 100}%`;
    target.style.top = `${nextBox.y * 100}%`;
    target.style.width = `${nextBox.width * 100}%`;
    target.style.height = `${nextBox.height * 100}%`;
  };

  const handlePointerMove = (moveEvent: PointerEvent) => {
    moveEvent.preventDefault();
    updateBox(moveEvent.clientX, moveEvent.clientY);
  };

  const handlePointerUp = (upEvent: PointerEvent) => {
    upEvent.preventDefault();
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    onMoveCompositionElement(element, nextBox);
  };

  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp, { once: true });
}

type CompositionBoxDragMode =
  | "move"
  | "resize-bottom-left"
  | "resize-bottom-right"
  | "resize-top-left"
  | "resize-top-right";

function getNextCompositionBox(
  box: PreviewPngNormalizedBox,
  deltaX: number,
  deltaY: number,
  mode: CompositionBoxDragMode,
): PreviewPngNormalizedBox {
  if (mode === "move") {
    return clampPreviewNormalizedBox({
      ...box,
      x: box.x + deltaX,
      y: box.y + deltaY,
    });
  }

  const minSize = 0.035;
  let nextX = box.x;
  let nextY = box.y;
  let nextWidth = box.width;
  let nextHeight = box.height;

  if (mode === "resize-top-left" || mode === "resize-bottom-left") {
    const right = box.x + box.width;
    nextX = clampNormalizedValue(box.x + deltaX, 0, right - minSize);
    nextWidth = right - nextX;
  }

  if (mode === "resize-top-right" || mode === "resize-bottom-right") {
    nextWidth = clampNormalizedValue(box.width + deltaX, minSize, 1 - box.x);
  }

  if (mode === "resize-top-left" || mode === "resize-top-right") {
    const bottom = box.y + box.height;
    nextY = clampNormalizedValue(box.y + deltaY, 0, bottom - minSize);
    nextHeight = bottom - nextY;
  }

  if (mode === "resize-bottom-left" || mode === "resize-bottom-right") {
    nextHeight = clampNormalizedValue(box.height + deltaY, minSize, 1 - box.y);
  }

  return clampPreviewNormalizedBox({
    height: nextHeight,
    width: nextWidth,
    x: nextX,
    y: nextY,
  });
}

function getLogoCompositionGuideBox(boxes: PreviewPngLayoutBoxes): PreviewPngLayoutBox {
  const logoTextLeft = getTextBoxLeft(boxes.logoText);
  const left = Math.min(boxes.logoMark.x, logoTextLeft);
  const top = Math.min(boxes.logoMark.y, boxes.logoText.y);
  const right = Math.max(
    boxes.logoMark.x + boxes.logoMark.width,
    logoTextLeft + boxes.logoText.width,
  );
  const bottom = Math.max(
    boxes.logoMark.y + boxes.logoMark.height,
    boxes.logoText.y + boxes.logoText.height,
  );

  return {
    height: bottom - top,
    width: right - left,
    x: left,
    y: top,
  };
}

function getTextBoxLeft(box: PreviewPngTextBox): number {
  if (box.align === "center") {
    return box.x - box.width / 2;
  }

  if (box.align === "right") {
    return box.x - box.width;
  }

  return box.x;
}

function clampPreviewNormalizedBox(
  box: PreviewPngNormalizedBox,
): PreviewPngNormalizedBox {
  const width = clampNormalizedValue(box.width, 0.01);
  const height = clampNormalizedValue(box.height, 0.01);

  return {
    height,
    width,
    x: clampNormalizedValue(box.x, 0, 1 - width),
    y: clampNormalizedValue(box.y, 0, 1 - height),
  };
}

function clampNormalizedValue(value: number, min: number, max = 1): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

async function renderPreviewLayout({
  background,
  backgroundCrop,
  backgroundFit,
  backgroundFocus,
  boxPreset,
  brandLogo,
  compositionOverrides,
  copyBackingStyle,
  layout,
  layoutAnalysis,
  textPlacement,
  textTone,
  textStyle,
  variant,
}: {
  background: PreviewBackgroundAsset | undefined;
  backgroundCrop?: PreviewPngNormalizedBox;
  backgroundFit: PreviewBackgroundFit;
  backgroundFocus: PreviewBackgroundFocus;
  boxPreset: PreviewPngBoxPreset;
  brandLogo: PreviewBackgroundAsset | undefined;
  compositionOverrides: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewCopyBackingStyle;
  layout: PreviewLayoutPreset;
  layoutAnalysis: ImageLayoutAnalysis | null;
  textPlacement: PreviewTextPlacementControl;
  textTone?: ImageTextTone;
  textStyle: PreviewTextStyle;
  variant: CreativeVariant;
}): Promise<string> {
  const placement = getPreviewTextPlacement(
    layout,
    layoutAnalysis,
    textPlacement,
    variant,
  );
  const imageFocus = getPreviewImageFocus(layout, backgroundFocus, layoutAnalysis);

  return exportCreativePreviewPng({
    background: background
      ? {
          dataUrl: background.dataUrl,
        }
      : undefined,
    backgroundCrop,
    backgroundFit,
    brandLogo: brandLogo
      ? {
          dataUrl: brandLogo.dataUrl,
        }
      : undefined,
    boxPreset,
    compositionOverrides,
    copyBackingStyle,
    copy: {
      channel: variant.channel,
      cta: variant.cta,
      eyebrow: getPreviewEyebrow(variant),
      headline: getPreviewHeadline(variant),
      market: variant.market,
      subline: getPreviewSubline(variant),
    },
    imageFocus,
    layout,
    textPlacement: placement,
    textStyle,
    textTone: textTone ?? layoutAnalysis?.textTone ?? "light",
  });
}

function getPreviewTextPlacement(
  layout: PreviewLayoutPreset,
  layoutAnalysis: ImageLayoutAnalysis | null,
  textPlacement: PreviewTextPlacementControl,
  variant?: CreativeVariant,
): ImageTextPlacement {
  if (textPlacement !== "auto") {
    return textPlacement;
  }

  const templatePlacement = variant
    ? getTemplateTextPlacement(layout, variant.layoutTemplate)
    : undefined;

  if (templatePlacement) {
    return templatePlacement;
  }

  const recommendedPlacement = layoutAnalysis?.recommendedPlacement ?? "bottom";

  if (layout.id === "9:16" && recommendedPlacement !== "top") {
    return "bottom";
  }

  return recommendedPlacement;
}

function getTemplateTextPlacement(
  layout: PreviewLayoutPreset,
  template: CreativeVariant["layoutTemplate"],
): ImageTextPlacement | undefined {
  if (!template) {
    return undefined;
  }

  if (template === "copy-left") {
    return "left";
  }

  if (template === "copy-right") {
    return "right";
  }

  if (template === "hero-bottom" && layout.id !== "9:16") {
    return "right";
  }

  return "bottom";
}

function formatPreviewControlLabel(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

function getPreviewImageFocus(
  layout: PreviewLayoutPreset,
  backgroundFocus: PreviewBackgroundFocus,
  layoutAnalysis: ImageLayoutAnalysis | null,
): string {
  if (backgroundFocus !== "auto") {
    return getObjectPosition(backgroundFocus);
  }

  if (layout.id === "9:16") {
    return "50% 45%";
  }

  const recommendedPlacement = layoutAnalysis?.recommendedPlacement;

  if (recommendedPlacement === "left") {
    return "70% 50%";
  }

  if (recommendedPlacement === "right") {
    return "30% 50%";
  }

  if (recommendedPlacement === "top") {
    return "50% 68%";
  }

  return "50% 42%";
}

function getObjectPosition(backgroundFocus: Exclude<PreviewBackgroundFocus, "auto">): string {
  const positions: Record<Exclude<PreviewBackgroundFocus, "auto">, string> = {
    center: "50% 50%",
    top: "50% 18%",
    bottom: "50% 82%",
    left: "18% 50%",
    right: "82% 50%",
  };

  return positions[backgroundFocus];
}

function getPreviewHeadline(variant: CreativeVariant): string {
  return shortenPreviewHeadline(
    variant.overlayHeadline ?? variant.onScreenText[0] ?? variant.hook,
  );
}

function getPreviewEyebrow(variant: CreativeVariant): string {
  return variant.overlayEyebrow ?? variant.onScreenText[1] ?? variant.angle;
}

function getPreviewSubline(variant: CreativeVariant): string {
  return shortenPreviewText(
    variant.overlaySubline ?? variant.angle,
    42,
  );
}

function createPreviewPngFileName(
  variant: CreativeVariant,
  layout: PreviewLayoutPreset,
  templateId: CreativePreviewTemplateId,
): string {
  return `${sanitizeFileName(variant.name)}-${layout.id.replace(":", "x")}-${templateId}.png`;
}

function createExportFileSet(
  asset: AssetRecord,
  selectedVariant?: CreativeVariant,
  layout?: PreviewLayoutPreset,
  templateId?: CreativePreviewTemplateId,
): ExportFileSet {
  const baseName = `gameflow-test-pack-${sanitizeFileName(asset.name)}-v${asset.version}`;

  return {
    campaignPdfFileName: createCampaignHandoffPdfFileName(asset.name),
    markdownFileName: `${baseName}-campaign-review.md`,
    jsonFileName: `${baseName}-variants.json`,
    previewPngFileName:
      selectedVariant && layout && templateId
        ? `${baseName}-${sanitizeFileName(selectedVariant.channel)}-${sanitizeFileName(selectedVariant.market)}-${layout.id.replace(":", "x")}-${templateId}.png`
        : undefined,
  };
}

function createExportPackageManifest({
  asset,
  exportFileSet,
  previewHandoff,
  selectedVariant,
  variants,
}: {
  asset: AssetRecord;
  exportFileSet: ExportFileSet;
  previewHandoff: PreviewHandoffSettings | undefined;
  selectedVariant: CreativeVariant | undefined;
  variants: CreativeVariant[];
}) {
  return {
    format: "gameflow.ab-test-handoff.v1",
    purpose:
      "A/B-ready creative variant handoff for UA and marketing review before live media testing.",
    packageName: asset.name,
    exportedVariantCount: variants.length,
    selectedPreview: selectedVariant
      ? {
          variantKey: getVariantKey(selectedVariant),
          variantName: selectedVariant.name,
          channel: selectedVariant.channel,
          market: selectedVariant.market,
          layout: previewHandoff?.selectedLayout,
          template: previewHandoff?.template,
        }
      : undefined,
    files: [
      {
        fileName: exportFileSet.campaignPdfFileName,
        mediaType: "application/pdf",
        purpose:
          "Presentation-ready approved creative handoffs with embedded layout previews.",
      },
      {
        fileName: exportFileSet.markdownFileName,
        mediaType: "text/markdown",
        purpose:
          "Human-readable Mira review, A/B plan, campaign brief, and production notes.",
      },
      {
        fileName: exportFileSet.jsonFileName,
        mediaType: "application/json",
        purpose:
          "Structured variants, scores, compliance, shortlist, preview settings, and provenance.",
      },
      ...(exportFileSet.previewPngFileName
        ? [
            {
              fileName: exportFileSet.previewPngFileName,
              mediaType: "image/png",
              purpose:
                "Selected layout preview for quick creative review and presentation.",
            },
          ]
        : []),
    ],
    nextUse:
      "Review the final cells, validate localization, then upload selected PNGs and metadata into the A/B test setup.",
  };
}

function sanitizeFileName(value: string): string {
  return value
    .trim()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function shortenPreviewText(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value;
}

function shortenPreviewHeadline(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const conciseHeadline = words.slice(0, 7).join(" ");

  return shortenPreviewText(conciseHeadline, 34);
}

function VariantScoreBadge({ score }: { score: CreativeVariantScore }) {
  return (
    <span className={`variant-score-badge ${getScoreClassName(score)}`}>
      {score.total}/{score.maxScore}
    </span>
  );
}

function VariantScoreCard({ score }: { score: CreativeVariantScore }) {
  const scorePercent = getScorePercent(score);

  return (
    <section className="variant-score-card" aria-label="Variant scorecard">
      <div className="variant-score-summary">
        <div
          className="variant-score-ring"
          style={{ "--score-percent": `${scorePercent}%` } as CSSProperties}
        >
          <strong>{scorePercent}%</strong>
          <small>Overall score</small>
        </div>
        <div className="variant-score-copy">
          <h4>Evaluation summary</h4>
          <span className={`variant-score-badge ${getScoreClassName(score)}`}>
            {score.label === "Strong" ? "Strong candidate" : score.label}
          </span>
        </div>
      </div>
      <p>{score.rationale}</p>
      <div className="variant-score-dimensions">
        {score.dimensions.map((dimension) => (
          <div key={dimension.id}>
            <span>
              <strong>{dimension.label}</strong>
              <small>
                {dimension.score}/{dimension.maxScore}
              </small>
            </span>
            <meter
              min={0}
              max={dimension.maxScore}
              value={dimension.score}
              aria-label={`${dimension.label} score`}
            />
            <small>{dimension.note}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function VariantComplianceCard({
  report,
}: {
  report: CreativeVariantComplianceReport;
}) {
  return (
    <section className="variant-score-card" aria-label="Brief compliance report">
      <div className="variant-score-summary">
        <div>
          <h4>Brief compliance</h4>
          <strong>
            {report.passed}/{report.total}
          </strong>
        </div>
        <span className={`compliance-badge ${getComplianceClassName(report)}`}>
          {report.label}
        </span>
      </div>
      <div className="variant-score-dimensions compliance-checks">
        {report.checks.map((check) => (
          <div key={check.id}>
            <span>
              <strong>{check.label}</strong>
              <small className={getComplianceClassName(check)}>
                {check.status}
              </small>
            </span>
            <small>{check.note}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function getScoreClassName(score: CreativeVariantScore): string {
  if (score.label === "Strong") {
    return "strong";
  }

  if (score.label === "Needs review") {
    return "review";
  }

  return "weak";
}

function getScorePercent(score: CreativeVariantScore): number {
  return Math.round((score.total / score.maxScore) * 100);
}

function getReviewVariantTitle(variant: CreativeVariant): string {
  const normalizedName = variant.name.replace(/^.*Variant\s+\d+:\s*/i, "").trim();
  return normalizedName || variant.angle || variant.name;
}

function getComplianceClassName(
  value:
    | CreativeVariantComplianceReport
    | CreativeVariantComplianceReport["checks"][number],
): string {
  if ("label" in value && value.label === "Ready") {
    return "pass";
  }

  if ("label" in value && value.label === "Blocked") {
    return "fail";
  }

  if ("status" in value) {
    return value.status;
  }

  return "warn";
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}

function getVariantPackVariants(
  variantPack: AssetRecord | undefined,
): CreativeVariant[] {
  const variants = variantPack?.metadata.variants;

  return Array.isArray(variants) ? (variants as CreativeVariant[]) : [];
}

function formatCellMarker(cellId: string | undefined): string {
  return cellId?.replace(/^cell\s*/i, "").trim() || "–";
}

function getShortlistedVariantKeys(variantPack: AssetRecord | undefined): string[] {
  const keys = variantPack?.metadata.shortlistedVariantKeys;

  if (!Array.isArray(keys) || !variantPack) {
    return [];
  }

  const variantKeys = new Set(getVariantPackVariants(variantPack).map(getVariantKey));

  return [...new Set(keys.filter((key): key is string => typeof key === "string"))]
    .filter((key) => variantKeys.has(key));
}

function getMiraCampaignReview(
  variantPack: AssetRecord | undefined,
): MiraCampaignReviewMetadata | undefined {
  const review = variantPack?.metadata.miraCampaignReview;

  if (!isRecord(review)) {
    return undefined;
  }

  const source = review.source === "ai" ? "ai" : "rules";
  const scope = review.scope === "all-variants" ? "all-variants" : "compare-set";
  const selectedVariantKeys = Array.isArray(review.selectedVariantKeys)
    ? review.selectedVariantKeys.filter((key) => typeof key === "string")
    : [];
  const reviewedVariantKeys = Array.isArray(review.reviewedVariantKeys)
    ? review.reviewedVariantKeys.filter((key) => typeof key === "string")
    : undefined;
  const decisions = Array.isArray(review.decisions)
    ? review.decisions
        .filter((decision): decision is Record<string, unknown> =>
          isRecord(decision),
        )
        .map((decision) => ({
          variantKey: String(decision.variantKey ?? ""),
          recommendation: String(decision.recommendation ?? "review"),
          reason: String(decision.reason ?? "No reason stored."),
          risk: typeof decision.risk === "string" ? decision.risk : undefined,
          metric: typeof decision.metric === "string" ? decision.metric : undefined,
          nextAction: String(
            decision.nextAction ??
              "Prepare the selected layout preview and validate localization.",
          ),
          productionNote:
            typeof decision.productionNote === "string"
              ? decision.productionNote
              : undefined,
        }))
        .filter((decision) => decision.variantKey.length > 0)
    : [];

  return {
    scope,
    source,
    summary: String(review.summary ?? "Mira review metadata is incomplete."),
    selectedVariantKeys,
    reviewedVariantKeys,
    reviewedVariantCount:
      typeof review.reviewedVariantCount === "number"
        ? review.reviewedVariantCount
        : selectedVariantKeys.length,
    decisions,
    fallbackReason:
      typeof review.fallbackReason === "string" ? review.fallbackReason : undefined,
    model: typeof review.model === "string" ? review.model : undefined,
    createdAt: typeof review.createdAt === "string" ? review.createdAt : undefined,
  };
}

function getVariantChannels(variants: CreativeVariant[]): string[] {
  return [...new Set(variants.map((variant) => variant.channel))];
}

function getVariantMarkets(variants: CreativeVariant[]): string[] {
  return [...new Set(variants.map((variant) => variant.market))];
}

function getPreviewLayoutById(
  layoutId: PreviewLayoutPreset["id"],
): PreviewLayoutPreset {
  return PREVIEW_LAYOUTS.find((layout) => layout.id === layoutId) ?? PREVIEW_LAYOUTS[0];
}

function createPreviewHandoffSettings({
  backgroundAsset,
  backgroundCrop,
  backgroundFit,
  backgroundFocus,
  boxPreset,
  compositionOverrides,
  copyBackingStyle,
  logoAsset,
  layout,
  template,
  textPlacement,
  textStyle,
  variant,
}: {
  backgroundAsset: PreviewBackgroundAsset | undefined;
  backgroundCrop: PreviewPngNormalizedBox | undefined;
  backgroundFit: PreviewBackgroundFit;
  backgroundFocus: PreviewBackgroundFocus;
  boxPreset: PreviewPngBoxPreset;
  compositionOverrides: PreviewPngCompositionOverrides;
  copyBackingStyle: PreviewCopyBackingStyle;
  logoAsset: PreviewBackgroundAsset | undefined;
  layout: PreviewLayoutPreset;
  template: ReturnType<typeof getCreativePreviewTemplate>;
  textPlacement: PreviewTextPlacementControl;
  textStyle: PreviewTextStyle;
  variant: CreativeVariant;
}): PreviewHandoffSettings {
  return {
    renderer: "gameflow.canvas-preview.v1",
    selectedVariant: {
      key: getVariantKey(variant),
      name: variant.name,
      channel: variant.channel,
      market: variant.market,
      angle: variant.angle,
    },
    selectedLayout: {
      id: layout.id,
      name: layout.name,
      placement: layout.placement,
      aspectRatio: layout.aspectRatio,
    },
    template: {
      id: template.id,
      name: template.name,
      description: template.description,
    },
    background: {
      assetId: backgroundAsset?.id,
      assetName: backgroundAsset?.name,
      crop: backgroundCrop,
      fit: backgroundFit,
      focus: backgroundFocus,
    },
    brand: {
      logoAssetId: logoAsset?.id,
      logoAssetName: logoAsset?.name,
    },
    typography: {
      textStyle,
      textPlacement,
    },
    composition: {
      boxPreset,
      copyBackingStyle,
      overrides: COMPOSITION_ELEMENTS.flatMap(({ id }) => {
        const override = compositionOverrides[id];

        return override ? [{ element: id, ...override }] : [];
      }),
    },
  };
}

function getPreviewBackgroundAssets(
  workspace: ProjectWorkspace,
): PreviewBackgroundAsset[] {
  const projectAssets = workspace.project?.assets ?? [];
  const backgroundAssets = projectAssets
    .filter(isImageAsset)
    .map((asset) => ({
      id: asset.id,
      name: asset.name,
      dataUrl: workspace.getPreviewDataUrl(asset),
      isSelected: workspace.selectedAsset?.id === asset.id,
    }))
    .filter(
      (
        asset,
      ): asset is PreviewBackgroundAsset & {
        isSelected: boolean;
      } => Boolean(asset.dataUrl),
    );

  return backgroundAssets
    .sort((left, right) => Number(right.isSelected) - Number(left.isSelected))
    .map((asset) => ({
      id: asset.id,
      name: asset.name,
      dataUrl: asset.dataUrl,
    }));
}

function copyVariantPack(
  asset: AssetRecord | undefined,
  variants: CreativeVariant[],
  exportMode: VariantExportMode,
  exportScopeLabel: string,
  previewHandoff: PreviewHandoffSettings | undefined,
) {
  if (!asset || !navigator.clipboard) {
    return;
  }

  void navigator.clipboard.writeText(
    renderVariantMarkdown(
      asset,
      variants,
      exportMode,
      exportScopeLabel,
      previewHandoff,
      createExportFileSet(asset),
    ),
  );
}

function exportVariantPackJson(
  workspace: ProjectWorkspace,
  variants: CreativeVariant[],
  exportMode: VariantExportMode,
  exportScopeLabel: string,
  shortlistedVariantKeys: string[],
  previewHandoff: PreviewHandoffSettings | undefined,
) {
  const asset = workspace.selectedVariantPack;

  if (!asset) {
    return;
  }

  const markdown = renderVariantMarkdown(
    asset,
    variants,
    exportMode,
    exportScopeLabel,
    previewHandoff,
    createExportFileSet(asset),
  );
  const payload = createVariantPackJsonPayload({
    asset,
    exportFileSet: createExportFileSet(asset),
    markdown,
    previewHandoff,
    selectedVariant: variants[0],
    shortlistedVariantKeys,
    variants,
    workspace,
  });

  downloadTextFile(
    JSON.stringify(payload, null, 2),
    createExportFileSet(asset).jsonFileName,
    "application/json;charset=utf-8",
  );
}

function createVariantPackJsonPayload({
  asset,
  exportFileSet,
  markdown,
  previewHandoff,
  selectedVariant,
  shortlistedVariantKeys,
  variants,
  workspace,
}: {
  asset: AssetRecord;
  exportFileSet: ExportFileSet;
  markdown: string;
  previewHandoff: PreviewHandoffSettings | undefined;
  selectedVariant: CreativeVariant | undefined;
  shortlistedVariantKeys: string[];
  variants: CreativeVariant[];
  workspace: ProjectWorkspace;
}) {
  const provenance = workspace.project?.provenance.find(
    (record) => record.id === asset.provenanceId,
  );

  const payload = createVariantPackExportPayload(asset, provenance, new Date(), {
    variants: variants.map((variant) => ({
      ...variant,
      score: scoreCreativeVariant(variant),
    })),
    markdown,
    previewHandoff,
    shortlistedVariantKeys,
    testPlan: createCreativeVariantTestPlan(variants),
  });

  return {
    ...payload,
    exportPackage: createExportPackageManifest({
      asset,
      exportFileSet,
      previewHandoff,
      selectedVariant,
      variants,
    }),
    miraReview: getMiraCampaignReview(asset),
  };
}

async function analyzePreviewBackgroundForExport(
  backgroundAsset: PreviewBackgroundAsset,
): Promise<ImageLayoutAnalysis | null> {
  try {
    return await analyzeImageDataUrlLayout(backgroundAsset.dataUrl);
  } catch {
    return null;
  }
}

type VariantExportMode = VariantResultsMode;

function renderVariantMarkdown(
  asset: AssetRecord,
  variants: CreativeVariant[],
  exportMode: VariantExportMode,
  exportScopeLabel: string,
  previewHandoff?: PreviewHandoffSettings,
  exportFileSet: ExportFileSet = createExportFileSet(asset),
): string {
  const testPlan = createCreativeVariantTestPlan(variants);
  const testPlanSection = variants.length
    ? renderTestPlanMarkdown(testPlan)
    : "## A/B Test Plan\n\nShortlist variants before creating a test plan.";
  const exportModeLabel =
    exportMode === "compare"
      ? "Shortlisted compare"
      : exportMode === "preview"
        ? "Layout preview selection"
        : "Current review filters";

  const sections = variants.map(
    (variant) => renderVariantProductionBrief(variant, testPlan, asset),
  );

  return `# GameFlow AI A/B Test Pack

Pack: ${asset.name}

Export mode: ${exportModeLabel}

Export scope: ${exportScopeLabel}

Variant count: ${variants.length}

Generated files:
- ${exportFileSet.markdownFileName} - human-readable campaign review and production brief
- ${exportFileSet.jsonFileName} - structured variants, scores, compliance, and provenance
${exportFileSet.previewPngFileName ? `- ${exportFileSet.previewPngFileName} - selected layout preview PNG\n` : ""}

## Executive Summary

This pack turns a winning game marketing theme into channel- and market-ready creative variants for first-pass A/B testing. The plan is generated before live media spend, so scores and rankings are pre-test readiness signals rather than real performance results.

${renderExportManifestMarkdown(exportFileSet)}

${renderHandoffReadinessMarkdown(asset, variants, testPlan)}

${renderCampaignBriefMarkdown(asset)}

${renderPreviewHandoffMarkdown(previewHandoff)}

${testPlanSection}

## Production Briefs

${sections.join("\n")}`;
}

function renderCampaignBriefMarkdown(asset: AssetRecord): string {
  const metadata = asset.metadata;

  return `## Campaign Brief

| Field | Value |
| --- | --- |
| Winning theme | ${formatMarkdownValue(metadata.winningTheme)} |
| Game genre | ${formatMarkdownValue(metadata.gameGenre)} |
| Brand rules | ${formatMarkdownValue(metadata.brandGuidelines)} |
| Baseline notes | ${formatMarkdownValue(metadata.baselineCreativeNotes)} |
| Channels | ${formatMarkdownValue(metadata.channels ?? metadata.channel)} |
| Markets | ${formatMarkdownValue(metadata.markets ?? metadata.market)} |
| Locale | ${formatMarkdownValue(metadata.locale)} |
| Seasonal moment | ${formatMarkdownValue(metadata.seasonalMoment)} |
| Player motivation | ${formatMarkdownValue(metadata.playerMotivation)} |
| Tone | ${formatMarkdownValue(metadata.tone)} |`;
}

function renderExportManifestMarkdown(exportFileSet: ExportFileSet): string {
  return `## Export Manifest

| File | Use |
| --- | --- |
| ${formatMarkdownValue(exportFileSet.markdownFileName)} | Readable campaign review, A/B test plan, and production brief |
| ${formatMarkdownValue(exportFileSet.jsonFileName)} | Structured data for tools, automation, and audit trail |
${exportFileSet.previewPngFileName ? `| ${formatMarkdownValue(exportFileSet.previewPngFileName)} | Selected PNG preview for creative review and presentation |` : "| Preview PNG | Not included in this export |"}

Recommended handoff flow: review Mira's final picks, validate localized copy, inspect the PNG preview, then set up the selected cells in the ad platform test.`;
}

function renderPreviewHandoffMarkdown(
  previewHandoff: PreviewHandoffSettings | undefined,
): string {
  if (!previewHandoff) {
    return `## Preview Handoff

No layout preview was selected for this export.`;
  }

  const overrideRows = previewHandoff.composition.overrides
    .map((override) => {
      const box = override.box
        ? `${formatNumber(override.box.x)}, ${formatNumber(override.box.y)}, ${formatNumber(override.box.width)}, ${formatNumber(override.box.height)}`
        : "Auto";

      return `| ${formatMarkdownValue(override.element)} | ${formatMarkdownValue(box)} | ${formatMarkdownValue(override.horizontal)} | ${formatMarkdownValue(override.vertical)} | ${formatMarkdownValue(override.size)} | ${formatMarkdownValue(override.visible ?? "Default")} |`;
    })
    .join("\n");

  return `## Preview Handoff

Renderer: ${previewHandoff.renderer}

Selected variant: ${formatMarkdownValue(previewHandoff.selectedVariant.name)}

| Field | Value |
| --- | --- |
| Template | ${formatMarkdownValue(previewHandoff.template.name)} |
| Template intent | ${formatMarkdownValue(previewHandoff.template.description)} |
| Layout | ${formatMarkdownValue(previewHandoff.selectedLayout.name)} |
| Ratio | ${formatMarkdownValue(previewHandoff.selectedLayout.id)} |
| Placement | ${formatMarkdownValue(previewHandoff.selectedLayout.placement)} |
| Background asset | ${formatMarkdownValue(previewHandoff.background.assetName)} |
| Background fit | ${formatMarkdownValue(previewHandoff.background.fit)} |
| Background focus | ${formatMarkdownValue(previewHandoff.background.focus)} |
| Character crop | ${formatMarkdownValue(previewHandoff.background.crop ? JSON.stringify(previewHandoff.background.crop) : "Automatic")} |
| Brand logo | ${formatMarkdownValue(previewHandoff.brand.logoAssetName ?? "Placeholder logo")} |
| Text style | ${formatMarkdownValue(previewHandoff.typography.textStyle)} |
| Text placement | ${formatMarkdownValue(previewHandoff.typography.textPlacement)} |
| Box preset | ${formatMarkdownValue(previewHandoff.composition.boxPreset)} |
| Copy backing | ${formatMarkdownValue(previewHandoff.composition.copyBackingStyle)} |

### Composition Overrides

| Element | Box x/y/w/h | Horizontal | Vertical | Size | Visible |
| --- | --- | --- | --- | --- | --- |
${overrideRows || "| None | Auto | Auto | Auto | Auto | Default |"}`;
}

function renderHandoffReadinessMarkdown(
  asset: AssetRecord,
  variants: CreativeVariant[],
  testPlan: CreativeVariantTestPlan,
): string {
  const reports = variants.map((variant) => ({
    key: getVariantKey(variant),
    variant,
    compliance: createCreativeVariantComplianceReport(variant, asset.metadata),
    score: scoreCreativeVariant(variant),
  }));
  const shortlisted = new Set(getShortlistedVariantKeys(asset));
  const ready = reports.filter((item) => item.compliance.label === "Ready").length;
  const needsReview = reports.filter(
    (item) => item.compliance.label === "Needs review",
  ).length;
  const blocked = reports.filter((item) => item.compliance.label === "Blocked").length;
  const topRecommendation = testPlan.cells[0];
  const matrixRows = reports
    .map((item) => {
      const cell = testPlan.cells.find(
        (candidate) => getVariantKey(candidate.variant) === item.key,
      );

      return `| ${formatMarkdownValue(cell?.id ?? "Review")} | ${formatMarkdownValue(item.variant.name)} | ${formatMarkdownValue(item.variant.channel)} | ${formatMarkdownValue(item.variant.market)} | ${formatMarkdownValue(item.compliance.label)} | ${item.compliance.passed}/${item.compliance.total} | ${item.score.total}/${item.score.maxScore} | ${shortlisted.has(item.key) ? "Yes" : "No"} |`;
    })
    .join("\n");
  const targetMatrix = renderTargetMatrixMarkdown(asset);

  return `## Handoff Readiness

Generated variants: ${variants.length}

Compliance: ${ready} ready, ${needsReview} needs review, ${blocked} blocked.

Recommended first test: ${formatMarkdownValue(topRecommendation?.variant.name)} (${formatMarkdownValue(topRecommendation?.role)}).

### Variant Review Matrix

| Cell | Variant | Channel | Market | Compliance | Checks | Score | Shortlisted |
| --- | --- | --- | --- | --- | --- | --- | --- |
${matrixRows || "| Not available | Not available | Not available | Not available | Not available | Not available | Not available | No |"}

${targetMatrix}

${renderStoredMiraReviewMarkdown(asset)}

${renderAutoShortlistMarkdown(asset, variants)}

### Export Package

| File | Purpose |
| --- | --- |
| Markdown handoff | Human-readable A/B test brief and production notes |
| JSON metadata | Machine-readable variants, compliance reports, scores, and provenance |
| Layout preview PNG | Export-ready selected creative preview for the chosen channel format |`;
}

function renderTargetMatrixMarkdown(asset: AssetRecord): string {
  const targets = asset.metadata.targetVariants;

  if (!Array.isArray(targets) || !targets.length) {
    return "### Parsed Target Matrix\n\nNo structured target variants were parsed from the brief.";
  }

  const rows = targets
    .filter((target): target is Record<string, unknown> => isRecord(target))
    .map(
      (target) =>
        `| ${formatMarkdownValue(target.market)} | ${formatMarkdownValue(target.channel)} | ${formatMarkdownValue(target.ratio)} | ${formatMarkdownValue(target.cta)} | ${formatMarkdownValue(target.hookLimit)} | ${formatMarkdownValue(target.tone)} |`,
    )
    .join("\n");

  return `### Parsed Target Matrix

| Market | Channel | Ratio | CTA | Hook limit | Tone |
| --- | --- | --- | --- | --- | --- |
${rows}`;
}

function renderAutoShortlistMarkdown(
  asset: AssetRecord,
  variants: CreativeVariant[],
): string {
  const autoShortlist = createCreativeVariantAutoShortlist(variants, asset.metadata);

  if (!autoShortlist.recommendations.length) {
    return "### Mira Campaign Review\n\nNo variants were available for recommendation.";
  }

  const rows = autoShortlist.recommendations
    .map(
      (recommendation) =>
        `| ${formatMarkdownValue(recommendation.selected ? "Yes" : "No")} | ${formatMarkdownValue(recommendation.variantName)} | ${formatMarkdownValue(recommendation.channel)} | ${formatMarkdownValue(recommendation.market)} | ${recommendation.score.total}/${recommendation.score.maxScore} | ${formatMarkdownValue(recommendation.compliance.label)} | ${formatMarkdownValue(recommendation.reason)} | ${formatMarkdownValue(recommendation.nextAction)} |`,
    )
    .join("\n");

  return `### Mira Campaign Review

Final picks: ${autoShortlist.summary.selectedCount}/${autoShortlist.summary.maxSelected}

Reviewed variants: ${autoShortlist.summary.reviewedCount}

Channel-market targets: ${autoShortlist.summary.targetCount}

Baseline compared: ${autoShortlist.summary.baselineCompared ? "Yes" : "No"}

| Selected | Variant | Channel | Market | Score | Compliance | Reason | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows}`;
}

function renderStoredMiraReviewMarkdown(asset: AssetRecord): string {
  const review = getMiraCampaignReview(asset);

  if (!review) {
    return `### Stored Mira Review

No stored Mira review metadata is available for this pack.`;
  }

  const sourceLabel =
    review.source === "ai" ? "Mira AI review" : "Mira rule review";
  const decisionRows = review.decisions
    .map(
      (decision) =>
        `| ${formatMarkdownValue(decision.variantKey)} | ${formatMarkdownValue(decision.recommendation)} | ${formatMarkdownValue(decision.reason)} | ${formatMarkdownValue(decision.metric ?? "CTR / IPM")} | ${formatMarkdownValue(decision.risk ?? "Review in live test")} | ${formatMarkdownValue(decision.nextAction)} |`,
    )
    .join("\n");

  return `### Stored Mira Review

Review source: ${sourceLabel}

Model / method: ${formatMarkdownValue(review.model ?? (review.source === "ai" ? "Local Director model" : "Deterministic scoring rules"))}

Reviewed variants: ${review.reviewedVariantCount}

Final picks: ${review.selectedVariantKeys.length}

Summary: ${formatMarkdownValue(review.summary)}

${review.fallbackReason ? `Fallback reason: ${formatMarkdownValue(review.fallbackReason)}\n` : ""}
| Variant key | Recommendation | Reason | Metric | Risk | Next action |
| --- | --- | --- | --- | --- | --- |
${decisionRows || "| Not stored | Not stored | Review summary only | CTR / IPM | Review in live test | Use readiness matrix and A/B plan |"}`;
}

function renderVariantProductionBrief(
  variant: CreativeVariant,
  testPlan: CreativeVariantTestPlan,
  asset: AssetRecord,
): string {
  const score = scoreCreativeVariant(variant);
  const compliance = createCreativeVariantComplianceReport(variant, asset.metadata);
  const cell = testPlan.cells.find(
    (candidate) => getVariantKey(candidate.variant) === getVariantKey(variant),
  );

  return `### ${cell?.id ?? "Cell"} - ${variant.name}

Role: ${cell?.role ?? "Review"}

Mira readiness score: ${renderVariantScoreSummary(score)}

Brief compliance: ${renderComplianceSummaryMarkdown(compliance)}

Channel: ${variant.channel}

Market: ${variant.market}

Angle: ${variant.angle}

Hook: ${variant.hook}

Primary copy: ${variant.primaryCopy}

CTA: ${variant.cta}

On-screen text:
${variant.onScreenText.map((line) => `- ${line}`).join("\n")}

Image overlay:
- Eyebrow: ${formatMarkdownValue(variant.overlayEyebrow)}
- Headline: ${formatMarkdownValue(variant.overlayHeadline)}
- Subline: ${formatMarkdownValue(variant.overlaySubline)}
- Layout template: ${formatMarkdownValue(variant.layoutTemplate)}

Concept brief: ${variant.conceptBrief}

Shot list:
${variant.shotList.map((line) => `- ${line}`).join("\n")}

ComfyUI direction: ${variant.comfyPromptDirection}

Format notes: ${variant.formatNotes}

Market notes: ${variant.marketNotes}

Localization notes: ${variant.localizationNotes}

A/B hypothesis: ${variant.abHypothesis}

Constraints:
${variant.constraintsChecklist.map((line) => `- ${line}`).join("\n")}

Compliance checks:
${compliance.checks.map((check) => `- ${check.status.toUpperCase()} ${check.label}: ${check.note}`).join("\n")}
`;
}

function renderTestPlanMarkdown(testPlan: CreativeVariantTestPlan): string {
  const cells = testPlan.cells
    .map(
      (cell) =>
        `| ${formatMarkdownValue(cell.id)} | ${formatMarkdownValue(cell.variant.name)} | ${formatMarkdownValue(cell.role)} | ${cell.score.total}/${cell.score.maxScore} | ${formatMarkdownValue(cell.variant.channel)} | ${formatMarkdownValue(cell.variant.market)} | ${formatMarkdownValue(cell.kpiFocus)} |`,
    )
    .join("\n");

  return `## A/B Test Plan

Objective: ${testPlan.objective}

Primary KPI: ${testPlan.primaryKpi}

Winner criteria: ${testPlan.winnerCriteria}

Guardrail: ${testPlan.guardrail}

Recommendation: ${testPlan.recommendation}

### Test Cell Matrix

| Cell | Variant | Role | Score | Channel | Market | KPI focus |
| --- | --- | --- | --- | --- | --- | --- |
${cells}`;
}

function formatMarkdownValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length ? value.map(String).join(", ") : "Not specified";
  }

  if (value === undefined || value === null || value === "") {
    return "Not specified";
  }

  return String(value).replace(/\|/g, "\\|").replace(/\n/g, "<br>");
}

function formatNumber(value: number): string {
  return value.toFixed(3).replace(/0+$/g, "").replace(/\.$/g, "");
}

function renderVariantScoreSummary(score: CreativeVariantScore): string {
  const dimensions = score.dimensions
    .map(
      (dimension) =>
        `${dimension.label} ${dimension.score}/${dimension.maxScore}`,
    )
    .join("; ");

  return `${score.total}/${score.maxScore} (${score.label}). ${score.rationale} ${dimensions}`;
}

function renderComplianceSummaryMarkdown(
  report: CreativeVariantComplianceReport,
): string {
  return `${report.label} (${report.passed}/${report.total})`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getExportLayoutForVariant(
  variant: CreativeVariant,
  asset: AssetRecord,
): PreviewLayoutPreset {
  const target = Array.isArray(asset.metadata.targetVariants)
    ? asset.metadata.targetVariants.find(
        (value) =>
          isRecord(value) &&
          String(value.channel ?? "").toLowerCase() ===
            variant.channel.toLowerCase() &&
          String(value.market ?? "").toLowerCase() ===
            variant.market.toLowerCase(),
      )
    : undefined;
  const ratio = isRecord(target) ? String(target.ratio ?? "") : "";
  const ratioMatch = PREVIEW_LAYOUTS.find(
    (layout) =>
      ratio.includes(layout.id) ||
      ratio.replace("x", ":").includes(layout.id),
  );

  if (ratioMatch) {
    return ratioMatch;
  }

  const channel = variant.channel.toLowerCase();
  const fallbackId: PreviewLayoutPreset["id"] = channel.includes("tiktok")
    ? "9:16"
    : channel.includes("facebook") || channel.includes("instagram")
      ? "4:5"
      : channel.includes("youtube") || channel.includes("web")
        ? "16:9"
        : "1:1";

  return getPreviewLayoutById(fallbackId);
}

function getMetadataText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function formatApprovedAt(value: string | undefined): string {
  if (!value) {
    return "Current approved plan";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function toHandoffExportMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("layout preview")) {
    return "The approved layout preview could not be added to the handoff. Return to Layout, confirm the creative, and try again.";
  }

  if (message.includes("canvas") || message.includes("document")) {
    return "The browser could not prepare the PDF document. Try exporting this variant again.";
  }

  return "The creative handoff could not be exported. The approved plan remains unchanged; try again or download JSON.";
}

function downloadBlobFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadTextFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadDataUrlFile(dataUrl: string, fileName: string) {
  const link = document.createElement("a");

  link.href = dataUrl;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}
