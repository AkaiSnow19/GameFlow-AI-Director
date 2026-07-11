import {
  addImportedImageAsset,
  attachFlowNodeOutputs,
  createEmptyProject,
  createCreativeVariantAutoShortlist,
  createMockDirectorModel,
  creativeVariantGeneratorModule,
  directorPlanSchema,
  getAssetPreviewDataUrl,
  getCreativeVariantModuleNodeId,
  getMockModuleNodeId,
  getRegisteredDirectorPlanToolSteps,
  getSelectedAsset,
  mockImageVersionModule,
  ModuleRegistry,
  planStepMentionsCreativeVariants,
  prepareVisualProductionModule,
  setFlowNodeFailed,
  setFlowNodeRunning,
  syncFoundationFlow,
  updateFlowNodeParameters,
  updateFlowNodePosition,
  type AssetRecord,
  type CampaignBriefPlanParameters,
  type CreativeVariant,
  type DirectorCampaignReviewCandidate,
  type DirectorCompositionAnalysis,
  type DirectorMessage,
  type DirectorModelConfig,
  type DirectorPlan,
  type DirectorTool,
  type FlowPosition,
  type ProjectRecord,
  type RegisteredWorkflowModule,
} from "@gameflow/core";
import {
  createBrowserProjectStore,
  createLocalOpenAiCompatibleDirector,
  listLocalOpenAiCompatibleModels,
  readImageFileAsImportedInput,
  type LocalModelInfo,
} from "@gameflow/local-runtime";
import { useEffect, useMemo, useState } from "react";
import {
  inferExplicitCampaignBriefUpdates,
  inferTargetPairEdits,
  isCreativeVariantRunRequest,
  type MiraChatStage,
  type TargetPairEditResult,
} from "./miraChatIntents";

const projectStore = createBrowserProjectStore();
const directorConfigStorageKey = "gameflow.directorConfig.v1";
const directorPlanStorageKey = "gameflow.directorPlan.v1";
const browserSafeLmStudioBaseUrl = "http://127.0.0.1:5173/lmstudio/v1";
const projectLoadTimeoutMs = 5000;

export type ProjectWorkspace = {
  project: ProjectRecord | null;
  selectedAsset: AssetRecord | undefined;
  selectedPreviewDataUrl: string | undefined;
  variantPacks: AssetRecord[];
  selectedVariantPack: AssetRecord | undefined;
  latestVariantPack: AssetRecord | undefined;
  modules: RegisteredWorkflowModule[];
  statusMessage: string;
  directorConfig: DirectorModelConfig;
  directorPlan: DirectorPlan | null;
  directorMessages: DirectorMessage[];
  localModels: LocalModelInfo[];
  isLoadingProject: boolean;
  isRunningModule: boolean;
  isDirectorBusy: boolean;
  miraReviewActivity: MiraReviewActivity | null;
  miraVariantFocus: MiraVariantFocus | null;
  createProject: () => void;
  resetProject: () => Promise<void>;
  resetCampaignRun: (parameters: Record<string, unknown>) => void;
  importImage: (file: File | undefined) => Promise<void>;
  removeImportedAsset: (assetId: string) => void;
  runMockModule: () => Promise<void>;
  runNode: (nodeId: string) => Promise<void>;
  selectAsset: (assetId: string) => void;
  selectVariantPack: (assetId: string) => void;
  moveNode: (nodeId: string, position: FlowPosition) => void;
  updateNodeParameters: (
    nodeId: string,
    parameters: Record<string, unknown>,
  ) => void;
  prepareVisualBrief: (variant: CreativeVariant) => Promise<void>;
  refineVariant: (
    variantPackAssetId: string,
    variantKey: string,
    variant: CreativeVariant,
    instruction: string,
  ) => Promise<void>;
  focusVariantForMira: (
    variantPackAssetId: string,
    variantKey: string,
    variant: CreativeVariant,
  ) => void;
  analyzeLayoutComposition: (
    imageDataUrl: string,
    variant: CreativeVariant,
    target: { layoutId: "9:16" | "4:5" | "1:1" | "16:9"; placement: string },
  ) => Promise<DirectorCompositionAnalysis>;
  appendDirectorConversation: (
    messages: Array<Pick<DirectorMessage, "sender" | "content">>,
  ) => void;
  updateDirectorConfig: (config: DirectorModelConfig) => void;
  refreshLocalModels: () => Promise<void>;
  proposeDirectorPlan: () => Promise<void>;
  sendDirectorMessage: (
    message: string,
    stageContext?: DirectorChatContext,
  ) => Promise<void>;
  runDirectorPlan: () => Promise<void>;
  updateVariantShortlist: (
    variantPackAssetId: string,
    variantKey: string,
    isShortlisted: boolean,
  ) => void;
  autoShortlistVariantPack: (
    variantPackAssetId: string,
    sourceVariantKeys?: string[],
    applyAsDraft?: boolean,
    selection?: number | VariantReviewSelectionConstraints,
  ) => Promise<VariantPackReviewResult>;
  setMiraReviewActivity: (activity: MiraReviewActivity | null) => void;
  approveMiraTestPlan: (variantPackAssetId: string) => void;
  getPreviewDataUrl: (asset: AssetRecord | undefined) => string | undefined;
};

export type DirectorChatContext = {
  stage: string;
  title: string;
  detail?: string;
  selectedVariantKey?: string;
};

export type MiraVariantFocus = {
  variantPackAssetId: string;
  variantKey: string;
  name: string;
  channel: string;
  market: string;
};

export type VariantPackReviewResult = {
  source: "ai" | "rules";
  summary: string;
  selectedVariantKeys: string[];
  selectedCandidates: VariantReviewSelectedCandidate[];
  selectedCount: number;
  reviewedCount: number;
  requestedMarketQuotas: Record<string, number>;
  fulfilledMarketQuotas: Record<string, number>;
  unmetConstraints: string[];
  fallbackReason?: string;
};

export type VariantReviewSelectionConstraints = {
  maxSelected?: number;
  marketQuotas?: Record<string, number>;
  targetPairs?: Array<{ channel: string; market: string }>;
};

export type VariantReviewSelectedCandidate = {
  variantKey: string;
  name: string;
  channel: string;
  market: string;
};

export type VariantReviewProjectUpdate = {
  variantPackAssetId: string;
  applyAsDraft: boolean;
  autoShortlist: ReturnType<typeof createCreativeVariantAutoShortlist>;
  scope: "compare-set" | "all-variants";
  reviewResult: VariantPackReviewResult;
  reviewedVariantKeys: string[];
  decisions: Array<Record<string, unknown>>;
  model: string;
  timestamp: string;
};

export type MiraReviewActivity = {
  status: "running" | "complete";
  summary: string;
  currentStep: string;
  completedSteps: number;
  totalSteps: number;
};

