import {
  createCreativeVariantComplianceReport,
  getCreativeVariantModuleNodeId,
  getMockModuleNodeId,
  parseCampaignBrief,
  scoreCreativeVariant,
  type AssetRecord,
  type CreativeVariant,
} from "@gameflow/core";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type OnNodeDrag,
  type OnNodesChange,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Grid2X2,
  ImagePlus,
  Layers3,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Table2,
  Target,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { ProjectWorkspace } from "../../app/useProjectWorkspace";
import type { OnLayoutMiraCompositionActionChange } from "../layoutMiraComposition";
import { ChannelBadge } from "./ChannelBadge";
import { VariantResults } from "./VariantResults";

type EditorFlowProps = {
  workspace: ProjectWorkspace;
  activeMode: EditorMode;
  onLayoutMiraCompositionActionChange?: OnLayoutMiraCompositionActionChange;
  onModeChange: (mode: EditorMode) => void;
  stageReadiness: WorkflowStageReadiness;
};

export type EditorMode =
  | "flow"
  | "brief"
  | "generated"
  | "review"
  | "approval"
  | "layout"
  | "export";

export type WorkflowStageReadiness = {
  approvedCandidateCount: number;
  canApprove: boolean;
  canExport: boolean;
  canLayout: boolean;
  canReview: boolean;
  compareCandidateCount: number;
  variantCount: number;
};

type GeneratedVariantsView = "coverage" | "cards" | "activity";

type CampaignTarget = {
  market: string;
  channel: string;
  ratio?: string;
  tone?: string;
  hookLimit?: string;
  cta?: string;
  language?: string;
  notes?: string[];
};

type BriefReadiness = {
  percent: number;
  warningCount: number;
  recommendationCount: number;
  warnings: string[];
  recommendations: string[];
  readyFields: number;
  totalFields: number;
  canGenerate: boolean;
};

type VariantStatusCounts = {
  total: number;
  ready: number;
  needsReview: number;
  blocked: number;
};

type VariantFamily = {
  key: string;
  channel: string;
  market: string;
  target: CampaignTarget | undefined;
  variants: CreativeVariant[];
};

type WorkflowNodeData = {
  kicker: string;
  title: string;
  state: string;
  kind: string;
  previewDataUrl?: string;
  description?: string;
  bodyText?: string;
  canRun: boolean;
  isRunning: boolean;
  onRun: () => void;
  canOpenEditor: boolean;
  editorLabel: string;
  onOpenEditor: () => void;
  canViewVariants: boolean;
  onViewVariants: () => void;
};

type WorkflowNode = Node<WorkflowNodeData, "workflow">;

const nodeTypes = {
  workflow: WorkflowFlowNode,
};

const secondaryCampaignFields = [
  ["gameTitle", "Campaign / game title", "input"],
  ["gameGenre", "Game genre", "input"],
  ["baselineCreativeNotes", "Baseline notes", "textarea"],
  ["locale", "Locale", "input"],
  ["seasonalMoment", "Seasonal moment", "input"],
  ["tone", "Tone", "input"],
] as const;

const vngDemoBriefText = `# GameFlow Creative Variant Test

### Campaign

**Game:** Operation: Iron Pulse
**Campaign phase:** Global launch
**Winning theme:** Arcade legend returns with modern firepower

### Why the theme works

The creative combines arcade nostalgia, modern 3D action, recognizable hero imagery, explosive combat, and a fast sense of fun.

### Player motivations

* Nostalgia
* Fast action
* Power fantasy
* Hero recognition
* Cooperative combat
* Excitement at launch

### Protected brand elements

* Main hero face and hairstyle
* Red combat vest
* Large machine gun
* Game logo
* Orange-and-blue action palette
* Energetic arcade identity

### Forbidden changes

* Do not change the hero identity
* Do not replace the weapon
* Do not use a dark horror tone
* Do not make false gameplay claims
* Do not place text over the hero face
* Do not distort the game logo

### Target variants

#### Vietnam - TikTok

* Ratio: 9:16
* Tone: Fast, nostalgic and energetic
* Hook: Maximum 55 characters
* CTA: Choi ngay

#### Thailand - Facebook

* Ratio: 4:5
* Tone: Fun and action-driven
* Language: Thai

#### Indonesia - Social Feed

* Ratio: 1:1
* Tone: Bold and cooperative
* Language: Indonesian

#### Philippines - YouTube

* Ratio: 16:9
* Language: English
* Tone: Cinematic, nostalgic and exciting

### Required outputs per variant

* Localized headline
* Supporting line
* CTA
* Visual concept brief
* Final responsive layout preview
* Brand compliance result
* Format compliance result
* Export-ready PNG
* JSON metadata

### A/B test directions

**Variant A - Nostalgia**
Focus on the return of a legendary arcade experience.

**Variant B - Firepower**
Focus on huge weapons, vehicles and explosive action.

**Variant C - Squad Action**
Focus on joining other players and fighting together.`;

const vngDemoBrief = parseCampaignBrief(vngDemoBriefText);

