import { z } from "zod";
import { getAsset } from "../assets/assetStore";
import type { AssetRecord } from "../assets/assetTypes";
import type { ProvenanceRecord } from "../provenance/provenanceTypes";
import type { RegisteredWorkflowModule } from "./moduleTypes";

const mockImageVersionInputSchema = z.object({
  sourceAssetId: z.string().min(1),
  instruction: z.string().min(1).default("Create a mock generated version."),
});

export const mockImageVersionModule: RegisteredWorkflowModule = {
  id: "mock.image-version",
  version: "0.1.0",
  name: "Create Mock Version",
  description:
    "Creates a new versioned image asset from the selected source without running real AI.",
  categories: ["foundation", "image"],
  capabilities: ["image-versioning", "provenance"],
  confirmation: "never",
  supportsProgress: false,
  supportsCancel: false,
  cacheable: false,
  inputSchema: mockImageVersionInputSchema,
  inputs: [
    {
      id: "sourceAssetId",
      name: "Source image",
      kind: "asset",
      required: true,
      description: "The image asset used as the parent for the generated version.",
    },
    {
      id: "instruction",
      name: "Instruction",
      kind: "text",
      required: true,
      description: "Artist-facing note stored with provenance.",
    },
  ],
  outputs: [
    {
      id: "generatedImage",
      name: "Generated image",
      kind: "asset",
      required: true,
    },
  ],
  async execute(input: unknown, context) {
    const parsedInput = mockImageVersionInputSchema.parse(input);
    const now = context.now ?? new Date();
    const timestamp = now.toISOString();
    const sourceAsset = getAsset(context.project, parsedInput.sourceAssetId);

    if (sourceAsset.kind !== "image") {
      throw new Error("The mock image workflow needs a source image asset.");
    }

    const createdAssetId = crypto.randomUUID();
    const provenanceId = crypto.randomUUID();
    const generatedAsset: AssetRecord = {
      id: createdAssetId,
      kind: "image",
      name: `${sourceAsset.name} - Mock v${sourceAsset.version + 1}`,
      originalFileName: sourceAsset.originalFileName,
      mimeType: sourceAsset.mimeType,
      metadata: {},
      tags: [...new Set([...sourceAsset.tags, "mock-output"])],
      version: sourceAsset.version + 1,
      parentAssetIds: [sourceAsset.id],
      createdAt: timestamp,
      updatedAt: timestamp,
      status: "generated",
      provenanceId,
    };

    const provenance: ProvenanceRecord = {
      id: provenanceId,
      assetId: createdAssetId,
      parentAssetIds: [sourceAsset.id],
      moduleId: mockImageVersionModule.id,
      moduleVersion: mockImageVersionModule.version,
      workflowVersion: "mock-0.1.0",
      inputParameters: parsedInput,
      prompt: parsedInput.instruction,
      modelIdentifiers: [],
      timestamp,
      status: "succeeded",
      message: "Mock workflow completed without external AI runtime.",
    };

    return {
      project: {
        ...context.project,
        selectedAssetId: createdAssetId,
        assets: [...context.project.assets, generatedAsset],
        provenance: [...context.project.provenance, provenance],
        updatedAt: timestamp,
      },
      createdAssetIds: [createdAssetId],
      message: "Mock version created.",
    };
  },
};