export function useProjectWorkspace(): ProjectWorkspace {
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [statusMessage, setStatusMessage] = useState("Loading local project.");
  const [directorConfig, setDirectorConfig] = useState<DirectorModelConfig>(() =>
    loadDirectorConfig(),
  );
  const [directorPlan, setDirectorPlan] = useState<DirectorPlan | null>(() =>
    loadDirectorPlan(),
  );
  const [localModels, setLocalModels] = useState<LocalModelInfo[]>([]);
  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const [isRunningModule, setIsRunningModule] = useState(false);
  const [isDirectorBusy, setIsDirectorBusy] = useState(false);
  const [miraReviewActivity, setMiraReviewActivity] =
    useState<MiraReviewActivity | null>(null);
  const [miraVariantFocus, setMiraVariantFocus] =
    useState<MiraVariantFocus | null>(null);
  const [selectedVariantPackId, setSelectedVariantPackId] = useState<string | null>(
    null,
  );

  const registry = useMemo(() => {
    const nextRegistry = new ModuleRegistry();
    nextRegistry.register(creativeVariantGeneratorModule);
    nextRegistry.register(prepareVisualProductionModule);
    nextRegistry.register(mockImageVersionModule);
    return nextRegistry;
  }, []);

  const selectedAsset = project ? getSelectedAsset(project) : undefined;
  const selectedPreviewDataUrl = project
    ? getAssetPreviewDataUrl(project, selectedAsset)
    : undefined;
  const variantPacks = useMemo(
    () =>
      project
        ? [...project.assets]
            .reverse()
            .filter((asset) => asset.metadata.type === "creative-variant-pack")
        : [],
    [project],
  );
  const latestVariantPack = variantPacks[0];
  const selectedVariantPack =
    variantPacks.find((asset) => asset.id === selectedVariantPackId) ??
    latestVariantPack;
  const modules = registry.list();
  const directorMessages = project?.directorMessages ?? [];

  useEffect(() => {
    if (!project || variantPacks.length === 0) {
      setSelectedVariantPackId(null);
      return;
    }

    if (
      selectedVariantPackId &&
      variantPacks.some((pack) => pack.id === selectedVariantPackId)
    ) {
      return;
    }

    setSelectedVariantPackId(variantPacks[0]?.id ?? null);
  }, [project, selectedVariantPackId, variantPacks]);

  useEffect(() => {
    let isMounted = true;

    withTimeout(
      projectStore.loadProject(),
      projectLoadTimeoutMs,
      "Local project restore timed out.",
    )
      .then((loadedProject) => {
        if (!isMounted) {
          return;
        }

        setProject(loadedProject ? syncFoundationFlow(loadedProject) : null);
        setStatusMessage(
          loadedProject
            ? "Project restored from local project storage."
            : "Create a project to begin.",
        );
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }

        setProject(null);
        setStatusMessage(
          "The saved local project could not be restored. Create a fresh project to continue.",
        );
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingProject(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!project || isLoadingProject) {
      return;
    }

    projectStore.saveProject(project).catch(() => {
      setStatusMessage(
        "The project could not be saved locally. Try removing large test assets.",
      );
    });
  }, [isLoadingProject, project]);

  useEffect(() => {
    window.localStorage.setItem(
      directorConfigStorageKey,
      JSON.stringify(directorConfig),
    );
  }, [directorConfig]);

  useEffect(() => {
    if (directorPlan) {
      window.localStorage.setItem(
        directorPlanStorageKey,
        JSON.stringify(directorPlan),
      );
      return;
    }

    window.localStorage.removeItem(directorPlanStorageKey);
  }, [directorPlan]);

  function createProject() {
    setProject(createEmptyProject("UA Variant Campaign"));
    setMiraReviewActivity(null);
    setStatusMessage("Project created. Generate a variant pack to begin.");
  }

  async function resetProject() {
    await projectStore.clearProject();
    setProject(null);
    setSelectedVariantPackId(null);
    setDirectorPlan(null);
    setMiraReviewActivity(null);
    setStatusMessage("Local project cleared.");
  }

  function resetCampaignRun(parameters: Record<string, unknown>) {
    const now = new Date();
    const timestamp = now.toISOString();
    const baseProject = project ?? createEmptyProject("UA Variant Campaign", now);
    const generatedAssetIds = new Set(
      baseProject.assets
        .filter(isCampaignRunOutputAsset)
        .map((asset) => asset.id),
    );
    const retainedAssets = baseProject.assets.filter(
      (asset) => !generatedAssetIds.has(asset.id),
    );
    const selectedAssetId = retainedAssets.some(
      (asset) => asset.id === baseProject.selectedAssetId,
    )
      ? baseProject.selectedAssetId
      : retainedAssets.find((asset) => asset.kind !== "metadata")?.id;
    const projectWithoutRunOutputs = syncFoundationFlow({
      ...baseProject,
      selectedAssetId,
      assets: retainedAssets,
      provenance: baseProject.provenance.filter(
        (record) => !generatedAssetIds.has(record.assetId),
      ),
      flow: {
        ...baseProject.flow,
        nodes: baseProject.flow.nodes.map((node) => {
          const outputAssetIds = node.outputAssetIds.filter(
            (assetId) => !generatedAssetIds.has(assetId),
          );
          const removedRunOutput =
            outputAssetIds.length !== node.outputAssetIds.length;

          return {
            ...node,
            outputAssetIds,
            status:
              node.id === getCreativeVariantModuleNodeId() || removedRunOutput
                ? "ready"
                : node.status,
            updatedAt:
              node.id === getCreativeVariantModuleNodeId() || removedRunOutput
                ? timestamp
                : node.updatedAt,
          };
        }),
      },
      updatedAt: timestamp,
    });

    setSelectedVariantPackId(null);
    setDirectorPlan(null);
    setMiraReviewActivity(null);
    setProject(
      syncFoundationFlow({
        ...projectWithoutRunOutputs,
        flow: {
          ...projectWithoutRunOutputs.flow,
          nodes: projectWithoutRunOutputs.flow.nodes.map((node) =>
            node.id === getCreativeVariantModuleNodeId()
              ? {
                  ...node,
                  outputAssetIds: [],
                  parameters,
                  status: "ready",
                  updatedAt: timestamp,
                }
              : node,
          ),
        },
        updatedAt: timestamp,
      }),
    );
    setStatusMessage(
      "Fresh VNG demo campaign loaded. Generated packs were cleared; source assets were preserved.",
    );
  }

  async function importImage(file: File | undefined) {
    if (!file || !project) {
      return;
    }

    try {
      const importedInput = await readImageFileAsImportedInput(file);
      setProject(addImportedImageAsset(project, importedInput));
      setStatusMessage(`${importedInput.originalFileName} imported.`);
    } catch (error) {
      setStatusMessage(toMessage(error));
    }
  }

  function removeImportedAsset(assetId: string) {
    if (!project) {
      return;
    }

    const asset = project.assets.find((candidate) => candidate.id === assetId);

    if (!asset) {
      setStatusMessage("That source asset is no longer available.");
      return;
    }

    if (asset.kind !== "image" || asset.status !== "imported") {
      setStatusMessage("Only imported source images can be removed here.");
      return;
    }

    const hasDependents = project.assets.some(
      (candidate) =>
        candidate.id !== asset.id && candidate.parentAssetIds.includes(asset.id),
    );

    if (hasDependents) {
      setStatusMessage(
        `${asset.name} is used by another asset and cannot be removed yet.`,
      );
      return;
    }

    const remainingAssets = project.assets.filter(
      (candidate) => candidate.id !== asset.id,
    );
    const nextSelectedAssetId =
      project.selectedAssetId === asset.id
        ? remainingAssets.find(
            (candidate) =>
              candidate.kind === "image" && candidate.status === "imported",
          )?.id
        : project.selectedAssetId;

    setProject(
      syncFoundationFlow({
        ...project,
        assets: remainingAssets,
        provenance: project.provenance.filter(
          (record) => record.assetId !== asset.id,
        ),
        selectedAssetId: nextSelectedAssetId,
        updatedAt: new Date().toISOString(),
      }),
    );
    setStatusMessage(`${asset.name} removed from source assets.`);
  }

  async function runMockModule() {
    await runNode(getMockModuleNodeId());
  }

  async function runNode(nodeId: string) {
    if (nodeId === getCreativeVariantModuleNodeId()) {
      await runCreativeVariantNode(nodeId);
      return;
    }

    if (nodeId === getMockModuleNodeId()) {
      await runMockImageNode(nodeId);
      return;
    }

    setStatusMessage("This node is not runnable yet.");
  }

  async function runCreativeVariantNode(nodeId: string): Promise<boolean> {
    if (!project) {
      setStatusMessage("Create a project before running the variant generator.");
      return false;
    }

    const flowNode = project.flow.nodes.find((node) => node.id === nodeId);

    if (!flowNode) {
      setStatusMessage("This node is not runnable yet.");
      return false;
    }

    setIsRunningModule(true);
    const runningProject = setFlowNodeRunning(project, nodeId);
    setProject(runningProject);

    try {
      const module = registry.get(creativeVariantGeneratorModule.id);
      const result = await module.execute(flowNode.parameters, {
        project: runningProject,
      });
      setSelectedVariantPackId(result.createdAssetIds[0] ?? null);
      setProject(attachFlowNodeOutputs(result.project, nodeId, result.createdAssetIds));
      setStatusMessage(result.message);
      return true;
    } catch (error) {
      setProject(setFlowNodeFailed(runningProject, nodeId, toMessage(error)));
      setStatusMessage(toMessage(error));
      return false;
    } finally {
      setIsRunningModule(false);
    }
  }

  async function runMockImageNode(nodeId: string) {
    if (!project || !selectedAsset) {
      setStatusMessage("Import an image before running the mock workflow.");
      return;
    }

    setIsRunningModule(true);
    const runningProject = setFlowNodeRunning(project, nodeId);
    setProject(runningProject);

    try {
      const module = registry.get(mockImageVersionModule.id);
      const result = await module.execute(
        {
          sourceAssetId: selectedAsset.id,
          instruction: "Prepare a versioned output for the next workflow step.",
        },
        { project: runningProject },
      );
      setProject(attachFlowNodeOutputs(result.project, nodeId, result.createdAssetIds));
      setStatusMessage(result.message);
    } catch (error) {
      setProject(setFlowNodeFailed(runningProject, nodeId, toMessage(error)));
      setStatusMessage(toMessage(error));
    } finally {
      setIsRunningModule(false);
    }
  }

  function selectAsset(assetId: string) {
    if (!project) {
      return;
    }

    setProject(
      syncFoundationFlow({
        ...project,
        selectedAssetId: assetId,
        updatedAt: new Date().toISOString(),
      }),
    );
  }

  function selectVariantPack(assetId: string) {
    setSelectedVariantPackId(assetId);
  }

  function moveNode(nodeId: string, position: FlowPosition) {
    if (!project) {
      return;
    }

    setProject(updateFlowNodePosition(project, nodeId, position));
  }

  function updateNodeParameters(
    nodeId: string,
    parameters: Record<string, unknown>,
  ) {
    if (!project) {
      return;
    }

    setProject(updateFlowNodeParameters(project, nodeId, parameters));
  }

  async function prepareVisualBrief(variant: CreativeVariant) {
    if (!project || !selectedVariantPack) {
      setStatusMessage("Generate a variant pack before preparing visual briefs.");
      return;
    }

    setIsRunningModule(true);

    try {
      const module = registry.get(prepareVisualProductionModule.id);
      const result = await module.execute(
        {
          parentVariantPackAssetId: selectedVariantPack.id,
          variantName: variant.name,
          angle: variant.angle,
          hook: variant.hook,
          conceptBrief: variant.conceptBrief,
          shotList: variant.shotList,
          renderDirection: variant.renderDirection,
          comfyPromptDirection: variant.comfyPromptDirection,
          channel: variant.channel,
          market: variant.market,
          locale: String(selectedVariantPack.metadata.locale ?? "Unknown locale"),
        },
        { project },
      );

      setProject(syncFoundationFlow(result.project));
      setStatusMessage(result.message);
    } catch (error) {
      setStatusMessage(toMessage(error));
    } finally {
      setIsRunningModule(false);
    }
  }

  async function refineVariant(
    variantPackAssetId: string,
    variantKey: string,
    variant: CreativeVariant,
    instruction: string,
  ) {
    const trimmedInstruction = instruction.trim();

    if (!trimmedInstruction) {
      return;
    }

    if (!project) {
      setStatusMessage("Create a project before refining variants.");
      return;
    }

    setIsDirectorBusy(true);

    try {
      const director =
        directorConfig.provider === "local-openai-compatible"
          ? createLocalOpenAiCompatibleDirector(directorConfig)
          : createMockDirectorModel();
      const revision = await director.reviseVariant({
        variant,
        instruction: trimmedInstruction,
        context: createDirectorContext(project, modules),
      });
      const revisedVariant: CreativeVariant = {
        ...revision.revisedVariant,
        name: variant.name,
        channel: variant.channel,
        market: variant.market,
      };
      const updatedProject = replaceVariantInPack(
        project,
        variantPackAssetId,
        variantKey,
        revisedVariant,
      );

      setProject(
        appendDirectorMessages(updatedProject, [
          createDirectorMessage("user", trimmedInstruction),
          createDirectorMessage(
            "director",
            `Refined selected variant.\n\n${revision.summary}`,
          ),
        ]),
      );
      setMiraVariantFocus({
        variantPackAssetId,
        variantKey: getVariantKey(revisedVariant),
        name: revisedVariant.name,
        channel: revisedVariant.channel,
        market: revisedVariant.market,
      });
      setStatusMessage("Mira refined the selected variant.");
    } catch (error) {
      setStatusMessage(toMessage(error));
    } finally {
      setIsDirectorBusy(false);
    }
  }

  function focusVariantForMira(
    variantPackAssetId: string,
    variantKey: string,
    variant: CreativeVariant,
  ) {
    setMiraVariantFocus({
      variantPackAssetId,
      variantKey,
      name: variant.name,
      channel: variant.channel,
      market: variant.market,
    });
    setStatusMessage(
      `${variant.name} is selected for Mira. Describe the creative change in chat.`,
    );
  }

  async function analyzeLayoutComposition(
    imageDataUrl: string,
    variant: CreativeVariant,
    target: { layoutId: "9:16" | "4:5" | "1:1" | "16:9"; placement: string },
  ): Promise<DirectorCompositionAnalysis> {
    if (!project) {
      throw new Error("Create a project before asking Mira to analyze a layout.");
    }

    if (directorConfig.provider !== "local-openai-compatible") {
      throw new Error(
        "Connect a local vision model in Mira settings before asking for an image-based composition proposal.",
      );
    }

    setIsDirectorBusy(true);

    try {
      const director = createLocalOpenAiCompatibleDirector(directorConfig);
      const proposal = await director.analyzeComposition({
        imageDataUrl,
        variant,
        target,
        context: createDirectorContext(project, modules),
      });

      setStatusMessage("Mira prepared character-aware crop proposals for all formats.");
      return proposal;
    } catch (error) {
      const message = toCompositionUserMessage(error);
      setStatusMessage(message);
      throw new Error(message);
    } finally {
      setIsDirectorBusy(false);
    }
  }

  function updateDirectorConfig(config: DirectorModelConfig) {
    setDirectorConfig(normalizeDirectorConfig(config));
  }

  async function refreshLocalModels() {
    if (!directorConfig.baseUrl) {
      setStatusMessage("Set the local server URL before listing models.");
      return;
    }

    try {
      const models = await listLocalOpenAiCompatibleModels(directorConfig.baseUrl);
      setLocalModels(models);
      setStatusMessage(
        `Found ${models.length} local model${models.length === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      setStatusMessage(toMessage(error));
    }
  }

  async function proposeDirectorPlan() {
    if (!project) {
      setStatusMessage("Create a project before asking the Director.");
      return;
    }

    setIsDirectorBusy(true);

    try {
      const director =
        directorConfig.provider === "local-openai-compatible"
          ? createLocalOpenAiCompatibleDirector(directorConfig)
          : createMockDirectorModel();
      const plan = await director.proposePlan({
        userRequest: createDirectorUserRequest(project),
        context: createDirectorContext(project, modules),
      });
      setDirectorPlan(plan);
      setStatusMessage("Director plan ready.");
    } catch (error) {
      setStatusMessage(toMessage(error));
    } finally {
      setIsDirectorBusy(false);
    }
  }

  async function sendDirectorMessage(
    message: string,
    stageContext?: DirectorChatContext,
  ) {
    const trimmedMessage = message.trim();

    if (!trimmedMessage) {
      return;
    }

    if (!project) {
      setStatusMessage("Create a project before chatting with Mira.");
      return;
    }

    const activePack = selectedVariantPack ?? latestVariantPack;
    const stageName = stageContext?.stage.trim().toLowerCase() ?? "";
    const chatStage = normalizeMiraChatStage(stageName);

    if (
      activePack &&
      chatStage === "review" &&
      miraVariantFocus?.variantPackAssetId === activePack.id &&
      isMiraVariantRefinementRequest(trimmedMessage) &&
      !isMiraReviewStageRequest(trimmedMessage)
    ) {
      const focusedVariant = getAssetVariants(activePack).find(
        (variant) => getVariantKey(variant) === miraVariantFocus.variantKey,
      );

      if (focusedVariant) {
        await refineVariant(
          activePack.id,
          miraVariantFocus.variantKey,
          focusedVariant,
          trimmedMessage,
        );
        return;
      }
    }

    if (
      chatStage &&
      isCreativeVariantRunRequest(trimmedMessage, chatStage)
    ) {
      setIsDirectorBusy(true);
      const didRun = await runCreativeVariantNode(
        getCreativeVariantModuleNodeId(),
      );
      const directorReply = didRun
        ? "Done — I ran Generate Creative Variants with the current validated brief. Open Generated Variants to inspect the new pack."
        : "I could not start generation from the current brief. Resolve the readiness message in Input / Brief, then ask me to run it again.";

      setProject((currentProject) =>
        currentProject
          ? appendDirectorMessages(currentProject, [
              createDirectorMessage("user", trimmedMessage),
              createDirectorMessage("director", directorReply),
            ])
          : currentProject,
      );
      setIsDirectorBusy(false);
      setStatusMessage(directorReply);
      return;
    }

    if (chatStage === "brief" || chatStage === "variants") {
      const currentCampaignParameters = getCampaignParameters(project);
      const targetPairEdit = inferTargetPairEdits(
        trimmedMessage,
        currentCampaignParameters,
      );
      const explicitCampaignUpdates = inferExplicitCampaignBriefUpdates(
        trimmedMessage,
      );
      const directCampaignUpdates: CampaignBriefPlanParameters = {
        ...explicitCampaignUpdates,
        ...targetPairEdit?.campaignUpdates,
      };

      if (targetPairEdit || hasCampaignUpdates(explicitCampaignUpdates)) {
        const updatedProject = targetPairEdit?.changed || hasCampaignUpdates(explicitCampaignUpdates)
          ? applyCampaignUpdates(project, directCampaignUpdates)
          : project;
        const directorReply = formatDirectCampaignEditReply(
          currentCampaignParameters,
          directCampaignUpdates,
          targetPairEdit,
        );

        setProject(
          appendDirectorMessages(updatedProject, [
            createDirectorMessage("user", trimmedMessage),
            createDirectorMessage("director", directorReply),
          ]),
        );
        setStatusMessage(directorReply);
        return;
      }
    }

    if (
      activePack &&
      isMiraReviewStageRequest(trimmedMessage) &&
      (stageName === "review" || stageName === "approve")
    ) {
      const packVariants = getAssetVariants(activePack);
      const compareKeys = getShortlistedVariantKeys(activePack);
      const isApprovalReview = stageName === "approve" && compareKeys.length > 0;
      const sourceKeys = isApprovalReview ? compareKeys : undefined;
      const requestedSelectionConstraints = getRequestedReviewSelectionConstraints(
        trimmedMessage,
        packVariants.map((variant) => variant.market),
        packVariants,
      );
      const selectionConstraints = isApprovalReview
        ? preserveArtistCompareSetByDefault(
            requestedSelectionConstraints,
            compareKeys.length,
          )
        : requestedSelectionConstraints;
      const shouldApplySelection =
        !isApprovalReview || shouldApplyMiraSelectionToCompareSet(trimmedMessage);

      setMiraReviewActivity({
        status: "running",
        summary: isApprovalReview
          ? `Comparing ${compareKeys.length} candidate${compareKeys.length === 1 ? "" : "s"} for the A/B plan.`
          : "Reviewing the generated pack and building a focused candidate draft.",
        currentStep: "Reading candidates and campaign constraints",
        completedSteps: 1,
        totalSteps: 3,
      });

      const result = await autoShortlistVariantPack(
        activePack.id,
        sourceKeys,
        shouldApplySelection,
        selectionConstraints,
      );
      const directorReply = formatReviewChatReply(
        result,
        isApprovalReview,
        shouldApplySelection,
      );

      setProject((currentProject) =>
        currentProject
          ? appendDirectorMessages(currentProject, [
              createDirectorMessage("user", trimmedMessage),
              createDirectorMessage("director", directorReply),
            ])
          : currentProject,
      );
      setMiraReviewActivity({
        status: "complete",
        summary: directorReply,
        currentStep: "Recommendation ready",
        completedSteps: 3,
        totalSteps: 3,
      });
      setStatusMessage(directorReply);
      return;
    }

    const mayUpdateBrief =
      !stageName ||
      stageName === "input / brief" ||
      stageName === "brief" ||
      stageName === "variants" ||
      stageName === "generated variants";
    const currentCampaignParameters = getCampaignParameters(project);
    const inferredCampaignUpdates =
      mayUpdateBrief && !isMiraReviewRequest(trimmedMessage)
        ? inferCampaignUpdatesFromMessage(
            trimmedMessage,
            currentCampaignParameters,
          )
        : {};

    setIsDirectorBusy(true);
    const userMessage = createDirectorMessage("user", trimmedMessage);
    const projectWithUserMessage = appendDirectorMessages(project, [userMessage]);
    setProject(projectWithUserMessage);

    try {
      const director =
        directorConfig.provider === "local-openai-compatible"
          ? createLocalOpenAiCompatibleDirector(directorConfig)
          : createMockDirectorModel();
      const stagePrompt = stageContext
        ? `Current workspace stage: ${stageContext.stage}. Current task: ${stageContext.title}.${stageContext.detail ? ` ${stageContext.detail}` : ""}`
        : "";
      const contextualMessage = stagePrompt
        ? `${stagePrompt}\n\nUser request: ${trimmedMessage}`
        : trimmedMessage;
      const plan = directorPlan
        ? await director.revisePlan({
            currentPlan: directorPlan,
            feedback: contextualMessage,
            context: createDirectorContext(projectWithUserMessage, modules),
          })
        : await director.proposePlan({
            userRequest: `${createDirectorUserRequest(projectWithUserMessage)}\n\n${contextualMessage}`,
            context: createDirectorContext(projectWithUserMessage, modules),
          });
      const campaignUpdates = mayUpdateBrief
        ? {
            ...plan.campaignUpdates,
            ...inferredCampaignUpdates,
          }
        : {};
      const directorMessage = createDirectorMessage(
        "director",
        formatDirectorChatResponse(
          plan.summary,
          createCampaignUpdateSummary(
            currentCampaignParameters,
            campaignUpdates,
          ),
        ),
      );
      const projectWithCampaignUpdates = applyCampaignUpdates(
        projectWithUserMessage,
        campaignUpdates,
      );

      setDirectorPlan(plan);
      setProject(
        appendDirectorMessages(projectWithCampaignUpdates, [directorMessage]),
      );
      setStatusMessage(
        hasCampaignUpdates(campaignUpdates)
          ? "Mira revised the plan and updated the campaign brief."
          : "Mira revised the plan.",
      );
    } catch (error) {
      const directorErrorMessage = toDirectorUserMessage(error);
      const canApplySafeFallback = hasCampaignUpdates(inferredCampaignUpdates);
      const fallbackMessage = canApplySafeFallback
        ? formatDirectorChatResponse(
            "The local model did not return a complete plan, but I applied the brief changes that could be validated directly from your request.",
            createCampaignUpdateSummary(
              currentCampaignParameters,
              inferredCampaignUpdates,
            ),
          )
        : directorErrorMessage;
      const fallbackProject = canApplySafeFallback
        ? applyCampaignUpdates(projectWithUserMessage, inferredCampaignUpdates)
        : projectWithUserMessage;

      setProject(
        appendDirectorMessages(fallbackProject, [
          createDirectorMessage("director", fallbackMessage),
        ]),
      );
      setStatusMessage(fallbackMessage);
    } finally {
      setIsDirectorBusy(false);
    }
  }

  function appendDirectorConversation(
    messages: Array<Pick<DirectorMessage, "sender" | "content">>,
  ) {
    const validMessages = messages
      .map((message) => ({
        content: message.content.trim(),
        sender: message.sender,
      }))
      .filter((message) => message.content.length > 0);

    if (!validMessages.length) {
      return;
    }

    setProject((currentProject) =>
      currentProject
        ? appendDirectorMessages(
            currentProject,
            validMessages.map((message) =>
              createDirectorMessage(message.sender, message.content),
            ),
          )
        : currentProject,
    );
  }

  async function runDirectorPlan() {
    if (!project) {
      setStatusMessage("Create a project before running Mira's plan.");
      return;
    }

    if (!directorPlan) {
      setStatusMessage("Ask Mira for a plan before running it.");
      return;
    }

    const registeredSteps = getRegisteredDirectorPlanToolSteps(
      directorPlan,
      modules,
    );
    const hasRegisteredVariantStep = registeredSteps.some(
      ({ module }) => module.id === creativeVariantGeneratorModule.id,
    );
    const hasInferredVariantStep = directorPlan.steps.some(
      planStepMentionsCreativeVariants,
    );

    if (!hasRegisteredVariantStep && !hasInferredVariantStep) {
      setStatusMessage(
        "Mira's plan does not include a runnable approved variant generator step.",
      );
      return;
    }

    const didRun = await runCreativeVariantNode(getCreativeVariantModuleNodeId());

    if (!didRun) {
      return;
    }

    setStatusMessage(
      "Mira ran Generate Creative Variants. Review the variants, then prepare visual briefs for the winners.",
    );
  }

  function updateVariantShortlist(
    variantPackAssetId: string,
    variantKey: string,
    isShortlisted: boolean,
  ) {
    if (!project) {
      return;
    }

    const timestamp = new Date().toISOString();
    setProject({
      ...project,
      assets: project.assets.map((asset) => {
        if (asset.id !== variantPackAssetId) {
          return asset;
        }

        const existingKeys = getShortlistedVariantKeys(asset);
        const nextKeys = isShortlisted
          ? [...new Set([...existingKeys, variantKey])]
          : existingKeys.filter((key) => key !== variantKey);

        return {
          ...asset,
          metadata: {
            ...asset.metadata,
            shortlistedVariantKeys: nextKeys,
            approvedTestPlan: undefined,
          },
          updatedAt: timestamp,
        };
      }),
      updatedAt: timestamp,
    });
    setStatusMessage(
      isShortlisted
        ? "Added the selected variant to the compare set."
        : "Removed the selected variant from the compare set.",
    );
  }

  async function autoShortlistVariantPack(
    variantPackAssetId: string,
    sourceVariantKeys?: string[],
    applyAsDraft = false,
    selection: number | VariantReviewSelectionConstraints = {},
  ): Promise<VariantPackReviewResult> {
    const selectionConstraints =
      typeof selection === "number" ? { maxSelected: selection } : selection;

    if (!project) {
      return {
        source: "rules",
        summary: "Create a project before reviewing variants.",
        selectedVariantKeys: [],
        selectedCandidates: [],
        selectedCount: 0,
        reviewedCount: 0,
        requestedMarketQuotas: {},
        fulfilledMarketQuotas: {},
        unmetConstraints: [],
      };
    }

    const targetAsset = project.assets.find((asset) => asset.id === variantPackAssetId);

    if (!targetAsset) {
      return {
        source: "rules",
        summary: "The selected variant pack could not be found.",
        selectedVariantKeys: [],
        selectedCandidates: [],
        selectedCount: 0,
        reviewedCount: 0,
        requestedMarketQuotas: {},
        fulfilledMarketQuotas: {},
        unmetConstraints: [],
      };
    }

    const sourceKeySet = sourceVariantKeys?.length
      ? new Set(sourceVariantKeys)
      : undefined;
    const variants = getAssetVariants(targetAsset).filter(
      (variant) => !sourceKeySet || sourceKeySet.has(getVariantKey(variant)),
    );
    const autoShortlist = createCreativeVariantAutoShortlist(
      variants,
      targetAsset.metadata,
    );
    const maxSelected = Math.min(
      variants.length,
      Math.max(
        1,
        Number.isFinite(selectionConstraints.maxSelected)
          ? Math.floor(selectionConstraints.maxSelected as number)
          : autoShortlist.summary.maxSelected,
      ),
    );
    let selectedVariantKeys = autoShortlist.shortlistedVariantKeys.slice(
      0,
      maxSelected,
    );
    let reviewSource: VariantPackReviewResult["source"] = "rules";
    let reviewSummary = `Mira rule review recommends ${selectedVariantKeys.length} candidate${selectedVariantKeys.length === 1 ? "" : "s"} for the next decision.`;
    let fallbackReason: string | undefined;
    let directorReviewDecisions: Array<Record<string, unknown>> = [];

    if (
      directorConfig.provider === "local-openai-compatible" &&
      autoShortlist.recommendations.length
    ) {
      setIsDirectorBusy(true);

      try {
        const director = createLocalOpenAiCompatibleDirector(directorConfig);
        const directorReview = await director.reviewCampaign({
          campaign: createCampaignReviewMetadata(targetAsset),
          candidates: createCampaignReviewCandidates(autoShortlist, variants),
          maxSelected,
          context: createDirectorContext(project, modules),
        });
        const validKeys = validateDirectorSelectedVariantKeys(
          directorReview.selectedVariantKeys,
          variants,
          maxSelected,
        );

        if (!validKeys.length) {
          throw new Error(
            "The local model did not select any valid variants from the candidate list.",
          );
        }

        selectedVariantKeys = validKeys;
        reviewSource = "ai";
        reviewSummary = directorReview.summary;
        directorReviewDecisions = directorReview.decisions;
      } catch (error) {
        fallbackReason = toDirectorUserMessage(error);
        reviewSummary = `Mira AI review was unavailable, so the local rule review recommends ${selectedVariantKeys.length} candidate${selectedVariantKeys.length === 1 ? "" : "s"}.`;
      } finally {
        setIsDirectorBusy(false);
      }
    }

    const constrainedSelection = applyReviewSelectionConstraints(
      selectedVariantKeys,
      variants,
      autoShortlist.recommendations,
      {
        ...selectionConstraints,
        maxSelected,
      },
    );
    selectedVariantKeys = constrainedSelection.selectedVariantKeys;

    if (Object.keys(constrainedSelection.requestedMarketQuotas).length) {
      reviewSummary = `${reviewSummary} ${formatMarketQuotaSummary(
        constrainedSelection.requestedMarketQuotas,
        constrainedSelection.fulfilledMarketQuotas,
      )}`;
    }

    const timestamp = new Date().toISOString();
    const selectedCandidates = createSelectedReviewCandidates(
      selectedVariantKeys,
      variants,
    );
    const reviewResult: VariantPackReviewResult = {
      source: reviewSource,
      summary: reviewSummary,
      selectedVariantKeys,
      selectedCandidates,
      selectedCount: selectedVariantKeys.length,
      reviewedCount: variants.length,
      requestedMarketQuotas: constrainedSelection.requestedMarketQuotas,
      fulfilledMarketQuotas: constrainedSelection.fulfilledMarketQuotas,
      unmetConstraints: constrainedSelection.unmetConstraints,
      fallbackReason,
    };

    setProject((currentProject) =>
      currentProject
        ? applyVariantReviewToProject(currentProject, {
            variantPackAssetId,
            applyAsDraft,
            autoShortlist,
            scope: sourceKeySet ? "compare-set" : "all-variants",
            reviewResult,
            reviewedVariantKeys: variants.map(getVariantKey),
            decisions: directorReviewDecisions,
            model:
              reviewSource === "ai"
                ? (directorConfig.model ?? "configured-local-model")
                : "local-rule-review",
            timestamp,
          })
        : currentProject,
    );
    setStatusMessage(
      `${reviewSource === "ai" ? "Mira AI" : "Mira rule"} reviewed ${variants.length} ${sourceKeySet ? "selected" : "generated"} variant${variants.length === 1 ? "" : "s"} and ${applyAsDraft ? "prepared" : "recommended"} ${selectedVariantKeys.length} draft candidate${selectedVariantKeys.length === 1 ? "" : "s"}.`,
    );
    return reviewResult;
  }

  function approveMiraTestPlan(variantPackAssetId: string) {
    if (!project) {
      return;
    }

    const targetAsset = project.assets.find(
      (asset) => asset.id === variantPackAssetId,
    );
    const currentCompareSet = targetAsset
      ? getShortlistedVariantKeys(targetAsset)
      : [];
    const recommendedCandidateKeys = targetAsset
      ? getStoredMiraSelectedVariantKeys(targetAsset, currentCompareSet)
      : [];

    if (
      !targetAsset ||
      !currentCompareSet.length ||
      !recommendedCandidateKeys.length ||
      !doesStoredMiraReviewMatchCompareSet(targetAsset, currentCompareSet)
    ) {
      setStatusMessage(
        "Ask Mira to review the current candidate draft before approving the A/B plan.",
      );
      return;
    }

    const timestamp = new Date().toISOString();
    setProject({
      ...project,
      assets: project.assets.map((asset) => {
        if (asset.id !== variantPackAssetId) {
          return asset;
        }

        const compareSet = getShortlistedVariantKeys(asset);
        const finalCandidates = getStoredMiraSelectedVariantKeys(asset, compareSet);
        if (!finalCandidates.length) {
          return asset;
        }

        return {
          ...asset,
          metadata: {
            ...asset.metadata,
            approvedTestPlan: {
              approvedAt: timestamp,
              candidateKeys: finalCandidates,
              source: "artist-approved",
            },
          },
          updatedAt: timestamp,
        };
      }),
      updatedAt: timestamp,
    });
    setStatusMessage(
      `A/B test plan approved with ${recommendedCandidateKeys.length} candidate${recommendedCandidateKeys.length === 1 ? "" : "s"}. Move the approved set into Layout when ready.`,
    );
  }

  function getPreviewDataUrl(asset: AssetRecord | undefined) {
    return project ? getAssetPreviewDataUrl(project, asset) : undefined;
  }

  return {
    project,
    selectedAsset,
    selectedPreviewDataUrl,
    variantPacks,
    selectedVariantPack,
    latestVariantPack,
    modules,
    statusMessage,
    directorConfig,
    directorPlan,
    directorMessages,
    localModels,
    isLoadingProject,
    isRunningModule,
    isDirectorBusy,
    miraReviewActivity,
    miraVariantFocus,
    createProject,
    resetProject,
    resetCampaignRun,
    importImage,
    removeImportedAsset,
    runMockModule,
    runNode,
    selectAsset,
    selectVariantPack,
    moveNode,
    updateNodeParameters,
    prepareVisualBrief,
    refineVariant,
    focusVariantForMira,
    analyzeLayoutComposition,
    appendDirectorConversation,
    updateDirectorConfig,
    refreshLocalModels,
    proposeDirectorPlan,
    sendDirectorMessage,
    runDirectorPlan,
    updateVariantShortlist,
    autoShortlistVariantPack,
    setMiraReviewActivity,
    approveMiraTestPlan,
    getPreviewDataUrl,
  };
}

export function applyVariantReviewToProject(
  project: ProjectRecord,
  update: VariantReviewProjectUpdate,
): ProjectRecord {
  const {
    variantPackAssetId,
    applyAsDraft,
    autoShortlist,
    scope,
    reviewResult,
    reviewedVariantKeys,
    decisions,
    model,
    timestamp,
  } = update;

  return {
    ...project,
    assets: project.assets.map((asset) =>
      asset.id === variantPackAssetId
        ? {
            ...asset,
            metadata: {
              ...asset.metadata,
              shortlistedVariantKeys: applyAsDraft
                ? reviewResult.selectedVariantKeys
                : asset.metadata.shortlistedVariantKeys,
              approvedTestPlan: undefined,
              autoShortlist,
              autoShortlistSource: scope,
              miraCampaignReview: {
                scope,
                source: reviewResult.source,
                summary: reviewResult.summary,
                selectedVariantKeys: reviewResult.selectedVariantKeys,
                selectedCandidates: reviewResult.selectedCandidates,
                reviewedVariantKeys,
                reviewedVariantCount: reviewResult.reviewedCount,
                requestedMarketQuotas: reviewResult.requestedMarketQuotas,
                fulfilledMarketQuotas: reviewResult.fulfilledMarketQuotas,
                unmetConstraints: reviewResult.unmetConstraints,
                decisions,
                fallbackReason: reviewResult.fallbackReason,
                model,
                createdAt: timestamp,
              },
            },
            updatedAt: timestamp,
          }
        : asset,
    ),
    updatedAt: timestamp,
  };
}

function getShortlistedVariantKeys(asset: AssetRecord): string[] {
  const keys = asset.metadata.shortlistedVariantKeys;

  if (!Array.isArray(keys)) {
    return [];
  }

  const variantKeys = new Set(getAssetVariants(asset).map(getVariantKey));

  return [...new Set(keys.filter((key): key is string => typeof key === "string"))]
    .filter((key) => variantKeys.has(key));
}

function getStoredMiraSelectedVariantKeys(
  asset: AssetRecord,
  compareSet: string[],
): string[] {
  const review = asset.metadata.miraCampaignReview;

  if (
    typeof review !== "object" ||
    review === null ||
    !Array.isArray((review as { selectedVariantKeys?: unknown }).selectedVariantKeys)
  ) {
    return [];
  }

  const compareKeys = new Set(compareSet);

  return [
    ...new Set(
      (review as { selectedVariantKeys: unknown[] }).selectedVariantKeys.filter(
        (key): key is string => typeof key === "string" && compareKeys.has(key),
      ),
    ),
  ];
}

function doesStoredMiraReviewMatchCompareSet(
  asset: AssetRecord,
  compareSet: string[],
): boolean {
  const review = asset.metadata.miraCampaignReview;

  if (
    typeof review !== "object" ||
    review === null
  ) {
    return false;
  }

  const rawSelectedKeys = (review as { selectedVariantKeys?: unknown })
    .selectedVariantKeys;
  const rawReviewedKeys = Array.isArray(
    (review as { reviewedVariantKeys?: unknown }).reviewedVariantKeys,
  )
    ? (review as { reviewedVariantKeys: unknown[] }).reviewedVariantKeys
    : rawSelectedKeys;
  const selectedKeys = Array.isArray(rawSelectedKeys)
    ? [
        ...new Set(
          rawSelectedKeys.filter(
            (key): key is string => typeof key === "string" && Boolean(key),
          ),
        ),
      ]
    : [];
  const reviewedKeys = Array.isArray(rawReviewedKeys)
    ? [
        ...new Set(
          rawReviewedKeys.filter(
            (key): key is string => typeof key === "string" && Boolean(key),
          ),
        ),
      ]
    : [];
  const compareKeys = new Set(compareSet);
  const matchesCompareSet = (keys: string[]) =>
    keys.length > 0 &&
    keys.length === compareKeys.size &&
    keys.every((key) => compareKeys.has(key));

  return matchesCompareSet(selectedKeys) || matchesCompareSet(reviewedKeys);
}

function isCampaignRunOutputAsset(asset: AssetRecord): boolean {
  return (
    asset.metadata.type === "creative-variant-pack" ||
    asset.metadata.type === "visual-production-brief"
  );
}

function replaceVariantInPack(
  project: ProjectRecord,
  variantPackAssetId: string,
  variantKey: string,
  revisedVariant: CreativeVariant,
): ProjectRecord {
  const timestamp = new Date().toISOString();

  return {
    ...project,
    assets: project.assets.map((asset) => {
      if (asset.id !== variantPackAssetId) {
        return asset;
      }

      const variants = getAssetVariants(asset).map((variant) =>
        getVariantKey(variant) === variantKey ? revisedVariant : variant,
      );
      const nextVariantKey = getVariantKey(revisedVariant);
      const shortlistedVariantKeys = getShortlistedVariantKeys(asset).map((key) =>
        key === variantKey ? nextVariantKey : key,
      );

      return {
        ...asset,
        content: renderVariantPackContent(asset, variants),
        metadata: {
          ...asset.metadata,
          variants,
          shortlistedVariantKeys: [...new Set(shortlistedVariantKeys)],
          approvedTestPlan: undefined,
          miraCampaignReview: undefined,
          autoShortlist: undefined,
          autoShortlistSource: undefined,
          lastRefinedVariantKey: nextVariantKey,
        },
        updatedAt: timestamp,
      };
    }),
    updatedAt: timestamp,
  };
}

function getAssetVariants(asset: AssetRecord): CreativeVariant[] {
  const variants = asset.metadata.variants;

  return Array.isArray(variants) ? (variants as CreativeVariant[]) : [];
}

function createCampaignReviewMetadata(asset: AssetRecord) {
  return {
    winningTheme: getOptionalMetadataString(asset.metadata.winningTheme),
    gameGenre: getOptionalMetadataString(asset.metadata.gameGenre),
    brandGuidelines: getOptionalMetadataString(asset.metadata.brandGuidelines),
    baselineCreativeNotes: getOptionalMetadataString(
      asset.metadata.baselineCreativeNotes,
    ),
    channels: getMetadataStringArray(asset.metadata.channels),
    markets: getMetadataStringArray(asset.metadata.markets),
    locale: getOptionalMetadataString(asset.metadata.locale),
    playerMotivation: getOptionalMetadataString(asset.metadata.playerMotivation),
    tone: getOptionalMetadataString(asset.metadata.tone),
  };
}

function createCampaignReviewCandidates(
  autoShortlist: ReturnType<typeof createCreativeVariantAutoShortlist>,
  variants: CreativeVariant[],
): DirectorCampaignReviewCandidate[] {
  const variantsByKey = new Map(
    variants.map((variant) => [getVariantKey(variant), variant]),
  );

  return autoShortlist.recommendations.map((recommendation) => ({
    variantKey: recommendation.variantKey,
    variantName: recommendation.variantName,
    channel: recommendation.channel,
    market: recommendation.market,
    angle:
      variantsByKey.get(recommendation.variantKey)?.angle ??
      extractVariantAngleFromName(recommendation.variantName),
    hook: variantsByKey.get(recommendation.variantKey)?.hook ?? recommendation.variantName,
    cta: variantsByKey.get(recommendation.variantKey)?.cta ?? "Review CTA",
    score: recommendation.score,
    compliance: recommendation.compliance,
    ruleReason: recommendation.reason,
  }));
}

function validateDirectorSelectedVariantKeys(
  selectedVariantKeys: string[],
  variants: CreativeVariant[],
  maxSelected: number,
): string[] {
  const validKeys = new Set(variants.map((variant) => getVariantKey(variant)));
  const dedupedKeys: string[] = [];

  selectedVariantKeys.forEach((key) => {
    if (!validKeys.has(key) || dedupedKeys.includes(key)) {
      return;
    }

    dedupedKeys.push(key);
  });

  return dedupedKeys.slice(0, maxSelected);
}

export function applyReviewSelectionConstraints(
  preferredVariantKeys: string[],
  variants: CreativeVariant[],
  recommendations: ReturnType<
    typeof createCreativeVariantAutoShortlist
  >["recommendations"],
  constraints: VariantReviewSelectionConstraints = {},
) {
  const requestedTargetPairs = normalizeRequestedTargetPairs(
    constraints.targetPairs,
    variants,
  );
  const eligibleVariants = requestedTargetPairs.length
    ? variants.filter((variant) =>
        requestedTargetPairs.some(
          (target) =>
            target.channel.toLowerCase() === variant.channel.toLowerCase() &&
            target.market.toLowerCase() === variant.market.toLowerCase(),
        ),
      )
    : variants;
  const variantsByKey = new Map(
    eligibleVariants.map((variant) => [getVariantKey(variant), variant]),
  );
  const requestedMarketQuotas = normalizeRequestedMarketQuotas(
    constraints.marketQuotas,
    eligibleVariants,
  );
  const quotaTotal = Object.values(requestedMarketQuotas).reduce(
    (sum, count) => sum + count,
    0,
  );
  const requestedLimit = Number.isFinite(constraints.maxSelected)
    ? Math.max(1, Math.floor(constraints.maxSelected as number))
    : Math.max(1, preferredVariantKeys.length || quotaTotal);
  const selectionLimit = Math.min(
    eligibleVariants.length,
    Math.max(requestedLimit, quotaTotal),
  );
  const rankedRecommendationKeys = [...recommendations]
    .sort(compareReviewRecommendations)
    .map((recommendation) => recommendation.variantKey);
  const rankedVariantKeys = [
    ...new Set([
      ...preferredVariantKeys,
      ...rankedRecommendationKeys,
      ...eligibleVariants.map(getVariantKey),
    ]),
  ].filter((variantKey) => variantsByKey.has(variantKey));
  const selectedVariantKeys: string[] = [];
  const fulfilledMarketQuotas: Record<string, number> = {};
  const unmetConstraints: string[] = [];

  Object.entries(requestedMarketQuotas).forEach(([market, requestedCount]) => {
    const matchingKeys = rankedVariantKeys.filter(
      (variantKey) =>
        variantsByKey.get(variantKey)?.market.toLowerCase() ===
          market.toLowerCase() && !selectedVariantKeys.includes(variantKey),
    );
    const selectedForMarket = matchingKeys.slice(0, requestedCount);

    selectedVariantKeys.push(...selectedForMarket);
    fulfilledMarketQuotas[market] = selectedForMarket.length;

    if (selectedForMarket.length < requestedCount) {
      unmetConstraints.push(
        `${market}: requested ${requestedCount}, but only ${selectedForMarket.length} eligible candidate${selectedForMarket.length === 1 ? " was" : "s were"} available.`,
      );
    }
  });

  requestedTargetPairs.forEach((target) => {
    if (selectedVariantKeys.length >= selectionLimit) {
      return;
    }

    const strongestTargetKey = rankedVariantKeys.find((variantKey) => {
      const variant = variantsByKey.get(variantKey);
      return (
        !selectedVariantKeys.includes(variantKey) &&
        variant?.channel.toLowerCase() === target.channel.toLowerCase() &&
        variant.market.toLowerCase() === target.market.toLowerCase()
      );
    });

    if (strongestTargetKey) {
      selectedVariantKeys.push(strongestTargetKey);
    }
  });

  for (const variantKey of rankedVariantKeys) {
    if (selectedVariantKeys.length >= selectionLimit) {
      break;
    }

    if (!selectedVariantKeys.includes(variantKey)) {
      selectedVariantKeys.push(variantKey);
    }
  }

  return {
    selectedVariantKeys,
    requestedMarketQuotas,
    fulfilledMarketQuotas,
    unmetConstraints,
  };
}

function normalizeRequestedTargetPairs(
  targetPairs: VariantReviewSelectionConstraints["targetPairs"],
  variants: CreativeVariant[],
) {
  if (!targetPairs?.length) {
    return [];
  }

  const availableTargets = new Map(
    variants.map((variant) => [
      `${variant.channel.toLowerCase()}::${variant.market.toLowerCase()}`,
      { channel: variant.channel, market: variant.market },
    ]),
  );

  return [
    ...new Map(
      targetPairs.flatMap((target) => {
        const canonicalTarget = availableTargets.get(
          `${target.channel.toLowerCase()}::${target.market.toLowerCase()}`,
        );
        return canonicalTarget
          ? [[`${canonicalTarget.channel}::${canonicalTarget.market}`, canonicalTarget] as const]
          : [];
      }),
    ).values(),
  ];
}

function compareReviewRecommendations(
  left: ReturnType<
    typeof createCreativeVariantAutoShortlist
  >["recommendations"][number],
  right: ReturnType<
    typeof createCreativeVariantAutoShortlist
  >["recommendations"][number],
) {
  const leftBlocked = left.compliance.label === "Blocked" ? 1 : 0;
  const rightBlocked = right.compliance.label === "Blocked" ? 1 : 0;

  if (leftBlocked !== rightBlocked) {
    return leftBlocked - rightBlocked;
  }

  const scoreDifference =
    right.score.total / Math.max(1, right.score.maxScore) -
    left.score.total / Math.max(1, left.score.maxScore);

  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const complianceDifference =
    right.compliance.passed / Math.max(1, right.compliance.total) -
    left.compliance.passed / Math.max(1, left.compliance.total);

  return complianceDifference || left.rankInTarget - right.rankInTarget;
}

function normalizeRequestedMarketQuotas(
  marketQuotas: Record<string, number> | undefined,
  variants: CreativeVariant[],
): Record<string, number> {
  if (!marketQuotas) {
    return {};
  }

  const availableMarketNames = new Map<string, string>();
  variants.forEach((variant) => {
    availableMarketNames.set(variant.market.toLowerCase(), variant.market);
  });

  return Object.fromEntries(
    Object.entries(marketQuotas).flatMap(([market, count]) => {
      const canonicalMarket = availableMarketNames.get(market.toLowerCase()) ?? market;
      const normalizedCount = Number.isFinite(count)
        ? Math.max(0, Math.floor(count))
        : 0;

      return normalizedCount > 0 ? [[canonicalMarket, normalizedCount]] : [];
    }),
  );
}

function createSelectedReviewCandidates(
  selectedVariantKeys: string[],
  variants: CreativeVariant[],
): VariantReviewSelectedCandidate[] {
  const variantsByKey = new Map(
    variants.map((variant) => [getVariantKey(variant), variant]),
  );

  return selectedVariantKeys.flatMap((variantKey) => {
    const variant = variantsByKey.get(variantKey);

    return variant
      ? [
          {
            variantKey,
            name: variant.name,
            channel: variant.channel,
            market: variant.market,
          },
        ]
      : [];
  });
}

function getOptionalMetadataString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function getMetadataStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function extractVariantAngleFromName(name: string): string {
  return name.includes(":") ? name.split(":").slice(1).join(":").trim() : name;
}

function getVariantKey(variant: CreativeVariant): string {
  return `${variant.channel}-${variant.market}-${variant.name}`;
}

function renderVariantPackContent(
  asset: AssetRecord,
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

Winning theme: ${String(asset.metadata.winningTheme ?? "Unknown")}

Game genre: ${String(asset.metadata.gameGenre ?? "Unknown")}

Channels: ${formatMetadataList(asset.metadata.channels)}

Markets: ${formatMetadataList(asset.metadata.markets)}

Locale: ${String(asset.metadata.locale ?? "Unknown")}

Seasonal moment: ${String(asset.metadata.seasonalMoment ?? "None") || "None"}

Player motivation: ${String(asset.metadata.playerMotivation ?? "Unknown")}

Tone: ${String(asset.metadata.tone ?? "Unknown")}

${sections.join("\n")}`;
}

function formatMetadataList(value: unknown): string {
  return Array.isArray(value) ? value.join(" + ") : String(value ?? "Unknown");
}

function createDirectorContext(
  project: ProjectRecord,
  modules: RegisteredWorkflowModule[],
) {
  return {
    projectName: project.name,
    selectedAssetIds: project.selectedAssetId ? [project.selectedAssetId] : [],
    availableTools: modules.map(
      (module): DirectorTool => ({
        id: module.id,
        name: module.name,
        description: module.description,
        inputSchema: {},
      }),
    ),
  };
}

function createDirectorMessage(
  sender: DirectorMessage["sender"],
  content: string,
): DirectorMessage {
  return {
    id: crypto.randomUUID(),
    sender,
    content,
    createdAt: new Date().toISOString(),
  };
}

function appendDirectorMessages(
  project: ProjectRecord,
  messages: DirectorMessage[],
): ProjectRecord {
  return {
    ...project,
    directorMessages: [...project.directorMessages, ...messages],
    updatedAt: new Date().toISOString(),
  };
}

function getCampaignParameters(project: ProjectRecord): Record<string, unknown> {
  return (
    project.flow.nodes.find((node) => node.id === getCreativeVariantModuleNodeId())
      ?.parameters ?? {}
  );
}

function applyCampaignUpdates(
  project: ProjectRecord,
  updates: CampaignBriefPlanParameters,
): ProjectRecord {
  if (!hasCampaignUpdates(updates)) {
    return project;
  }

  return updateFlowNodeParameters(
    project,
    getCreativeVariantModuleNodeId(),
    compactCampaignUpdates(updates),
  );
}

function compactCampaignUpdates(
  updates: CampaignBriefPlanParameters,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(updates).filter(([, value]) => value !== undefined),
  );
}

function hasCampaignUpdates(updates: CampaignBriefPlanParameters): boolean {
  return Object.values(updates).some((value) => value !== undefined);
}

export function isMiraReviewRequest(message: string): boolean {
  const normalizedMessage = message.toLowerCase();
  const mentionsDecision =
    /\b(review|compare|recommend|rank|shortlist|select|pick|choose|approve)\b/.test(
      normalizedMessage,
    ) || /\b(best|strongest|winners?|winning)\b/.test(normalizedMessage);
  const mentionsCreative =
    /\b(candidates?|variants?|creatives?|options?|winners?|plans?|shortlists?|approve|approval|markets?|channels?)\b/.test(
      normalizedMessage,
    );

  return mentionsDecision && mentionsCreative;
}

export function isMiraVariantRefinementRequest(message: string): boolean {
  const normalizedMessage = message.toLowerCase();
  const mentionsRevision =
    /\b(refine|revise|rewrite|improve|change|adjust|shorten|tighten|localize|strengthen|simplify|make)\b/.test(
      normalizedMessage,
    );
  const mentionsCreativeDetail =
    /\b(hook|copy|cta|headline|text|tone|concept|shot|direction|localization|variant|creative|it|this)\b/.test(
      normalizedMessage,
    );

  return mentionsRevision && mentionsCreativeDetail;
}

export function isMiraReviewStageRequest(message: string): boolean {
  if (isMiraReviewRequest(message)) {
    return true;
  }

  const normalizedMessage = message.toLowerCase();
  return (
    /\b(pick|select|choose|shortlist|narrow|reduce|keep|only|include|exclude|remove|finalize)\b/.test(
      normalizedMessage,
    ) &&
    (getRequestedCandidateCount(message) !== undefined ||
      /\b(tik\s*tok|facebook|social\s+feed|instagram|youtube|you\s+tube|candidate|variant|winner|market|channel)\b/.test(
        normalizedMessage,
      ))
  );
}

export function shouldApplyMiraSelectionToCompareSet(message: string): boolean {
  const normalizedMessage = message.toLowerCase();

  return (
    getRequestedCandidateCount(message) !== undefined ||
    /\b(pick|select|choose|shortlist|narrow|reduce|keep|only|include|exclude|remove|finalize)\b/.test(
      normalizedMessage,
    )
  );
}

export function preserveArtistCompareSetByDefault(
  constraints: VariantReviewSelectionConstraints,
  compareSetSize: number,
): VariantReviewSelectionConstraints {
  const hasExplicitSelection =
    constraints.maxSelected !== undefined ||
    Boolean(constraints.targetPairs?.length) ||
    Boolean(Object.keys(constraints.marketQuotas ?? {}).length);

  return hasExplicitSelection
    ? constraints
    : {
        ...constraints,
        maxSelected: Math.max(1, compareSetSize),
      };
}

export function getRequestedCandidateCount(message: string): number | undefined {
  const normalizedMessage = message.toLowerCase();
  const numericMatch = normalizedMessage.match(/\b(\d{1,2})\b/);

  if (numericMatch) {
    return Math.min(12, Math.max(1, Number(numericMatch[1])));
  }

  const wordMatch = normalizedMessage.match(/\b(one|two|three|four|five|six)\b/);

  return wordMatch ? parseReviewCount(wordMatch[1]) : undefined;
}

export function getRequestedReviewSelectionConstraints(
  message: string,
  availableMarkets: string[],
  availableTargets: Array<Pick<CreativeVariant, "channel" | "market">> = [],
): VariantReviewSelectionConstraints {
  const marketQuotas = getRequestedMarketQuotas(message, availableMarkets);
  const targetPairs = getRequestedTargetPairs(message, availableTargets);
  const quotaTotal = Object.values(marketQuotas).reduce(
    (sum, count) => sum + count,
    0,
  );
  const requestedCount = getRequestedCandidateCount(message);
  const maxSelected = requestedCount
    ? Math.max(requestedCount, quotaTotal)
    : quotaTotal || targetPairs.length || undefined;

  return {
    maxSelected,
    marketQuotas,
    targetPairs,
  };
}

export function getRequestedTargetPairs(
  message: string,
  availableTargets: Array<Pick<CreativeVariant, "channel" | "market">>,
): Array<{ channel: string; market: string }> {
  const uniqueTargets = [
    ...new Map(
      availableTargets.map((target) => [
        `${target.channel.toLowerCase()}::${target.market.toLowerCase()}`,
        { channel: target.channel, market: target.market },
      ]),
    ).values(),
  ];
  const segments = normalizeReviewTargetText(message)
    .split(/\s*(?:,|;|\band\b|\bplus\b|&)\s*/)
    .filter(Boolean);
  const selectedTargets: Array<{ channel: string; market: string }> = [];

  segments.forEach((segment) => {
    const matchingChannels = [
      ...new Set(
        uniqueTargets
          .map((target) => target.channel)
          .filter((channel) => containsReviewTarget(segment, channel)),
      ),
    ];
    const matchingMarkets = [
      ...new Set(
        uniqueTargets
          .map((target) => target.market)
          .filter((market) => containsReviewTarget(segment, market)),
      ),
    ];

    matchingChannels.forEach((channel) => {
      matchingMarkets.forEach((market) => {
        const target = uniqueTargets.find(
          (candidate) =>
            candidate.channel.toLowerCase() === channel.toLowerCase() &&
            candidate.market.toLowerCase() === market.toLowerCase(),
        );
        if (target) {
          selectedTargets.push(target);
        }
      });
    });
  });

  return [
    ...new Map(
      selectedTargets.map((target) => [
        `${target.channel.toLowerCase()}::${target.market.toLowerCase()}`,
        target,
      ]),
    ).values(),
  ];
}

function normalizeReviewTargetText(value: string): string {
  return value
    .toLowerCase()
    .replace(/tik\s+tok/g, "tiktok")
    .replace(/you\s+tube/g, "youtube")
    .replace(/[^a-z0-9,&;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsReviewTarget(message: string, value: string): boolean {
  const normalizedValue = normalizeReviewTargetText(value);
  return new RegExp(`\\b${escapeRegExp(normalizedValue).replace(/\\\s+/g, "\\s+")}\\b`, "i").test(
    message,
  );
}

export function getRequestedMarketQuotas(
  message: string,
  availableMarkets: string[],
): Record<string, number> {
  const countPattern = "(\\d{1,2}|one|two|three|four|five|six)";
  const descriptorPattern =
    "(?:\\s+(?:best|top|strongest|winner(?:s)?|candidate(?:s)?|variant(?:s)?|creative(?:s)?)){0,2}";
  const quotas: Record<string, number> = {};

  [...new Set(availableMarkets.map((market) => market.trim()).filter(Boolean))].forEach(
    (market) => {
      const marketPattern = escapeRegExp(market).replace(/\\\s+/g, "\\s+");
      const beforeMarket = new RegExp(
        `\\b${countPattern}\\b${descriptorPattern}(?:\\s+(?:from|for|in))?\\s+(?:the\\s+)?${marketPattern}\\b`,
        "i",
      );
      const afterMarket = new RegExp(
        `\\b${marketPattern}\\b(?:\\s+market)?(?:\\s*[:=-]|\\s+(?:with|gets?|needs?|has|have))?\\s+${countPattern}\\b`,
        "i",
      );
      const match = message.match(beforeMarket) ?? message.match(afterMarket);
      const count = match ? parseReviewCount(match[1]) : undefined;

      if (count) {
        quotas[market] = count;
      }
    },
  );

  return quotas;
}

function parseReviewCount(value: string): number | undefined {
  const numericValue = Number(value);

  if (Number.isFinite(numericValue)) {
    return Math.min(12, Math.max(1, Math.floor(numericValue)));
  }

  const numberWords: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
  };

  return numberWords[value.toLowerCase()];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatMarketQuotaSummary(
  requestedMarketQuotas: Record<string, number>,
  fulfilledMarketQuotas: Record<string, number>,
): string {
  const quotaSummary = Object.entries(requestedMarketQuotas)
    .map(
      ([market, requestedCount]) =>
        `${market} ${fulfilledMarketQuotas[market] ?? 0}/${requestedCount}`,
    )
    .join(", ");

  return `Requested market mix: ${quotaSummary}.`;
}

function formatReviewChatReply(
  result: VariantPackReviewResult,
  isApprovalReview: boolean,
  didApplySelection: boolean,
): string {
  const candidateList = result.selectedCandidates
    .map(
      (candidate, index) =>
        `${index + 1}. ${candidate.name} — ${candidate.channel} / ${candidate.market}`,
    )
    .join("\n");
  const quotaSummary = Object.keys(result.requestedMarketQuotas).length
    ? formatMarketQuotaSummary(
        result.requestedMarketQuotas,
        result.fulfilledMarketQuotas,
      )
    : "";
  const constraintSummary = result.unmetConstraints.length
    ? `I could not fully satisfy every quota: ${result.unmetConstraints.join(" ")}`
    : "";
  const fallbackSummary = result.fallbackReason
    ? "The local model review was unavailable, so I applied the validated campaign scorecard instead."
    : "";
  const actionSummary = didApplySelection
    ? result.selectedCount
      ? `I updated the compare set to ${result.selectedCount} candidate${result.selectedCount === 1 ? "" : "s"} now. ${isApprovalReview ? "The recommendation is ready; final approval remains your decision." : "Continue to Approve is ready, and you can still edit the draft first."}`
      : "I could not add a candidate to the compare set. Review the generated variants and try again."
    : "I prepared the recommendation only; approving the A/B plan remains your decision.";

  return [
    isApprovalReview
      ? `I compared ${result.reviewedCount} current candidate${result.reviewedCount === 1 ? "" : "s"} and recommend:`
      : `I reviewed ${result.reviewedCount} generated variant${result.reviewedCount === 1 ? "" : "s"} and selected ${result.selectedCount}:`,
    candidateList,
    quotaSummary,
    constraintSummary,
    fallbackSummary,
    actionSummary,
  ]
    .filter(Boolean)
    .join("\n");
}

export function inferCampaignUpdatesFromMessage(
  message: string,
  currentParameters: Record<string, unknown> = {},
): CampaignBriefPlanParameters {
  const normalizedMessage = message.toLowerCase();

  if (isMiraReviewRequest(message)) {
    return {};
  }

  const updates: CampaignBriefPlanParameters = {};
  const marketUpdates = inferMarketsFromMessage(normalizedMessage);

  if (marketUpdates.length) {
    updates.market = marketUpdates.map((market) => market.name).join(", ");
    updates.locale = marketUpdates.map((market) => market.locale).join(", ");
  }

  const channelUpdates = inferChannelsFromMessage(normalizedMessage);

  if (channelUpdates.length) {
    updates.channel = channelUpdates.join(", ");
  }

  if (
    normalizedMessage.includes("less halloween") ||
    normalizedMessage.includes("remove halloween") ||
    normalizedMessage.includes("non-seasonal") ||
    normalizedMessage.includes("non seasonal")
  ) {
    updates.seasonalMoment = "";
  }

  if (
    normalizedMessage.includes("tet") ||
    normalizedMessage.includes("tết")
  ) {
    updates.seasonalMoment = "Tet holiday";
  }

  if (
    normalizedMessage.includes("competitive") ||
    normalizedMessage.includes("competition") ||
    normalizedMessage.includes("pvp")
  ) {
    updates.playerMotivation = "competition, power progression";
    updates.tone = "cinematic, competitive, high-clarity";
  }

  if (
    normalizedMessage.includes("upgrade") ||
    normalizedMessage.includes("progression")
  ) {
    updates.playerMotivation =
      updates.playerMotivation ?? "upgrade progression, power progression";
  }

  if (normalizedMessage.includes("rpg")) {
    updates.gameGenre = "dark fantasy action RPG";
  }

  const explicitVariantCount = inferVariantCount(normalizedMessage);

  if (explicitVariantCount !== undefined) {
    updates.variantCount = explicitVariantCount;
  } else if (
    normalizedMessage.includes("one more variant") ||
    normalizedMessage.includes("add one variant") ||
    normalizedMessage.includes("add another variant")
  ) {
    const currentVariantCount = Number(currentParameters.variantCount ?? 3);
    updates.variantCount = Math.min(6, Math.max(1, currentVariantCount + 1));
  }

  const targetPairEdit = inferTargetPairEdits(message, currentParameters);

  return {
    ...updates,
    ...inferExplicitCampaignBriefUpdates(message),
    ...targetPairEdit?.campaignUpdates,
  };
}

function inferMarketsFromMessage(
  message: string,
): Array<{ name: string; locale: string }> {
  const markets: Array<{ name: string; locale: string }> = [];

  if (message.includes("vietnam") || message.includes("viet nam")) {
    markets.push({ name: "Vietnam", locale: "Vietnamese" });
  }

  if (message.includes("thailand") || /\bthai\b/.test(message)) {
    markets.push({ name: "Thailand", locale: "Thai" });
  }

  if (message.includes("indonesia") || /\bid\b/.test(message)) {
    markets.push({ name: "Indonesia", locale: "Indonesian" });
  }

  if (message.includes("singapore") || /\bsg\b/.test(message)) {
    markets.push({ name: "Singapore", locale: "English" });
  }

  if (message.includes("hong kong") || /\bhk\b/.test(message)) {
    markets.push({ name: "Hong Kong", locale: "Traditional Chinese, English" });
  }

  if (message.includes("taiwan") || /\btw\b/.test(message)) {
    markets.push({ name: "Taiwan", locale: "Traditional Chinese" });
  }

  if (message.includes("philippines") || /\bph\b/.test(message)) {
    markets.push({ name: "Philippines", locale: "English, Filipino" });
  }

  if (message.includes("united states") || /\busa\b/.test(message) || /\bus\b/.test(message)) {
    markets.push({ name: "United States", locale: "English" });
  }

  if (message.includes("united kingdom") || /\buk\b/.test(message)) {
    markets.push({ name: "UK", locale: "English" });
  }

  return dedupeByName(markets);
}

function inferChannelsFromMessage(message: string): string[] {
  const channels: string[] = [];

  if (message.includes("tiktok") || message.includes("tik tok")) {
    channels.push("TikTok");
  }

  if (message.includes("facebook") || /\bfb\b/.test(message)) {
    channels.push("Facebook");
  }

  if (message.includes("instagram") || /\big\b/.test(message)) {
    channels.push("Instagram");
  }

  if (message.includes("youtube") || /\byt\b/.test(message)) {
    channels.push("YouTube");
  }

  if (message.includes("google ads")) {
    channels.push("Google Ads");
  }

  return [...new Set(channels)];
}

function inferVariantCount(message: string): number | undefined {
  const numericMatch = message.match(/\b([1-6])\s*(?:variant|variants)\b/);

  if (numericMatch?.[1]) {
    return Number(numericMatch[1]);
  }

  const wordCounts: Array<[RegExp, number]> = [
    [/\bone\s+(?:variant|variants)\b/, 1],
    [/\btwo\s+(?:variant|variants)\b/, 2],
    [/\bthree\s+(?:variant|variants)\b/, 3],
    [/\bfour\s+(?:variant|variants)\b/, 4],
    [/\bfive\s+(?:variant|variants)\b/, 5],
    [/\bsix\s+(?:variant|variants)\b/, 6],
  ];

  return wordCounts.find(([pattern]) => pattern.test(message))?.[1];
}

function dedupeByName<T extends { name: string }>(items: T[]): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const key = item.name.toLowerCase();

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function createCampaignUpdateSummary(
  currentParameters: Record<string, unknown>,
  updates: CampaignBriefPlanParameters,
): string[] {
  return Object.entries(compactCampaignUpdates(updates)).map(([fieldId, value]) => {
    const label = campaignFieldLabels[fieldId] ?? fieldId;
    const before = formatCampaignValue(currentParameters[fieldId], fieldId);
    const after = formatCampaignValue(value, fieldId);

    return `${label}: ${before} -> ${after}`;
  });
}

function formatDirectorChatResponse(
  summary: string,
  updateSummary: string[],
): string {
  if (!updateSummary.length) {
    return `${summary}\n\nNo campaign brief fields changed.`;
  }

  return [
    "Updated brief:",
    ...updateSummary.map((line) => `- ${line}`),
    "",
    "Next: review the brief, then run Generate Variants when ready.",
    "",
    `Plan: ${summary}`,
  ].join("\n");
}

const campaignFieldLabels: Record<string, string> = {
  winningTheme: "Winning theme",
  gameGenre: "Game genre",
  brandGuidelines: "Brand rules",
  baselineCreativeNotes: "Baseline notes",
  channel: "Channel",
  market: "Market",
  locale: "Locale",
  seasonalMoment: "Seasonal moment",
  playerMotivation: "Player motivation",
  tone: "Tone",
  variantCount: "Variant count",
  targetVariants: "Target pairs",
};

function formatCampaignValue(value: unknown, fieldId?: string): string {
  if (value === undefined || value === "") {
    return "None";
  }

  if (fieldId === "targetVariants" && Array.isArray(value)) {
    return `${value.length} target pair${value.length === 1 ? "" : "s"}`;
  }

  if (Array.isArray(value)) {
    return value.map(String).join(", ");
  }

  return String(value);
}

function normalizeMiraChatStage(stageName: string): MiraChatStage | undefined {
  switch (stageName) {
    case "input / brief":
    case "brief":
      return "brief";
    case "generated variants":
    case "variants":
      return "variants";
    case "review":
      return "review";
    case "approval":
    case "approve":
      return "approve";
    case "layout":
      return "layout";
    case "export":
      return "export";
    default:
      return undefined;
  }
}

function formatDirectCampaignEditReply(
  currentParameters: Record<string, unknown>,
  updates: CampaignBriefPlanParameters,
  targetPairEdit: TargetPairEditResult | undefined,
): string {
  const lines: string[] = [];

  if (targetPairEdit) {
    if (targetPairEdit.added.length) {
      lines.push(
        `Added target${targetPairEdit.added.length === 1 ? "" : "s"}: ${targetPairEdit.added
          .map((target) => `${target.channel} / ${target.market}`)
          .join(", ")}.`,
      );
    }

    if (targetPairEdit.removed.length) {
      lines.push(
        `Removed target${targetPairEdit.removed.length === 1 ? "" : "s"}: ${targetPairEdit.removed
          .map((target) => `${target.channel} / ${target.market}`)
          .join(", ")}.`,
      );
    }

    if (!targetPairEdit.changed) {
      lines.push(
        "That target matrix already matches your request, so I did not add a duplicate or remove anything.",
      );
    }
  }

  const fieldsToSkip = targetPairEdit
    ? new Set(["targetVariants", "channel", "market", "locale"])
    : new Set<string>();
  const fieldUpdates = Object.entries(compactCampaignUpdates(updates)).filter(
    ([fieldId]) => !fieldsToSkip.has(fieldId),
  );

  for (const [fieldId, value] of fieldUpdates) {
    const label = campaignFieldLabels[fieldId] ?? fieldId;
    const before = formatCampaignValue(currentParameters[fieldId], fieldId);
    const after = formatCampaignValue(value, fieldId);

    lines.push(`${label}: ${before} -> ${after}.`);
  }

  const targetVariants = Array.isArray(updates.targetVariants)
    ? updates.targetVariants
    : Array.isArray(currentParameters.targetVariants)
      ? currentParameters.targetVariants
      : [];
  const variantCount = Number(
    updates.variantCount ?? currentParameters.variantCount ?? 3,
  );

  if (targetPairEdit?.changed) {
    lines.push(
      `Generation plan now: ${targetVariants.length} target pair${targetVariants.length === 1 ? "" : "s"} × ${variantCount} variant${variantCount === 1 ? "" : "s"} each = ${targetVariants.length * variantCount} variants.`,
    );
  }

  lines.push("The validated brief state is updated now; no extra Apply button is required.");

  return lines.join("\n");
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function toDirectorUserMessage(error: unknown): string {
  const message = toMessage(error);
  const lowerMessage = message.toLowerCase();

  if (
    lowerMessage.includes("could not reach the local model server") ||
    lowerMessage.includes("failed to fetch") ||
    lowerMessage.includes("networkerror")
  ) {
    return "Mira could not reach the local model server. Check LM Studio, then try again. The app can continue with rule-based review.";
  }

  if (
    lowerMessage.includes("invalid_type") ||
    lowerMessage.includes("expected string") ||
    lowerMessage.includes("unexpected token") ||
    lowerMessage.includes("json.parse") ||
    lowerMessage.includes("did not select any valid variants")
  ) {
    return "Mira could not parse the local model response. Using rule-based review instead.";
  }

  if (lowerMessage.includes("local model")) {
    return "Mira AI review was unavailable. Using rule-based review instead.";
  }

  return message;
}

function toCompositionUserMessage(error: unknown): string {
  const message = toMessage(error).toLowerCase();

  if (
    message.includes("could not reach the local model server") ||
    message.includes("failed to fetch") ||
    message.includes("networkerror")
  ) {
    return "Mira could not reach the local vision model. Check LM Studio, then use the local layout suggestion or try again.";
  }

  if (message.includes("vision request was rejected")) {
    return "The selected local model did not accept the image. Load Gemma vision in LM Studio, then try again.";
  }

  if (
    message.includes("unexpected token") ||
    message.includes("invalid_type") ||
    message.includes("composition proposal")
  ) {
    return "Mira could not turn this image into a safe layout proposal. Try again or use the clearly labelled local layout suggestion.";
  }

  return "Mira could not analyze this image right now. Try again or use the local layout suggestion.";
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => window.clearTimeout(timeoutId));
  });
}

function loadDirectorConfig(): DirectorModelConfig {
  const fallback: DirectorModelConfig = {
    provider: "mock",
    baseUrl: browserSafeLmStudioBaseUrl,
    model: "google/gemma-4-e4b",
    temperature: 0.3,
  };
  const rawConfig = window.localStorage.getItem(directorConfigStorageKey);

  if (!rawConfig) {
    return normalizeDirectorConfig(fallback);
  }

  try {
    return normalizeDirectorConfig({
      ...fallback,
      ...(JSON.parse(rawConfig) as DirectorModelConfig),
    });
  } catch {
    return normalizeDirectorConfig(fallback);
  }
}

function normalizeDirectorConfig(config: DirectorModelConfig): DirectorModelConfig {
  if (
    config.baseUrl === "http://127.0.0.1:1234/v1" ||
    config.baseUrl === "http://localhost:1234/v1"
  ) {
    return {
      ...config,
      baseUrl: browserSafeLmStudioBaseUrl,
    };
  }

  return config;
}

function loadDirectorPlan(): DirectorPlan | null {
  const rawPlan = window.localStorage.getItem(directorPlanStorageKey);

  if (!rawPlan) {
    return null;
  }

  try {
    return directorPlanSchema.parse(JSON.parse(rawPlan));
  } catch {
    return null;
  }
}

function createDirectorUserRequest(project: ProjectRecord): string {
  const campaignNode = project.flow.nodes.find(
    (node) => node.id === getCreativeVariantModuleNodeId(),
  );

  return `Create a safe agent plan for the Creative Variant Generator workflow using this campaign brief: ${JSON.stringify(campaignNode?.parameters ?? {}, null, 2)}`;
}