export function EditorFlow({
  workspace,
  activeMode,
  onLayoutMiraCompositionActionChange,
  onModeChange,
  stageReadiness,
}: EditorFlowProps) {
  const { project, selectedAsset } = workspace;
  const editorMode = activeMode;
  const setEditorMode = onModeChange;
  const [reviewVariantKey, setReviewVariantKey] = useState<string | undefined>();
  const [briefDraft, setBriefDraft] = useState("");
  const [briefParseSummary, setBriefParseSummary] = useState("");
  const campaignNode = project?.flow.nodes.find(
    (node) => node.id === getCreativeVariantModuleNodeId(),
  );
  const campaignParameters = campaignNode?.parameters ?? {};
  const sourceAssets =
    project?.assets.filter((asset) => asset.kind !== "metadata") ?? [];

  const flowNodes = useMemo<WorkflowNode[]>(() => {
    if (!project) {
      return [];
    }

    return project.flow.nodes.map((flowNode) => ({
      id: flowNode.id,
      type: "workflow",
      position: flowNode.position,
      data: {
        kicker: getNodeKicker(flowNode.kind),
        title: getNodeTitle(flowNode, project.assets.length, selectedAsset?.name),
        state: getNodeState(flowNode.status),
        kind: flowNode.kind,
        previewDataUrl: getNodePreviewDataUrl(flowNode.id, workspace),
        description: getNodeDescription(flowNode, workspace),
        bodyText: getNodeBodyText(flowNode.id, workspace),
        canRun:
          flowNode.kind === "module" &&
          Boolean(workspace.modules.find((module) => module.id === flowNode.moduleId)) &&
          (flowNode.id !== getMockModuleNodeId() || Boolean(selectedAsset)),
        isRunning: flowNode.status === "running",
        onRun: () => void workspace.runNode(flowNode.id),
        canOpenEditor:
          flowNode.id === getCreativeVariantModuleNodeId() ||
          flowNode.kind === "asset",
        editorLabel: getNodeEditorLabel(flowNode),
        onOpenEditor: () => {
          if (flowNode.id === getCreativeVariantModuleNodeId()) {
            onModeChange("brief");
            return;
          }

          onModeChange("brief");
        },
        canViewVariants:
          flowNode.kind === "output" && Boolean(workspace.latestVariantPack),
        onViewVariants: () => onModeChange("generated"),
      },
    }));
  }, [onModeChange, project, selectedAsset, workspace]);

  const flowEdges = useMemo<Edge[]>(
    () =>
      project?.flow.edges.map((edge) => ({
        id: edge.id,
        source: edge.sourceNodeId,
        target: edge.targetNodeId,
        type: "smoothstep",
        animated: true,
      })) ?? [],
    [project],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowNode>(flowNodes);

  useEffect(() => {
    setNodes((currentNodes) =>
      flowNodes.map((nextNode) => {
        const currentNode = currentNodes.find((node) => node.id === nextNode.id);

        return {
          ...nextNode,
          position: currentNode?.position ?? nextNode.position,
        };
      }),
    );
  }, [flowNodes, setNodes]);

  const handleNodeDragStop: OnNodeDrag<WorkflowNode> = (_event, node) => {
    workspace.moveNode(node.id, node.position);
  };

  const loadVngDemoBrief = () => {
    workspace.updateNodeParameters(
      getCreativeVariantModuleNodeId(),
      vngDemoBrief.parameters,
    );
    setBriefDraft(vngDemoBriefText);
    setBriefParseSummary(vngDemoBrief.summary);
  };

  if (!project) {
    return null;
  }

  return (
    <section className="editor-surface" aria-label="Workspace">
      <div className="editor-toolbar">
        <div>
          <p className="eyebrow">Creative workflow</p>
          <h2>Brief / Variants / Review / Approve / Layout / Export</h2>
        </div>
        <div className="editor-toolbar-actions">
          <button
            className={
              editorMode === "flow"
                ? "secondary-action selected-action"
                : "secondary-action"
            }
            type="button"
            onClick={() => setEditorMode("flow")}
          >
            Campaign map
          </button>
          {workspace.latestVariantPack ? (
            <button
              className="primary-action compact"
              type="button"
              onClick={() => setEditorMode("review")}
            >
              <Eye aria-hidden="true" />
              Review variants
            </button>
          ) : null}
        </div>
      </div>
      <CreativeWorkflowStageNav
        activeMode={editorMode}
        canApprove={stageReadiness.canApprove}
        canExport={stageReadiness.canExport}
        canLayout={stageReadiness.canLayout}
        canReview={stageReadiness.canReview}
        onOpenBrief={() => setEditorMode("brief")}
        onOpenGenerated={() => setEditorMode("generated")}
        onOpenReview={() => setEditorMode("review")}
        onOpenApproval={() => setEditorMode("approval")}
        onOpenLayout={() => setEditorMode("layout")}
        onOpenExport={() => setEditorMode("export")}
      />

      {editorMode === "flow" ? (
        <WorkflowMapWorkspace
          canReview={stageReadiness.canReview}
          edges={flowEdges}
          nodes={nodes}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onNodeDragStop={handleNodeDragStop}
          onOpenBrief={() => setEditorMode("brief")}
          onOpenGenerated={() => setEditorMode("generated")}
          onOpenReview={() => setEditorMode("review")}
          onOpenVngDemo={() => {
            loadVngDemoBrief();
            setEditorMode("brief");
          }}
        />
      ) :
        (editorMode === "review" ||
          editorMode === "approval" ||
          editorMode === "layout" ||
          editorMode === "export") &&
        workspace.latestVariantPack ? (
        <VariantResults
          initialSelectedVariantKey={reviewVariantKey}
          stage={
            editorMode === "approval"
              ? "approval"
              : editorMode === "layout"
              ? "layout"
              : editorMode === "export"
                ? "export"
                : "review"
          }
          workspace={workspace}
          onLayoutMiraCompositionActionChange={
            onLayoutMiraCompositionActionChange
          }
          onOpenGenerated={() => setEditorMode("generated")}
          onOpenReview={() => setEditorMode("review")}
          onOpenApproval={() => setEditorMode("approval")}
          onOpenExport={() => setEditorMode("export")}
          onOpenLayout={(variantKey) => {
            setReviewVariantKey(variantKey);
            setEditorMode("layout");
          }}
        />
      ) : (
        <div className="flow-mode-shell">
          {editorMode === "generated" ? (
            <GeneratedVariantsWorkspace
              hasVariantPack={Boolean(workspace.latestVariantPack)}
              isRunningModule={workspace.isRunningModule}
              latestVariantPack={workspace.latestVariantPack}
              savedPackCount={workspace.variantPacks.length}
              onGenerate={() =>
                void workspace.runNode(getCreativeVariantModuleNodeId())
              }
              onOpenBrief={() => setEditorMode("brief")}
              onOpenReview={(variantKey) => {
                setReviewVariantKey(variantKey);
                setEditorMode("review");
              }}
            />
          ) : (
            <BriefWorkspace
              assets={sourceAssets}
              briefDraft={briefDraft}
              briefParseSummary={briefParseSummary}
              isRunningModule={workspace.isRunningModule}
              parameters={campaignParameters}
              selectedAssetId={project.selectedAssetId}
              getPreviewDataUrl={workspace.getPreviewDataUrl}
              onBriefDraftChange={setBriefDraft}
              onBriefParseSummaryChange={setBriefParseSummary}
              onImportImage={(file) => void workspace.importImage(file)}
              onRemoveAsset={workspace.removeImportedAsset}
              onLoadDemoBrief={loadVngDemoBrief}
              onResetDemoBrief={() => {
                workspace.resetCampaignRun(vngDemoBrief.parameters);
                setBriefDraft(vngDemoBriefText);
                setBriefParseSummary(
                  "Fresh VNG demo loaded. Generated packs were cleared while source assets were preserved.",
                );
              }}
              onGenerate={() =>
                void workspace.runNode(getCreativeVariantModuleNodeId())
              }
              onParseBrief={() => {
                const parsed = parseCampaignBrief(briefDraft);
                workspace.updateNodeParameters(
                  getCreativeVariantModuleNodeId(),
                  parsed.parameters,
                );
                setBriefParseSummary(parsed.summary);
              }}
              onSelectAsset={workspace.selectAsset}
              onUpdateField={(fieldId, value) =>
                updateCampaignField(workspace, fieldId, value)
              }
            />
          )}
        </div>
      )}
    </section>
  );
}

function WorkflowMapWorkspace({
  canReview,
  edges,
  nodes,
  nodeTypes: workflowNodeTypes,
  onNodeDragStop,
  onNodesChange,
  onOpenBrief,
  onOpenGenerated,
  onOpenReview,
  onOpenVngDemo,
}: {
  canReview: boolean;
  edges: Edge[];
  nodes: WorkflowNode[];
  nodeTypes: typeof nodeTypes;
  onNodeDragStop: OnNodeDrag<WorkflowNode>;
  onNodesChange: OnNodesChange<WorkflowNode>;
  onOpenBrief: () => void;
  onOpenGenerated: () => void;
  onOpenReview: () => void;
  onOpenVngDemo: () => void;
}) {
  return (
    <section className="workflow-map-workspace" aria-label="Workflow map">
      <div className="workflow-map-header">
        <div>
          <p className="eyebrow">Campaign control map</p>
          <h3>VNG Demo Campaign Control Map</h3>
          <p>
            Start from the VNG-ready preset, then move from campaign rules to
            generated variants, review, layout, and export.
          </p>
        </div>
        <div className="workflow-map-actions">
          <button
            className="primary-action compact"
            type="button"
            onClick={onOpenVngDemo}
          >
            <Sparkles aria-hidden="true" />
            Open VNG Demo Campaign
          </button>
          <button className="secondary-action" type="button" onClick={onOpenBrief}>
            Open Input / Brief
          </button>
          <button
            className="secondary-action"
            type="button"
            onClick={onOpenGenerated}
          >
            Open Generated Variants
          </button>
          <button
            className="primary-action compact"
            disabled={!canReview}
            type="button"
            onClick={onOpenReview}
          >
            <Eye aria-hidden="true" />
            Review variants
          </button>
        </div>
      </div>
      <div className="workflow-map-canvas flow-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={workflowNodeTypes}
          onNodesChange={onNodesChange}
          onNodeDragStop={onNodeDragStop}
          fitView
          fitViewOptions={{ padding: 0.42 }}
          minZoom={0.45}
          maxZoom={1.45}
          panOnScroll
          selectionOnDrag
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#1f2a33" gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </section>
  );
}

function CreativeWorkflowStageNav({
  activeMode,
  canApprove,
  canExport,
  canLayout,
  canReview,
  onOpenBrief,
  onOpenApproval,
  onOpenGenerated,
  onOpenExport,
  onOpenLayout,
  onOpenReview,
}: {
  activeMode: EditorMode;
  canApprove: boolean;
  canExport: boolean;
  canLayout: boolean;
  canReview: boolean;
  onOpenBrief: () => void;
  onOpenApproval: () => void;
  onOpenGenerated: () => void;
  onOpenExport: () => void;
  onOpenLayout: () => void;
  onOpenReview: () => void;
}) {
  return (
    <nav
      className="variant-stage-nav workspace-stage-nav"
      aria-label="Creative variant workflow steps"
    >
      <button
        className={activeMode === "brief" ? "active" : ""}
        type="button"
        onClick={onOpenBrief}
      >
        <strong>1</strong>
        Input / Brief
      </button>
      <button
        className={activeMode === "generated" ? "active" : ""}
        type="button"
        onClick={onOpenGenerated}
      >
        <strong>2</strong>
        Generated Variants
      </button>
      <button
        className={activeMode === "review" ? "active" : ""}
        disabled={!canReview}
        type="button"
        onClick={onOpenReview}
      >
        <strong>3</strong>
        Review
      </button>
      <button
        className={activeMode === "approval" ? "active" : ""}
        disabled={!canApprove}
        type="button"
        onClick={onOpenApproval}
      >
        <strong>4</strong>
        Approve
      </button>
      <button
        className={activeMode === "layout" ? "active" : ""}
        disabled={!canLayout}
        type="button"
        onClick={onOpenLayout}
      >
        <strong>5</strong>
        Layout
      </button>
      <button
        className={activeMode === "export" ? "active" : ""}
        disabled={!canExport}
        type="button"
        onClick={onOpenExport}
      >
        <strong>6</strong>
        Export
      </button>
    </nav>
  );
}

function BriefWorkspace({
  assets,
  briefDraft,
  briefParseSummary,
  getPreviewDataUrl,
  isRunningModule,
  parameters,
  selectedAssetId,
  onBriefDraftChange,
  onBriefParseSummaryChange,
  onImportImage,
  onRemoveAsset,
  onLoadDemoBrief,
  onResetDemoBrief,
  onGenerate,
  onParseBrief,
  onSelectAsset,
  onUpdateField,
}: {
  assets: AssetRecord[];
  briefDraft: string;
  briefParseSummary: string;
  getPreviewDataUrl: (asset: AssetRecord | undefined) => string | undefined;
  isRunningModule: boolean;
  parameters: Record<string, unknown>;
  selectedAssetId: string | undefined;
  onBriefDraftChange: (value: string) => void;
  onBriefParseSummaryChange: (value: string) => void;
  onImportImage: (file: File | undefined) => void;
  onRemoveAsset: (assetId: string) => void;
  onLoadDemoBrief: () => void;
  onResetDemoBrief: () => void;
  onGenerate: () => void;
  onParseBrief: () => void;
  onSelectAsset: (assetId: string) => void;
  onUpdateField: (fieldId: string, value: unknown) => void;
}) {
  const [isEditingBrief, setIsEditingBrief] = useState(false);
  const targetVariants = getCampaignTargets(parameters);
  const targetDrafts = getCampaignTargetDrafts(parameters);
  const visibleTargetVariants = isEditingBrief ? targetDrafts : targetVariants;
  const targetCount = getCampaignTargetCount(parameters);
  const readiness = getBriefReadiness(parameters, assets.length);
  const protectedElements = getStringList(parameters.protectedBrandElements);
  const flexibleElements = getStringList(parameters.flexibleElements);
  const forbiddenChanges = getStringList(parameters.forbiddenChanges);
  const abDirections = getAbTestDirections(parameters);
  const channels = getTargetChannels(targetVariants, parameters);
  const markets = getTargetMarkets(targetVariants, parameters);
  const selectedSourceAsset =
    assets.find((asset) => asset.id === selectedAssetId) ?? assets[0];
  const selectedSourcePreviewDataUrl = getPreviewDataUrl(selectedSourceAsset);
  const variantCount = getConfiguredVariantCount(parameters);
  const expectedVariantTotal = targetCount * variantCount;
  const generateLabel =
    expectedVariantTotal > 0
      ? `Generate ${expectedVariantTotal} Variants`
      : "Generate variants";
  const targetPairSummary = formatTargetPairSummary(targetVariants);
  const directionSummary =
    abDirections.map((direction) => direction.name.replace(/^Variant\s+[A-Z]\s*-\s*/i, "")).join(", ") ||
    "Add A/B directions";
  const readinessStyle = {
    "--readiness": `${readiness.percent}%`,
  } as CSSProperties;

  return (
    <div className="brief-workspace brief-stage-workspace" aria-label="Campaign brief">
      <section className="vng-campaign-summary-card" aria-label="VNG demo campaign summary">
        <div className="vng-campaign-copy">
          <p className="eyebrow">VNG demo campaign</p>
          <h3>
            {formatBriefValue(parameters.gameTitle, "Operation: Iron Pulse")}
          </h3>
          <p>
            Winning theme:{" "}
            <strong>
              {formatBriefValue(
                parameters.winningTheme,
                "Arcade legend returns with modern firepower",
              )}
            </strong>
          </p>
        </div>
        <div className="vng-campaign-metrics" aria-label="Campaign generation plan">
          <article>
            <span>Target pairs</span>
            <strong>{targetCount}</strong>
            <small>channel + market</small>
          </article>
          <article>
            <span>Variants each</span>
            <strong>{variantCount}</strong>
            <small>A/B directions</small>
          </article>
          <article>
            <span>Expected output</span>
            <strong>{expectedVariantTotal}</strong>
            <small>variant briefs</small>
          </article>
        </div>
        <div className="vng-campaign-actions">
          <button
            aria-pressed={isEditingBrief}
            className={isEditingBrief ? "primary-action compact" : "secondary-action"}
            type="button"
            onClick={() => setIsEditingBrief((current) => !current)}
          >
            {isEditingBrief ? <CheckCircle2 aria-hidden="true" /> : <Pencil aria-hidden="true" />}
            {isEditingBrief ? "Done editing" : "Edit brief"}
          </button>
          <button
            className="secondary-action"
            disabled={isRunningModule}
            type="button"
            onClick={onResetDemoBrief}
          >
            <RefreshCw aria-hidden="true" />
            Reset to Fresh VNG Demo
          </button>
          <button
            className="primary-action compact"
            disabled={isRunningModule || !readiness.canGenerate}
            type="button"
            onClick={onGenerate}
          >
            <Sparkles aria-hidden="true" />
            {isRunningModule ? "Generating" : generateLabel}
          </button>
        </div>
      </section>

      <section className="generation-output-strip" aria-label="What will be generated">
        <article>
          <span>{targetCount} target pair{targetCount === 1 ? "" : "s"}</span>
          <strong>{targetPairSummary}</strong>
        </article>
        <article>
          <span>{variantCount} variants each</span>
          <strong>{directionSummary}</strong>
        </article>
        <article>
          <span>{expectedVariantTotal} total variants</span>
          <strong>Ready for review, layout, and export</strong>
        </article>
        <article>
          <span>Each pack includes</span>
          <strong>
            Copy, concept brief, shot list, render direction, ComfyUI prompt,
            and A/B hypothesis
          </strong>
        </article>
      </section>

      <section className="brief-stage-grid">
        <aside className="brief-card source-card source-assets-panel">
          <div className="brief-card-header">
            <div>
              <span>Source assets</span>
              <strong>
                {assets.length} project image{assets.length === 1 ? "" : "s"}
              </strong>
            </div>
            <label className="import-chip">
              <ImagePlus aria-hidden="true" />
              Import image
              <input
                aria-label="Import image"
                type="file"
                accept="image/*"
                onChange={(event) => {
                  onImportImage(event.currentTarget.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>
          {selectedSourceAsset ? (
            <div className="source-creative-preview">
              {selectedSourcePreviewDataUrl ? (
                <img src={selectedSourcePreviewDataUrl} alt="" />
              ) : (
                <Box aria-hidden="true" />
              )}
              <div>
                <span>Selected source creative</span>
                <strong>{selectedSourceAsset.name}</strong>
                <small>
                  This is the winning visual reference Mira keeps consistent
                  across the generated pack.
                </small>
              </div>
            </div>
          ) : null}
          <div className="brief-asset-list">
            {assets.length === 0 ? (
              <label className="brief-empty-import">
                <ImagePlus aria-hidden="true" />
                <strong>Import assets</strong>
                <span>PNG, JPG, or reference frames for the winning creative.</span>
                <input
                  aria-label="Import image"
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    onImportImage(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            ) : (
              assets.map((asset) => {
                const previewDataUrl = getPreviewDataUrl(asset);
                const isSelected = asset.id === selectedAssetId;

                return (
                  <div
                    className={
                      isSelected ? "brief-asset-card selected" : "brief-asset-card"
                    }
                    key={asset.id}
                  >
                    <button
                      className="brief-asset-select"
                      type="button"
                      onClick={() => onSelectAsset(asset.id)}
                    >
                      {previewDataUrl ? (
                        <img src={previewDataUrl} alt="" />
                      ) : (
                        <Box aria-hidden="true" />
                      )}
                      <span>
                        <strong>{asset.name}</strong>
                        <small>
                          {asset.kind} v{asset.version}
                        </small>
                      </span>
                    </button>
                    {asset.status === "imported" ? (
                      <button
                        aria-label={`Remove ${asset.name}`}
                        className="brief-asset-remove"
                        title="Remove imported image"
                        type="button"
                        onClick={() => onRemoveAsset(asset.id)}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
          <p className="source-asset-count">
            {assets.length || "No"} reusable source asset
            {assets.length === 1 ? "" : "s"} selected for this campaign.
          </p>
        </aside>

        <div className="brief-main-stack">
          <section className="campaign-readiness-card" aria-label="Campaign readiness">
            <div className="readiness-score">
              <span className="readiness-ring" style={readinessStyle}>
                <strong>{readiness.percent}%</strong>
              </span>
              <div>
                <span>Campaign Readiness</span>
                <strong>
                  {readiness.readyFields}/{readiness.totalFields} required inputs ready
                </strong>
                <small>
                  {readiness.canGenerate
                    ? "The brief has enough structure to generate channel-market variants."
                    : "Resolve the missing inputs before generating variants."}
                </small>
              </div>
            </div>
            <div className="readiness-actions">
              <span className="readiness-pill warn">
                <AlertTriangle aria-hidden="true" />
                {readiness.warningCount} warning
                {readiness.warningCount === 1 ? "" : "s"}
              </span>
              <span className="readiness-pill info">
                <Sparkles aria-hidden="true" />
                {readiness.recommendationCount} recommendation
                {readiness.recommendationCount === 1 ? "" : "s"}
              </span>
              <button
                className="secondary-action"
                type="button"
                onClick={onLoadDemoBrief}
              >
                Load VNG demo brief
              </button>
            </div>
            <div className="readiness-detail-list">
              {readiness.warnings.slice(0, 2).map((warning) => (
                <span key={warning}>{warning}</span>
              ))}
              {readiness.recommendations.slice(0, 2).map((recommendation) => (
                <span key={recommendation}>{recommendation}</span>
              ))}
            </div>
          </section>

          <details className="brief-section import-brief-section">
            <summary>
              <span>Import a full brief</span>
              <small>Paste source text and populate the fields below</small>
            </summary>
            <div className="brief-section-body import-brief-body">
              <div className="import-brief-copy">
                <strong>Turn an existing UA brief into structured campaign inputs.</strong>
                <p>
                  Paste the source once, parse it, then review the editable theme,
                  brand rules, and target pairs before generation.
                </p>
              </div>
              <label className="brief-field raw-brief-field">
                <span>Full brief text</span>
                <textarea
                  placeholder="Paste a UA brief with campaign, target variants, protected brand elements, forbidden changes, and A/B directions."
                  value={briefDraft}
                  onChange={(event) => {
                    onBriefDraftChange(event.currentTarget.value);
                    onBriefParseSummaryChange("");
                  }}
                />
              </label>
              <button
                className="secondary-action demo-preset-action"
                disabled={!briefDraft.trim()}
                type="button"
                onClick={onParseBrief}
              >
                <ClipboardCheck aria-hidden="true" />
                Parse into editable fields
              </button>
            </div>
          </details>

          {briefParseSummary ? (
            <p className="brief-parse-summary">{briefParseSummary}</p>
          ) : null}

          <section className="brief-decision-grid" aria-label="Campaign rules">
            <article className="brief-numbered-card winning-theme-card">
              <span className="brief-card-number">1</span>
              <div>
                <span>Winning theme</span>
                <strong>The creative idea Mira must preserve across every target.</strong>
              </div>
              {isEditingBrief ? (
                <div className="brief-inline-editor">
                  <label className="brief-field">
                    <span>Winning theme</span>
                    <textarea
                      value={String(parameters.winningTheme ?? "")}
                      onChange={(event) =>
                        onUpdateField("winningTheme", event.currentTarget.value)
                      }
                    />
                  </label>
                  <label className="brief-field">
                    <span>Player motivations</span>
                    <input
                      placeholder="Nostalgia, fast action, power fantasy"
                      value={String(parameters.playerMotivation ?? "")}
                      onChange={(event) =>
                        onUpdateField("playerMotivation", event.currentTarget.value)
                      }
                    />
                  </label>
                </div>
              ) : (
                <>
                  <p className="brief-primary-value">
                    {formatBriefValue(parameters.winningTheme, "No winning theme loaded")}
                  </p>
                  <div className="brief-chip-row">
                    {getStringList(parameters.playerMotivation)
                      .slice(0, 4)
                      .map((motivation) => (
                        <span key={motivation}>{motivation}</span>
                      ))}
                  </div>
                </>
              )}
            </article>

            <article className="brief-numbered-card brand-rules-card">
              <span className="brief-card-number">2</span>
              <div>
                <span>Brand rules</span>
                <strong>Preserve identity, allow safe composition changes.</strong>
              </div>
              {isEditingBrief ? (
                <div className="brief-inline-editor">
                  <label className="brief-field">
                    <span>Brand rule summary</span>
                    <textarea
                      value={String(parameters.brandGuidelines ?? "")}
                      onChange={(event) =>
                        onUpdateField("brandGuidelines", event.currentTarget.value)
                      }
                    />
                  </label>
                  <label className="brief-field">
                    <span>Preserve (comma separated)</span>
                    <input
                      defaultValue={protectedElements.join(", ")}
                      key={`protected-${protectedElements.join("|")}`}
                      onBlur={(event) =>
                        onUpdateField(
                          "protectedBrandElements",
                          splitEditableList(event.currentTarget.value),
                        )
                      }
                    />
                  </label>
                  <label className="brief-field">
                    <span>Flexible (comma separated)</span>
                    <input
                      defaultValue={flexibleElements.join(", ")}
                      key={`flexible-${flexibleElements.join("|")}`}
                      onBlur={(event) =>
                        onUpdateField(
                          "flexibleElements",
                          splitEditableList(event.currentTarget.value),
                        )
                      }
                    />
                  </label>
                  <label className="brief-field">
                    <span>Forbidden (comma separated)</span>
                    <input
                      defaultValue={forbiddenChanges.join(", ")}
                      key={`forbidden-${forbiddenChanges.join("|")}`}
                      onBlur={(event) =>
                        onUpdateField(
                          "forbiddenChanges",
                          splitEditableList(event.currentTarget.value),
                        )
                      }
                    />
                  </label>
                </div>
              ) : (
                <div className="brand-rule-stack">
                  <div className="brand-rule-row preserve">
                    <CheckCircle2 aria-hidden="true" />
                    <span>Preserve</span>
                    <strong>
                      {formatListSummary(
                        protectedElements,
                        formatBriefValue(
                          parameters.brandGuidelines,
                          "hero, weapon, logo",
                        ),
                      )}
                    </strong>
                  </div>
                  <div className="brand-rule-row flexible">
                    <Sparkles aria-hidden="true" />
                    <span>Flexible</span>
                    <strong>
                      {formatListSummary(
                        flexibleElements,
                        "background, crop, layout, supporting copy",
                      )}
                    </strong>
                  </div>
                  <div className="brand-rule-row forbidden">
                    <AlertTriangle aria-hidden="true" />
                    <span>Forbidden</span>
                    <strong>
                      {formatListSummary(
                        forbiddenChanges,
                        "false claims, distorted logo, wrong hero identity",
                      )}
                    </strong>
                  </div>
                </div>
              )}
            </article>

            <article className="brief-numbered-card targets-card">
              <span className="brief-card-number">3</span>
              <div>
                <span>Targets</span>
                <strong>
                  {targetCount > 0
                    ? `${targetCount} channel-market layouts`
                    : "No structured target matrix"}
                </strong>
              </div>
              <div className="target-pill-group">
                <small>Channels</small>
                <div>
                  {channels.map((channel) => (
                    <span key={channel}>{channel}</span>
                  ))}
                </div>
              </div>
              <div className="target-pill-group">
                <small>Markets</small>
                <div>
                  {markets.map((market) => (
                    <span key={market}>{market}</span>
                  ))}
                </div>
              </div>
              <p className="target-pair-explainer">
                Each matrix row is one exact generation target. Channels and markets
                are not combined automatically.
              </p>
            </article>

            <article className="brief-numbered-card target-matrix-card">
              <span className="brief-card-number">4</span>
              <div>
                <span>Channel + market matrix</span>
                <strong>
                  {isEditingBrief
                    ? "Edit each exact target or add another channel-market pair."
                    : "One row creates one target family with its own format and localization rules."}
                </strong>
              </div>
              {visibleTargetVariants.length ? (
                <div className="target-matrix-scroll">
                  <table
                    className={
                      isEditingBrief
                        ? "target-matrix-table target-matrix-editor"
                        : "target-matrix-table"
                    }
                  >
                    <thead>
                      <tr>
                        <th>Channel</th>
                        <th>Market</th>
                        <th>Ratio</th>
                        <th>Language</th>
                        <th>Copy limit</th>
                        <th>CTA</th>
                        {isEditingBrief ? <th aria-label="Actions" /> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTargetVariants.map((target, index) =>
                        isEditingBrief ? (
                          <tr key={`target-editor-${index}`}>
                            {(["channel", "market", "ratio", "language", "hookLimit", "cta"] as const).map(
                              (field) => (
                                <td key={field}>
                                  <input
                                    aria-label={`${formatCampaignTargetField(field)} for target ${index + 1}`}
                                    value={target[field] ?? ""}
                                    onChange={(event) =>
                                      onUpdateField(
                                        "targetVariants",
                                        updateCampaignTarget(
                                          visibleTargetVariants,
                                          index,
                                          field,
                                          event.currentTarget.value,
                                        ),
                                      )
                                    }
                                  />
                                </td>
                              ),
                            )}
                            <td>
                              <button
                                aria-label={`Remove ${target.channel} ${target.market} target`}
                                className="target-row-remove"
                                title="Remove target pair"
                                type="button"
                                onClick={() =>
                                  onUpdateField(
                                    "targetVariants",
                                    visibleTargetVariants.filter((_, targetIndex) => targetIndex !== index),
                                  )
                                }
                              >
                                <Trash2 aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ) : (
                          <tr key={`target-summary-${index}`}>
                            <td>{target.channel}</td>
                            <td>{target.market}</td>
                            <td>{target.ratio ?? "Set in Review"}</td>
                            <td>{target.language ?? "Localized"}</td>
                            <td>{target.hookLimit ?? "Review"}</td>
                            <td>{target.cta ?? "Localized"}</td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty-copy">
                  Load the VNG demo brief or paste a target table before generation.
                </p>
              )}
              {isEditingBrief ? (
                <div className="target-matrix-actions">
                  <p>
                    Need TikTok in Thailand too? Add it as another row; the VNG demo
                    defaults stay unchanged until you edit them.
                  </p>
                  <button
                    className="secondary-action"
                    type="button"
                    onClick={() =>
                      onUpdateField("targetVariants", [
                        ...visibleTargetVariants,
                        createSuggestedTargetPair(targetVariants, channels, markets),
                      ])
                    }
                  >
                    <Plus aria-hidden="true" />
                    Add target pair
                  </button>
                </div>
              ) : null}
            </article>
          </section>

          <details className="brief-section ab-objective-section">
            <summary>
              <span>A/B objective and baseline</span>
              <small>{abDirections.length || "No"} test direction{abDirections.length === 1 ? "" : "s"}</small>
            </summary>
            <div className="brief-section-body ab-objective-body">
              <article>
                <span>Baseline creative</span>
                <p>
                  {formatBriefValue(
                    parameters.baselineCreativeNotes,
                    "Add baseline notes to compare the generated variants against the current creative.",
                  )}
                </p>
              </article>
              <article>
                <span>A/B test directions</span>
                {abDirections.length ? (
                  <ul>
                    {abDirections.map((direction) => (
                      <li key={direction.name}>
                        <strong>{direction.name}</strong>
                        <small>{direction.focus}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Add hypotheses such as nostalgia, firepower, or squad action.</p>
                )}
              </article>
            </div>
          </details>

          <details className="brief-section">
            <summary>
              <span>More campaign details</span>
              <small>Optional context and generation volume</small>
            </summary>
            <div className="brief-section-body structured-field-grid">
              <p className="structured-fields-note">
                Theme, brand rules, and exact target pairs are edited in the cards
                above. These optional fields give Mira additional campaign context.
              </p>
              {secondaryCampaignFields.map(([fieldId, label, kind]) => (
                <label className="brief-field" key={fieldId}>
                  <span>{label}</span>
                  {kind === "textarea" ? (
                    <textarea
                      value={String(parameters[fieldId] ?? "")}
                      onChange={(event) =>
                        onUpdateField(fieldId, event.currentTarget.value)
                      }
                    />
                  ) : (
                    <input
                      value={String(parameters[fieldId] ?? "")}
                      onChange={(event) =>
                        onUpdateField(fieldId, event.currentTarget.value)
                      }
                    />
                  )}
                </label>
              ))}
              <label className="brief-field">
                <span>Variant count</span>
                <input
                  min={1}
                  max={6}
                  type="number"
                  value={Number(parameters.variantCount ?? 3)}
                  onChange={(event) =>
                    onUpdateField("variantCount", Number(event.currentTarget.value))
                  }
                />
              </label>
            </div>
          </details>
        </div>
      </section>
    </div>
  );
}

function GeneratedVariantsWorkspace({
  hasVariantPack,
  isRunningModule,
  latestVariantPack,
  savedPackCount,
  onGenerate,
  onOpenBrief,
  onOpenReview,
}: {
  hasVariantPack: boolean;
  isRunningModule: boolean;
  latestVariantPack: AssetRecord | undefined;
  savedPackCount: number;
  onGenerate: () => void;
  onOpenBrief: () => void;
  onOpenReview: (variantKey?: string) => void;
}) {
  const [activeView, setActiveView] =
    useState<GeneratedVariantsView>("cards");
  const [selectedCoverageKey, setSelectedCoverageKey] = useState<string | null>(
    null,
  );
  const variants = getVariantPackVariants(latestVariantPack);
  const targetVariants = getCampaignTargets(latestVariantPack?.metadata ?? {});
  const campaignMetadata = latestVariantPack?.metadata ?? {};
  const testDirections = getAbTestDirections(campaignMetadata);
  const variantFamilies = getVariantFamilies(variants, targetVariants);
  const campaignName = formatBriefValue(
    campaignMetadata.campaignName ?? campaignMetadata.gameTitle,
    "Campaign brief",
  );
  const winningTheme = formatBriefValue(
    campaignMetadata.winningTheme,
    "Define the winning theme in the brief.",
  );
  const campaignObjective = formatBriefValue(
    campaignMetadata.baselineCreativeNotes,
    "Identify the hook and creative direction that best earns a channel-specific player response.",
  );
  const matrixChannels = getCoverageChannels(variants, targetVariants);
  const matrixMarkets = getCoverageMarkets(variants, targetVariants);
  const overallCounts = getVariantStatusCounts(
    variants,
    latestVariantPack?.metadata,
  );
  const familyVariantCounts = variantFamilies.map((family) => family.variants.length);
  const generationSummary = familyVariantCounts.length
    ? new Set(familyVariantCounts).size === 1
      ? `${variantFamilies.length} target ${variantFamilies.length === 1 ? "family" : "families"} · ${familyVariantCounts[0]} variants each`
      : `${variantFamilies.length} target ${variantFamilies.length === 1 ? "family" : "families"} · ${overallCounts.total} variants`
    : hasVariantPack
      ? `${overallCounts.total} variants in this pack`
      : "No generated pack yet";
  const shortlistedCount = getStringArray(
    latestVariantPack?.metadata.shortlistedVariantKeys,
  ).length;
  const selectedCoverageCell = selectedCoverageKey
    ? parseCoverageKey(selectedCoverageKey)
    : undefined;
  const selectedCoverageVariants = selectedCoverageCell
    ? variants.filter(
        (variant) =>
          variant.channel === selectedCoverageCell.channel &&
          variant.market === selectedCoverageCell.market,
      )
    : variants.slice(0, 3);
  const selectedCoverageLabel = selectedCoverageCell
    ? `${selectedCoverageCell.channel} - ${selectedCoverageCell.market}`
    : "All generated cells";
  const visibleVariantFamilies = selectedCoverageKey
    ? variantFamilies.filter((family) => family.key === selectedCoverageKey)
    : variantFamilies;

  return (
    <div className="generated-workspace generated-stage-workspace" aria-label="Generated variants">
      <section className="brief-hero-panel generated-hero-panel generated-stage-intro">
        <div>
          <p className="eyebrow">Stage 2 - Generated Variants</p>
          <h3>Variants generated across channels and markets.</h3>
          <p>
            Check coverage, blocked items, readiness, and strongest candidates
            before sending the pack into Review.
          </p>
        </div>
        <div className="generated-stage-actions">
          <button
            className="secondary-action"
            disabled={isRunningModule}
            type="button"
            onClick={onGenerate}
          >
            <Play aria-hidden="true" />
            {hasVariantPack ? "Generate fresh run" : "Generate variants"}
          </button>
          <button
            className="secondary-action"
            disabled={isRunningModule || overallCounts.blocked === 0}
            type="button"
            onClick={onGenerate}
          >
            <RefreshCw aria-hidden="true" />
            Regenerate failed
          </button>
          <button
            className="primary-action compact"
            disabled={!hasVariantPack}
            type="button"
            onClick={() => onOpenReview()}
          >
            <Star aria-hidden="true" />
            Prepare review
          </button>
        </div>
      </section>

      <section className="generated-metrics-grid" aria-label="Generated pack metrics">
        <article>
          <span>Total generated</span>
          <strong>{overallCounts.total}</strong>
          <small>
            {hasVariantPack
              ? `${generationSummary} · ${savedPackCount} saved pack${savedPackCount === 1 ? "" : "s"}`
              : "No generated pack yet"}
          </small>
        </article>
        <article className="ready">
          <span>Ready</span>
          <strong>{overallCounts.ready}</strong>
          <small>{formatPercent(overallCounts.ready, overallCounts.total)}</small>
        </article>
        <article className="review">
          <span>Needs review</span>
          <strong>{overallCounts.needsReview}</strong>
          <small>
            {formatPercent(overallCounts.needsReview, overallCounts.total)}
          </small>
        </article>
        <article className="blocked">
          <span>Blocked</span>
          <strong>{overallCounts.blocked}</strong>
          <small>{formatPercent(overallCounts.blocked, overallCounts.total)}</small>
        </article>
      </section>

      {hasVariantPack ? (
        <section className="campaign-story-panel" aria-label="Campaign story">
          <div className="campaign-story-heading">
            <span>Campaign story</span>
            <strong>{campaignName}</strong>
            <p>{winningTheme}</p>
          </div>
          <article>
            <span>What we are testing</span>
            <p>{campaignObjective}</p>
          </article>
          <article>
            <span>Target coverage</span>
            <p>
              {variantFamilies.length} localized test famil{variantFamilies.length === 1 ? "y" : "ies"} across {matrixChannels.length} channels and {matrixMarkets.length} markets.
            </p>
          </article>
          <div className="campaign-story-angles">
            <span>Test angles</span>
            <div>
              {(testDirections.length
                ? testDirections
                : getFallbackTestDirections(variants)
              ).slice(0, 3).map((direction) => (
                <span key={direction.name} title={direction.focus}>
                  <strong>{direction.name}</strong>
                  <small>{direction.focus}</small>
                </span>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="generated-view-tabs" aria-label="Generated variants views">
        <button
          className={activeView === "coverage" ? "active" : ""}
          type="button"
          onClick={() => setActiveView("coverage")}
        >
          <Grid2X2 aria-hidden="true" />
          Coverage Matrix
        </button>
        <button
          className={activeView === "cards" ? "active" : ""}
          type="button"
          onClick={() => setActiveView("cards")}
        >
          <Layers3 aria-hidden="true" />
          Variant Cards
        </button>
        <button
          className={activeView === "activity" ? "active" : ""}
          type="button"
          onClick={() => setActiveView("activity")}
        >
          <Activity aria-hidden="true" />
          Generation Activity
        </button>
      </section>

      {activeView === "coverage" ? (
        <section className="generated-coverage-layout" aria-label="Coverage matrix">
          <article className="generated-panel coverage-table-panel">
            <div className="generated-section-header">
              <div>
                <span>Coverage Matrix</span>
                <strong>
                  {hasVariantPack
                    ? `${matrixChannels.length} channels x ${matrixMarkets.length} markets`
                    : "Generate a pack to see coverage"}
                </strong>
              </div>
              <Table2 aria-hidden="true" />
            </div>
            {hasVariantPack && matrixChannels.length && matrixMarkets.length ? (
              <div className="coverage-matrix-scroll">
                <table className="coverage-matrix-table">
                  <thead>
                    <tr>
                      <th>Channels</th>
                      {matrixMarkets.map((market) => (
                        <th key={market}>{market}</th>
                      ))}
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixChannels.map((channel) => {
                      const channelVariants = variants.filter(
                        (variant) => variant.channel === channel,
                      );
                      const channelCounts = getVariantStatusCounts(
                        channelVariants,
                        latestVariantPack?.metadata,
                      );

                      return (
                        <tr key={channel}>
                          <th>
                            <strong>{channel}</strong>
                            <small>{getChannelRatioHint(channel, targetVariants)}</small>
                          </th>
                          {matrixMarkets.map((market) => {
                            const cellKey = createCoverageKey(channel, market);
                            const cellVariants = variants.filter(
                              (variant) =>
                                variant.channel === channel &&
                                variant.market === market,
                            );
                            const cellCounts = getVariantStatusCounts(
                              cellVariants,
                              latestVariantPack?.metadata,
                            );
                            const hasTarget = Boolean(
                              getCampaignTarget(targetVariants, channel, market),
                            );

                            return (
                              <td key={cellKey}>
                                <button
                                  className={
                                    !hasTarget && cellCounts.total === 0
                                      ? "coverage-cell not-requested"
                                      : selectedCoverageKey === cellKey
                                      ? "coverage-cell selected"
                                      : hasTarget
                                        ? "coverage-cell targeted"
                                        : "coverage-cell"
                                  }
                                  disabled={!hasTarget && cellCounts.total === 0}
                                  type="button"
                                  onClick={() => setSelectedCoverageKey(cellKey)}
                                >
                                  {!hasTarget && cellCounts.total === 0 ? (
                                    <>
                                      <strong>-</strong>
                                      <span>Not requested</span>
                                      <small>Outside the brief target matrix</small>
                                    </>
                                  ) : (
                                    <>
                                      <strong>{cellCounts.total}</strong>
                                      <span>{cellCounts.ready} ready</span>
                                      <small>
                                        {cellCounts.needsReview} review,{" "}
                                        {cellCounts.blocked} blocked
                                      </small>
                                    </>
                                  )}
                                </button>
                              </td>
                            );
                          })}
                          <td>
                            <span className="coverage-total">
                              <strong>{channelCounts.total}</strong>
                              <small>{channelCounts.ready} ready</small>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="generated-empty-state">
                <Sparkles aria-hidden="true" />
                <strong>No generated variants yet</strong>
                <p>
                  Return to the brief, load the VNG preset, and generate the first
                  channel-market pack.
                </p>
                <button className="secondary-action" type="button" onClick={onOpenBrief}>
                  Open Input / Brief
                </button>
              </div>
            )}
          </article>

          <aside className="generated-panel coverage-detail-panel">
            <div className="generated-section-header">
              <div>
                <span>Selected cell</span>
                <strong>{selectedCoverageLabel}</strong>
              </div>
              <Target aria-hidden="true" />
            </div>
            <div className="coverage-detail-list">
              {selectedCoverageVariants.length ? (
                selectedCoverageVariants.map((variant) => {
                  const compliance = createCreativeVariantComplianceReport(
                    variant,
                    latestVariantPack?.metadata,
                  );
                  const score = scoreCreativeVariant(variant);
                  const target = getCampaignTarget(
                    targetVariants,
                    variant.channel,
                    variant.market,
                  );

                  return (
                    <article className="coverage-variant-card" key={getVariantKey(variant)}>
                      <div>
                        <strong>{variant.name}</strong>
                        <span
                          className={`generated-status-pill ${getComplianceClassName(
                            compliance.label,
                          )}`}
                        >
                          {compliance.label}
                        </span>
                      </div>
                      <p>"{variant.hook}"</p>
                      <small>
                        {target?.ratio ?? "Ratio TBD"} - {variant.cta} -{" "}
                        {getScorePercent(score)}% readiness
                      </small>
                    </article>
                  );
                })
              ) : (
                <p className="empty-copy">
                  Select a covered cell or generate variants for this target.
                </p>
              )}
            </div>
            <button
              className="secondary-action full-width-action"
              disabled={!hasVariantPack}
              type="button"
              onClick={() => setActiveView("cards")}
            >
              View variant cards
              <Send aria-hidden="true" />
            </button>
          </aside>
        </section>
      ) : null}

      {activeView === "cards" ? (
        <section className="generated-panel generated-card-view" aria-label="Variant cards">
          <div className="generated-section-header">
            <div>
              <span>Variant Cards</span>
              <strong>
                {visibleVariantFamilies.length
                  ? selectedCoverageCell
                    ? `${selectedCoverageVariants.length} generated for ${selectedCoverageLabel}`
                    : `${variants.length} production-ready creative briefs`
                  : "No variants generated"}
              </strong>
            </div>
            <div className="generated-card-view-actions">
              {selectedCoverageCell ? (
                <button
                  className="generated-clear-family-focus"
                  type="button"
                  onClick={() => setSelectedCoverageKey(null)}
                >
                  Show all families
                </button>
              ) : null}
              <Layers3 aria-hidden="true" />
            </div>
          </div>
          {visibleVariantFamilies.length ? (
            <div className="generated-family-list">
              {visibleVariantFamilies.map((family) => {
                const familyTarget = family.target;
                const familyCounts = getVariantStatusCounts(
                  family.variants,
                  latestVariantPack?.metadata,
                );

                return (
                  <section className="generated-variant-family" key={family.key}>
                    <header>
                      <div>
                        <span>Localized test family</span>
                        <div className="generated-family-channel">
                          <ChannelBadge channel={family.channel} />
                          <strong>{family.market}</strong>
                        </div>
                        <p>
                          Compare the same winning theme through distinct hook angles for this audience.
                        </p>
                      </div>
                      <div className="generated-family-specs">
                        <span>{familyTarget?.ratio ?? "Layout review"}</span>
                        <span>{familyTarget?.language ?? "Localized"}</span>
                        <span>{familyCounts.total} generated</span>
                        <span>{familyCounts.ready} ready</span>
                      </div>
                    </header>
                    <div className="generated-variant-grid">
                      {family.variants.map((variant) => {
                const compliance = createCreativeVariantComplianceReport(
                  variant,
                  latestVariantPack?.metadata,
                );
                const score = scoreCreativeVariant(variant);
                const target = getCampaignTarget(
                  targetVariants,
                  variant.channel,
                  variant.market,
                );

                return (
                  <article className="generated-variant-card" key={getVariantKey(variant)}>
                    <div className="generated-variant-card-header">
                      <div>
                        <span className="generated-card-channel">
                          <ChannelBadge channel={variant.channel} compact />
                          {variant.channel} · {variant.market}
                        </span>
                        <strong>{variant.name}</strong>
                      </div>
                      <span
                        className={`generated-status-pill ${getComplianceClassName(
                          compliance.label,
                        )}`}
                      >
                        {compliance.label}
                      </span>
                    </div>
                    <section className="generated-card-hook-block">
                      <span>Opening hook</span>
                      <p>"{variant.hook}"</p>
                    </section>
                    <div className="generated-card-specs" aria-label="Variant specifications">
                      <span>{target?.ratio ?? "Layout review"}</span>
                      <span>{formatCopyLength(variant.hook, target?.hookLimit)}</span>
                      <span>{getScorePercent(score)}% ready</span>
                    </div>
                    <dl className="generated-card-facts">
                      <div>
                        <dt>Creative direction</dt>
                        <dd>{variant.angle}</dd>
                      </div>
                      <div>
                        <dt>Localized CTA</dt>
                        <dd>{variant.cta}</dd>
                      </div>
                      <div>
                        <dt>Concept frame</dt>
                        <dd>{truncateText(variant.conceptBrief, 132)}</dd>
                      </div>
                      <div>
                        <dt>A/B hypothesis</dt>
                        <dd>{truncateText(variant.abHypothesis, 112)}</dd>
                      </div>
                    </dl>
                    <details className="generated-production-details">
                      <summary>Production handoff</summary>
                      <div>
                        <section>
                          <span>Shot list</span>
                          <p>{variant.shotList.slice(0, 2).join(". ")}</p>
                        </section>
                        <section>
                          <span>Render direction</span>
                          <p>{variant.renderDirection}</p>
                        </section>
                        <section>
                          <span>Localization note</span>
                          <p>{variant.localizationNotes}</p>
                        </section>
                      </div>
                    </details>
                    <button
                      className="secondary-action generated-card-review-action"
                      type="button"
                      onClick={() => onOpenReview(getVariantKey(variant))}
                    >
                      Review this variant
                      <Send aria-hidden="true" />
                    </button>
                  </article>
                );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="generated-empty-state">
              <Layers3 aria-hidden="true" />
              <strong>No variant cards yet</strong>
              <p>Generate a fresh run from the campaign brief to populate this view.</p>
            </div>
          )}
        </section>
      ) : null}

      {activeView === "activity" ? (
        <section className="generated-panel generated-activity-view" aria-label="Generation activity">
          <div className="generated-section-header">
            <div>
              <span>Generation Activity</span>
              <strong>{latestVariantPack?.name ?? "No run recorded"}</strong>
            </div>
            <Activity aria-hidden="true" />
          </div>
          <div className="generation-activity-list">
            <article className={hasVariantPack ? "complete" : ""}>
              <span />
              <div>
                <strong>Generate channel-market variants</strong>
                <p>
                  {hasVariantPack
                    ? `${overallCounts.total} variants created from the brief.`
                    : "Waiting for the first generation run."}
                </p>
              </div>
            </article>
            <article className={hasVariantPack ? "complete" : ""}>
              <span />
              <div>
                <strong>Validate compliance</strong>
                <p>
                  {hasVariantPack
                    ? `${overallCounts.ready} ready, ${overallCounts.needsReview} need review, ${overallCounts.blocked} blocked.`
                    : "Compliance checks run after generation."}
                </p>
              </div>
            </article>
            <article className={shortlistedCount > 0 ? "complete" : ""}>
              <span />
              <div>
              <strong>Prepare review</strong>
              <p>
                {shortlistedCount > 0
                    ? `${shortlistedCount} candidates are in the compare set.`
                    : "Open Review to ask Mira for a focused compare set or add candidates yourself."}
                </p>
              </div>
            </article>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function WorkflowFlowNode({ data }: NodeProps<WorkflowNode>) {
  return (
    <article className="flow-node">
      <Handle className="node-handle" type="target" position={Position.Left} />
      <div className="flow-node-header">
        <p>{data.kicker}</p>
        <small>{data.state}</small>
      </div>
      <h3>{data.title}</h3>
      <div className="node-preview">
        {data.previewDataUrl ? (
          <img src={data.previewDataUrl} alt="" />
        ) : (
          <div className="node-empty">
            <Sparkles aria-hidden="true" />
            <span>
              {data.bodyText ?? data.description ?? "Select an asset to continue."}
            </span>
          </div>
        )}
      </div>
      {data.canRun ? (
        <button
          className="node-run-button"
          disabled={data.isRunning}
          onClick={data.onRun}
        >
          {data.isRunning ? "Running" : "Run Node"}
        </button>
      ) : null}
      {data.canOpenEditor ? (
        <button className="node-run-button secondary" onClick={data.onOpenEditor}>
          {data.editorLabel}
        </button>
      ) : null}
      {data.canViewVariants ? (
        <button className="node-run-button secondary" onClick={data.onViewVariants}>
          <Eye aria-hidden="true" />
          View variants
        </button>
      ) : null}
      <Handle className="node-handle" type="source" position={Position.Right} />
    </article>
  );
}

function getNodePreviewDataUrl(
  nodeId: string,
  workspace: ProjectWorkspace,
): string | undefined {
  const project = workspace.project;

  if (!project) {
    return undefined;
  }

  const flowNode = project.flow.nodes.find((node) => node.id === nodeId);
  const assetId = flowNode?.outputAssetIds.at(-1) ?? flowNode?.inputAssetIds.at(-1);
  const asset = project.assets.find((candidate) => candidate.id === assetId);

  return workspace.getPreviewDataUrl(asset);
}

function getNodeDescription(
  flowNode: { moduleId?: string; parameters: Record<string, unknown>; kind: string },
  workspace: ProjectWorkspace,
): string | undefined {
  if (flowNode.kind === "asset") {
    return String(flowNode.parameters.winningTheme ?? "Add a winning theme.");
  }

  if (flowNode.kind === "module") {
    return workspace.modules.find((module) => module.id === flowNode.moduleId)
      ?.description;
  }

  return "Generated variant packs and production outputs appear here.";
}

function getNodeBodyText(
  nodeId: string,
  workspace: ProjectWorkspace,
): string | undefined {
  const project = workspace.project;

  if (!project) {
    return undefined;
  }

  const flowNode = project.flow.nodes.find((node) => node.id === nodeId);
  const assetId = flowNode?.outputAssetIds.at(-1);
  const asset = project.assets.find((candidate) => candidate.id === assetId);

  if (!asset?.content) {
    return undefined;
  }

  return asset.content
    .split("\n")
    .filter(Boolean)
    .slice(0, 4)
    .join("\n");
}

function getNodeKicker(kind: string): string {
  if (kind === "asset") {
    return "Input";
  }

  if (kind === "module") {
    return "Approved Tool";
  }

  return "Output";
}

function getNodeTitle(
  flowNode: { id: string; kind: string; moduleId?: string; title: string },
  assetCount: number,
  selectedAssetName: string | undefined,
): string {
  if (flowNode.kind === "asset") {
    return selectedAssetName ?? flowNode.title;
  }

  if (flowNode.id === getCreativeVariantModuleNodeId()) {
    return "Variant Campaign";
  }

  if (flowNode.kind === "output") {
    return `${assetCount} project asset${assetCount === 1 ? "" : "s"}`;
  }

  return flowNode.title;
}

function getNodeEditorLabel(flowNode: { id: string; kind: string }): string {
  if (flowNode.id === getCreativeVariantModuleNodeId()) {
    return "Open campaign editor";
  }

  if (flowNode.kind === "output") {
    return "Open generated stage";
  }

  return "Open brief";
}

function getNodeState(status: string): string {
  return status[0].toUpperCase() + status.slice(1);
}

function updateCampaignField(
  workspace: ProjectWorkspace,
  fieldId: string,
  value: unknown,
) {
  if (fieldId === "targetVariants" && Array.isArray(value)) {
    const targets = value.filter(isRecord);
    const channels = uniqueNonEmpty(
      targets.map((target) => String(target.channel ?? "").trim()),
    );
    const markets = uniqueNonEmpty(
      targets.map((target) => String(target.market ?? "").trim()),
    );
    const locales = uniqueNonEmpty(
      targets.map((target) => String(target.language ?? "").trim()),
    );

    workspace.updateNodeParameters(getCreativeVariantModuleNodeId(), {
      targetVariants: value,
      channel: channels.join(", "),
      market: markets.join(", "),
      locale: locales.join(", "),
    });
    return;
  }

  workspace.updateNodeParameters(getCreativeVariantModuleNodeId(), {
    [fieldId]: value,
  });
}

function getBriefReadiness(
  parameters: Record<string, unknown>,
  assetCount: number,
): BriefReadiness {
  const targetVariants = getCampaignTargets(parameters);
  const checks = [
    {
      isReady: Boolean(formatBriefValue(parameters.winningTheme, "")),
      warning: "Winning theme is missing.",
      recommendation: "Load the VNG demo brief or enter the winning hook.",
    },
    {
      isReady: Boolean(formatBriefValue(parameters.brandGuidelines, "")),
      warning: "Brand and creative guidelines are missing.",
      recommendation: "Add protected, flexible, and forbidden creative rules.",
    },
    {
      isReady: assetCount > 0,
      warning: "No source creative asset is selected.",
      recommendation: "Import the winning creative or hero key visual.",
    },
    {
      isReady: targetVariants.length > 0,
      warning: "No channel-market target matrix is loaded.",
      recommendation: "Parse targets with ratios, copy limits, language, and CTA.",
    },
    {
      isReady: targetVariants.every(
        (target) => target.ratio && target.hookLimit && target.cta,
      ),
      warning: "Some targets are missing ratio, copy-length, or CTA constraints.",
      recommendation: "Complete the target table before final generation.",
    },
    {
      isReady: getAbTestDirections(parameters).length > 0,
      warning: "A/B test directions are not defined.",
      recommendation: "Add nostalgia, firepower, or squad-action hypotheses.",
    },
  ];
  const readyFields = checks.filter((check) => check.isReady).length;
  const warnings = checks
    .filter((check) => !check.isReady)
    .map((check) => check.warning);
  const recommendations = checks
    .filter((check) => !check.isReady)
    .map((check) => check.recommendation);

  return {
    canGenerate: checks.slice(0, 4).every((check) => check.isReady),
    percent: Math.round((readyFields / checks.length) * 100),
    recommendationCount: recommendations.length,
    recommendations:
      recommendations.length > 0
        ? recommendations
        : ["Brief is structured enough for a first generation pass."],
    readyFields,
    totalFields: checks.length,
    warningCount: warnings.length,
    warnings:
      warnings.length > 0
        ? warnings
        : ["No blocking brief issues detected for the current inputs."],
  };
}

function getCampaignTargets(parameters: Record<string, unknown>): CampaignTarget[] {
  return getCampaignTargetDrafts(parameters).filter(
    (target) => target.channel && target.market,
  );
}

function getCampaignTargetDrafts(
  parameters: Record<string, unknown>,
): CampaignTarget[] {
  const targets = parameters.targetVariants;

  if (!Array.isArray(targets)) {
    return [];
  }

  return targets
    .filter(isRecord)
    .map((target) => ({
      channel: String(target.channel ?? "").trim(),
      cta: getOptionalString(target.cta),
      hookLimit: getOptionalString(target.hookLimit),
      language: getOptionalString(target.language),
      market: String(target.market ?? "").trim(),
      notes: getStringList(target.notes),
      ratio: getOptionalString(target.ratio),
      tone: getOptionalString(target.tone),
    }));
}

function formatTargetPairSummary(targets: CampaignTarget[]): string {
  if (targets.length === 0) {
    return "Add at least one channel and market pair";
  }

  const visibleTargets = targets
    .slice(0, 4)
    .map((target) => `${target.channel} · ${target.market}`);
  const remainingCount = targets.length - visibleTargets.length;

  return `${visibleTargets.join(", ")}${remainingCount > 0 ? ` +${remainingCount} more` : ""}`;
}

function splitEditableList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function updateCampaignTarget(
  targets: CampaignTarget[],
  targetIndex: number,
  field: keyof Pick<
    CampaignTarget,
    "channel" | "market" | "ratio" | "language" | "hookLimit" | "cta"
  >,
  value: string,
): CampaignTarget[] {
  return targets.map((target, index) =>
    index === targetIndex ? { ...target, [field]: value } : target,
  );
}

function formatCampaignTargetField(
  field: "channel" | "market" | "ratio" | "language" | "hookLimit" | "cta",
): string {
  if (field === "hookLimit") {
    return "Copy limit";
  }

  return field[0].toUpperCase() + field.slice(1);
}

function createSuggestedTargetPair(
  targets: CampaignTarget[],
  channels: string[],
  markets: string[],
): CampaignTarget {
  const candidateChannels = uniqueNonEmpty([
    ...channels,
    "TikTok",
    "Facebook",
    "Social Feed",
    "YouTube",
  ]);
  const candidateMarkets = uniqueNonEmpty([
    ...markets,
    "Vietnam",
    "Thailand",
    "Indonesia",
    "Philippines",
  ]);
  const existingPairs = new Set(
    targets.map(
      (target) => `${target.channel.toLowerCase()}::${target.market.toLowerCase()}`,
    ),
  );
  const nextPair = candidateChannels
    .flatMap((channel) =>
      candidateMarkets.map((market) => ({ channel, market })),
    )
    .find(
      ({ channel, market }) =>
        !existingPairs.has(`${channel.toLowerCase()}::${market.toLowerCase()}`),
    ) ?? { channel: "TikTok", market: "Thailand" };
  const channelTemplate = targets.find(
    (target) => target.channel.toLowerCase() === nextPair.channel.toLowerCase(),
  );
  const marketTemplate = targets.find(
    (target) => target.market.toLowerCase() === nextPair.market.toLowerCase(),
  );

  return {
    channel: nextPair.channel,
    cta: marketTemplate?.cta ?? "Localized",
    hookLimit: channelTemplate?.hookLimit ?? "Review",
    language: marketTemplate?.language ?? "Localized",
    market: nextPair.market,
    notes: [],
    ratio: channelTemplate?.ratio ?? getDefaultRatioForChannel(nextPair.channel),
    tone: marketTemplate?.tone ?? channelTemplate?.tone ?? "Market appropriate",
  };
}

function getDefaultRatioForChannel(channel: string): string {
  const normalizedChannel = channel.toLowerCase();

  if (normalizedChannel.includes("tiktok")) {
    return "9:16";
  }

  if (normalizedChannel.includes("youtube")) {
    return "16:9";
  }

  if (normalizedChannel.includes("facebook")) {
    return "4:5";
  }

  return "1:1";
}

function getCampaignTarget(
  targets: CampaignTarget[],
  channel: string,
  market: string,
): CampaignTarget | undefined {
  return targets.find(
    (target) =>
      target.channel.toLowerCase() === channel.toLowerCase() &&
      target.market.toLowerCase() === market.toLowerCase(),
  );
}

function getAbTestDirections(
  parameters: Record<string, unknown>,
): Array<{ name: string; focus: string }> {
  const directions = parameters.abTestDirections;

  if (!Array.isArray(directions)) {
    return [];
  }

  return directions
    .filter(isRecord)
    .map((direction) => ({
      focus: String(direction.focus ?? "").trim(),
      name: String(direction.name ?? "").trim(),
    }))
    .filter((direction) => direction.name && direction.focus);
}

function getTargetChannels(
  targets: CampaignTarget[],
  parameters: Record<string, unknown>,
): string[] {
  return uniqueNonEmpty([
    ...targets.map((target) => target.channel),
    ...getStringList(parameters.channel),
  ]);
}

function getTargetMarkets(
  targets: CampaignTarget[],
  parameters: Record<string, unknown>,
): string[] {
  return uniqueNonEmpty([
    ...targets.map((target) => target.market),
    ...getStringList(parameters.market),
  ]);
}

function getCoverageChannels(
  variants: CreativeVariant[],
  targets: CampaignTarget[],
): string[] {
  return uniqueNonEmpty([
    ...targets.map((target) => target.channel),
    ...variants.map((variant) => variant.channel),
  ]);
}

function getCoverageMarkets(
  variants: CreativeVariant[],
  targets: CampaignTarget[],
): string[] {
  return uniqueNonEmpty([
    ...targets.map((target) => target.market),
    ...variants.map((variant) => variant.market),
  ]);
}

function getVariantFamilies(
  variants: CreativeVariant[],
  targets: CampaignTarget[],
): VariantFamily[] {
  const families = new Map<string, VariantFamily>();

  for (const target of targets) {
    const key = createCoverageKey(target.channel, target.market);
    families.set(key, {
      channel: target.channel,
      key,
      market: target.market,
      target,
      variants: [],
    });
  }

  for (const variant of variants) {
    const key = createCoverageKey(variant.channel, variant.market);
    const family = families.get(key) ?? {
      channel: variant.channel,
      key,
      market: variant.market,
      target: getCampaignTarget(targets, variant.channel, variant.market),
      variants: [],
    };

    family.variants.push(variant);
    families.set(key, family);
  }

  return [...families.values()].filter((family) => family.variants.length > 0);
}

function getFallbackTestDirections(
  variants: CreativeVariant[],
): Array<{ name: string; focus: string }> {
  return uniqueNonEmpty(variants.map((variant) => variant.angle))
    .slice(0, 3)
    .map((name) => ({
      name,
      focus: "Compare this creative angle against the same localized campaign brief.",
    }));
}

function getVariantStatusCounts(
  variants: CreativeVariant[],
  campaignMetadata: Record<string, unknown> | undefined,
): VariantStatusCounts {
  return variants.reduce<VariantStatusCounts>(
    (counts, variant) => {
      const compliance = createCreativeVariantComplianceReport(
        variant,
        campaignMetadata,
      );

      if (compliance.label === "Ready") {
        counts.ready += 1;
      } else if (compliance.label === "Blocked") {
        counts.blocked += 1;
      } else {
        counts.needsReview += 1;
      }

      counts.total += 1;
      return counts;
    },
    { blocked: 0, needsReview: 0, ready: 0, total: 0 },
  );
}

function getChannelRatioHint(channel: string, targets: CampaignTarget[]): string {
  const ratios = uniqueNonEmpty(
    targets
      .filter((target) => target.channel === channel)
      .map((target) => target.ratio ?? ""),
  );

  return ratios.join(", ") || "Target ratio";
}

function createCoverageKey(channel: string, market: string): string {
  return `${channel}:::${market}`;
}

function parseCoverageKey(
  key: string,
): { channel: string; market: string } | undefined {
  const [channel, market] = key.split(":::");

  if (!channel || !market) {
    return undefined;
  }

  return { channel, market };
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}

function getComplianceClassName(label: string): string {
  if (label === "Ready") {
    return "ready";
  }

  if (label === "Blocked") {
    return "blocked";
  }

  return "review";
}

function getScorePercent(score: ReturnType<typeof scoreCreativeVariant>): number {
  return Math.round((score.total / score.maxScore) * 100);
}

function formatCopyLength(hook: string, hookLimit: string | undefined): string {
  const maxLength = getHookLimitNumber(hookLimit);

  if (!maxLength) {
    return `${hook.length} chars`;
  }

  return `${hook.length} / ${maxLength} chars`;
}

function getHookLimitNumber(hookLimit: string | undefined): number | undefined {
  const match = hookLimit?.match(/\d+/);
  return match ? Number(match[0]) : undefined;
}

function formatPercent(value: number, total: number): string {
  if (total <= 0) {
    return "0%";
  }

  return `${Math.round((value / total) * 100)}%`;
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 1).trim()}...`;
}

function formatListSummary(items: string[], fallback: string): string {
  return items.length ? items.slice(0, 5).join(", ") : fallback;
}

function getStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String).map((item) => item.trim()).filter(Boolean);
  }

  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getOptionalString(value: unknown): string | undefined {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getVariantPackVariants(
  variantPack: AssetRecord | undefined,
): CreativeVariant[] {
  const variants = variantPack?.metadata.variants;

  return Array.isArray(variants) ? (variants as CreativeVariant[]) : [];
}

function getStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function formatBriefValue(value: unknown, fallback: string): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function getCampaignTargetCount(parameters: Record<string, unknown>) {
  const targetVariants = parameters.targetVariants;
  if (Array.isArray(targetVariants)) {
    return targetVariants.length;
  }

  const channels = countListItems(parameters.channel);
  const markets = countListItems(parameters.market);
  return channels > 0 && markets > 0 ? channels * markets : 0;
}

function getConfiguredVariantCount(parameters: Record<string, unknown>): number {
  const variantCount = Number(parameters.variantCount ?? 3);

  if (!Number.isFinite(variantCount) || variantCount < 1) {
    return 3;
  }

  return Math.round(variantCount);
}

function countListItems(value: unknown) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean).length;
}
