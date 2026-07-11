import { z } from "zod";
import type { AssetRecord } from "../assets/assetTypes";
import type { ProvenanceRecord } from "../provenance/provenanceTypes";
import type { RegisteredWorkflowModule } from "./moduleTypes";

export const prepareVisualProductionInputSchema = z.object({
  parentVariantPackAssetId: z.string().min(1).optional(),
  variantName: z.string().min(1),
  angle: z.string().min(1),
  hook: z.string().min(1),
  conceptBrief: z.string().min(1),
  shotList: z.array(z.string().min(1)),
  renderDirection: z.string().min(1),
  comfyPromptDirection: z.string().min(1),
  channel: z.string().min(1),
  market: z.string().min(1),
  locale: z.string().min(1),
});

export type PrepareVisualProductionInput = z.infer<
  typeof prepareVisualProductionInputSchema
>;

export const prepareVisualProductionModule: RegisteredWorkflowModule = {
  id: "production.prepare-visual-brief",
  version: "0.1.0",
  name: "Prepare Visual Brief",
  description:
    "Turns one creative variant into a production-ready visual brief for 3D rendering or ComfyUI concept generation.",
  categories: ["production", "visual", "comfyui"],
  capabilities: ["visual-brief", "render-direction", "comfyui-prompt"],
  confirmation: "never",
  supportsProgress: false,
  supportsCancel: false,
  cacheable: false,
  inputSchema: prepareVisualProductionInputSchema,
  inputs: [
    {
      id: "variantName",
      name: "Variant",
      kind: "text",
      required: true,
    },
    {
      id: "conceptBrief",
      name: "Concept brief",
      kind: "text",
      required: true,
    },
    {
      id: "comfyPromptDirection",
      name: "ComfyUI prompt direction",
      kind: "text",
      required: true,
    },
  ],
  outputs: [
    {
      id: "visualBrief",
      name: "Visual production brief",
      kind: "asset",
      required: true,
    },
  ],
  async execute(input: unknown, context) {
    const parsedInput = prepareVisualProductionInputSchema.parse(input);
    const now = context.now ?? new Date();
    const timestamp = now.toISOString();
    const assetId = crypto.randomUUID();
    const provenanceId = crypto.randomUUID();
    const content = renderVisualBriefMarkdown(parsedInput);

    const visualBriefAsset: AssetRecord = {
      id: assetId,
      kind: "metadata",
      name: `${parsedInput.variantName} Visual Brief`,
      content,
      metadata: {
        type: "visual-production-brief",
        variantName: parsedInput.variantName,
        angle: parsedInput.angle,
        channel: parsedInput.channel,
        market: parsedInput.market,
        locale: parsedInput.locale,
        conceptBrief: parsedInput.conceptBrief,
        renderDirection: parsedInput.renderDirection,
        comfyPromptDirection: parsedInput.comfyPromptDirection,
        shotList: parsedInput.shotList,
      },
      tags: [
        "production",
        "visual-brief",
        "comfyui-ready",
        parsedInput.channel.toLowerCase(),
        parsedInput.market.toLowerCase(),
      ],
      version: 1,
      parentAssetIds: parsedInput.parentVariantPackAssetId
        ? [parsedInput.parentVariantPackAssetId]
        : [],
      createdAt: timestamp,
      updatedAt: timestamp,
      status: "generated",
      provenanceId,
    };

    const provenance: ProvenanceRecord = {
      id: provenanceId,
      assetId,
      parentAssetIds: visualBriefAsset.parentAssetIds,
      moduleId: prepareVisualProductionModule.id,
      moduleVersion: prepareVisualProductionModule.version,
      workflowVersion: "visual-brief-0.1.0",
      inputParameters: parsedInput,
      prompt: parsedInput.comfyPromptDirection,
      modelIdentifiers: [],
      timestamp,
      status: "succeeded",
      message: "Visual production brief prepared for downstream image generation.",
    };

    return {
      project: {
        ...context.project,
        selectedAssetId: context.project.selectedAssetId,
        assets: [...context.project.assets, visualBriefAsset],
        provenance: [...context.project.provenance, provenance],
        updatedAt: timestamp,
      },
      createdAssetIds: [assetId],
      message: "Visual production brief prepared.",
    };
  },
};

function renderVisualBriefMarkdown(input: PrepareVisualProductionInput): string {
  return `# Visual Production Brief

Variant: ${input.variantName}

Angle: ${input.angle}

Channel: ${input.channel}

Market: ${input.market}

Locale: ${input.locale}

Hook: ${input.hook}

## Concept Brief

${input.conceptBrief}

## Shot List

${input.shotList.map((shot) => `- ${shot}`).join("\n")}

## 3D / Render Direction

${input.renderDirection}

## ComfyUI Prompt Direction

${input.comfyPromptDirection}

## Production Note

Use this brief as the source input for concept-frame generation. Keep outputs traceable to the parent variant pack and do not overwrite approved assets.
`;
}
