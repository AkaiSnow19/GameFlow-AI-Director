import { creativeVariantGeneratorModule } from "../modules/creativeVariantGeneratorModule";
import type { ProjectRecord } from "../projects/projectTypes";
import type {
  FlowNodeRecord,
  FlowPosition,
  FlowRecord,
} from "./flowTypes";

const inputNodeId = "flow.input";
const creativeVariantModuleNodeId = "flow.creative-variant-generator";
const mockModuleNodeId = "flow.mock-image-version";
const outputNodeId = "flow.output";

export function createFoundationFlow(now = new Date()): FlowRecord {
  const timestamp = now.toISOString();

  return {
    nodes: [
      createNode({
        id: inputNodeId,
        kind: "asset",
        title: "Winning Theme",
        status: "ready",
        position: { x: 0, y: 0 },
        parameters: {
          winningTheme: "Dark fantasy knight armor survives a cursed battle",
          gameGenre: "dark fantasy action RPG",
          brandGuidelines:
            "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
          channel: "TikTok",
          market: "United States",
          locale: "English",
          seasonalMoment: "Halloween event",
          playerMotivation: "power progression",
          tone: "cinematic, punchy, high-stakes",
          variantCount: 3,
        },
        timestamp,
      }),
      createNode({
        id: creativeVariantModuleNodeId,
        kind: "module",
        title: creativeVariantGeneratorModule.name,
        moduleId: creativeVariantGeneratorModule.id,
        status: "ready",
        position: { x: 340, y: 120 },
        parameters: {
          winningTheme: "Dark fantasy knight armor survives a cursed battle",
          gameGenre: "dark fantasy action RPG",
          brandGuidelines:
            "Cinematic, premium, readable in the first 2 seconds, no misleading gameplay.",
          baselineCreativeNotes:
            "Baseline creative shows a hero knight but does not explain the upgrade fantasy quickly.",
          channel: "TikTok",
          market: "United States",
          locale: "English",
          seasonalMoment: "Halloween event",
          playerMotivation: "power progression",
          tone: "cinematic, punchy, high-stakes",
          variantCount: 3,
        },
        timestamp,
      }),
      createNode({
        id: outputNodeId,
        kind: "output",
        title: "A/B Test Pack",
        status: "idle",
        position: { x: 680, y: 0 },
        timestamp,
      }),
    ],
    edges: [
      {
        id: "edge.input-to-tool",
        sourceNodeId: inputNodeId,
        targetNodeId: creativeVariantModuleNodeId,
      },
      {
        id: "edge.tool-to-output",
        sourceNodeId: creativeVariantModuleNodeId,
        targetNodeId: outputNodeId,
      },
    ],
  };
}

export function syncFoundationFlow(project: ProjectRecord): ProjectRecord {
  const selectedAssetId = project.selectedAssetId;
  const latestAsset = project.assets.at(-1);
  const latestVariantPack = [...project.assets]
    .reverse()
    .find((asset) => asset.metadata?.type === "creative-variant-pack");
  const latestGeneratedAsset = [...project.assets]
    .reverse()
    .find((asset) => asset.status === "generated");
  const moduleInputAssetIds =
    latestGeneratedAsset?.parentAssetIds.length
      ? latestGeneratedAsset.parentAssetIds
      : selectedAssetId
        ? [selectedAssetId]
        : [];
  const timestamp = new Date().toISOString();

  return {
    ...project,
    flow: {
      nodes: project.flow.nodes.map((node) => {
        if (node.id === inputNodeId) {
          return {
            ...node,
            title: "Winning Theme",
            inputAssetIds: selectedAssetId ? [selectedAssetId] : [],
            outputAssetIds: selectedAssetId ? [selectedAssetId] : [],
            status: "ready",
            updatedAt: timestamp,
          };
        }

        if (node.id === creativeVariantModuleNodeId) {
          return {
            ...node,
            outputAssetIds: latestVariantPack ? [latestVariantPack.id] : [],
            status: latestVariantPack ? "completed" : "ready",
            updatedAt: timestamp,
          };
        }

        if (node.id === mockModuleNodeId) {
          return {
            ...node,
            inputAssetIds: moduleInputAssetIds,
            outputAssetIds: latestGeneratedAsset ? [latestGeneratedAsset.id] : [],
            status:
              latestGeneratedAsset
                ? "completed"
                : moduleInputAssetIds.length
                  ? "ready"
                  : "idle",
            updatedAt: timestamp,
          };
        }

        if (node.id === outputNodeId) {
          return {
            ...node,
            outputAssetIds: latestVariantPack
              ? [latestVariantPack.id]
              : latestAsset
                ? [latestAsset.id]
                : [],
            status: latestVariantPack || latestGeneratedAsset ? "completed" : "idle",
            updatedAt: timestamp,
          };
        }

        return node;
      }),
      edges: project.flow.edges,
    },
  };
}

export function updateFlowNodePosition(
  project: ProjectRecord,
  nodeId: string,
  position: FlowPosition,
  now = new Date(),
): ProjectRecord {
  const timestamp = now.toISOString();

  return {
    ...project,
    flow: {
      ...project.flow,
      nodes: project.flow.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              position,
              updatedAt: timestamp,
            }
          : node,
      ),
    },
    updatedAt: timestamp,
  };
}

export function updateFlowNodeParameters(
  project: ProjectRecord,
  nodeId: string,
  parameters: Record<string, unknown>,
  now = new Date(),
): ProjectRecord {
  const timestamp = now.toISOString();

  return {
    ...project,
    flow: {
      ...project.flow,
      nodes: project.flow.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              parameters: {
                ...node.parameters,
                ...parameters,
              },
              status: node.status === "completed" ? "ready" : node.status,
              outputAssetIds: node.status === "completed" ? [] : node.outputAssetIds,
              updatedAt: timestamp,
            }
          : node,
      ),
    },
    updatedAt: timestamp,
  };
}

export function setFlowNodeRunning(
  project: ProjectRecord,
  nodeId: string,
  now = new Date(),
): ProjectRecord {
  return updateFlowNodeStatus(project, nodeId, "running", undefined, now);
}

export function setFlowNodeFailed(
  project: ProjectRecord,
  nodeId: string,
  errorMessage: string,
  now = new Date(),
): ProjectRecord {
  return updateFlowNodeStatus(project, nodeId, "failed", errorMessage, now);
}

export function attachFlowNodeOutputs(
  project: ProjectRecord,
  nodeId: string,
  outputAssetIds: string[],
  now = new Date(),
): ProjectRecord {
  const timestamp = now.toISOString();

  return syncFoundationFlow({
    ...project,
    flow: {
      ...project.flow,
      nodes: project.flow.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              outputAssetIds,
              status: "completed",
              errorMessage: undefined,
              updatedAt: timestamp,
            }
          : node,
      ),
    },
    updatedAt: timestamp,
  });
}

export function getMockModuleNodeId(): string {
  return mockModuleNodeId;
}

export function getCreativeVariantModuleNodeId(): string {
  return creativeVariantModuleNodeId;
}

function updateFlowNodeStatus(
  project: ProjectRecord,
  nodeId: string,
  status: FlowNodeRecord["status"],
  errorMessage: string | undefined,
  now: Date,
): ProjectRecord {
  const timestamp = now.toISOString();

  return {
    ...project,
    flow: {
      ...project.flow,
      nodes: project.flow.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              status,
              errorMessage,
              updatedAt: timestamp,
            }
          : node,
      ),
    },
    updatedAt: timestamp,
  };
}

function createNode(
  input: Pick<
    FlowNodeRecord,
    "id" | "kind" | "title" | "status" | "position"
  > & {
    timestamp: string;
    moduleId?: string;
    parameters?: Record<string, unknown>;
  },
): FlowNodeRecord {
  return {
    id: input.id,
    kind: input.kind,
    title: input.title,
    moduleId: input.moduleId,
    inputAssetIds: [],
    outputAssetIds: [],
    parameters: input.parameters ?? {},
    status: input.status,
    position: input.position,
    createdAt: input.timestamp,
    updatedAt: input.timestamp,
  };
}
