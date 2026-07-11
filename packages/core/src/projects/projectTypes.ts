import { z } from "zod";
import { assetRecordSchema } from "../assets/assetTypes";
import { directorMessageSchema } from "../director/directorTypes";
import { createFoundationFlow, syncFoundationFlow } from "../flows/flowStore";
import { flowRecordSchema } from "../flows/flowTypes";
import { provenanceRecordSchema } from "../provenance/provenanceTypes";

export const projectRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  selectedAssetId: z.string().min(1).optional(),
  assets: z.array(assetRecordSchema),
  provenance: z.array(provenanceRecordSchema),
  flow: flowRecordSchema,
  directorMessages: z.array(directorMessageSchema).default([]),
});

export type ProjectRecord = z.infer<typeof projectRecordSchema>;

export function createEmptyProject(name: string, now = new Date()): ProjectRecord {
  const timestamp = now.toISOString();

  return {
    id: crypto.randomUUID(),
    name,
    createdAt: timestamp,
    updatedAt: timestamp,
    assets: [],
    provenance: [],
    flow: createFoundationFlow(now),
    directorMessages: [],
  };
}

export function validateProject(project: unknown): ProjectRecord {
  const parsedProject = projectRecordSchema
    .extend({
      flow: flowRecordSchema.optional(),
      directorMessages: z.array(directorMessageSchema).default([]),
    })
    .parse(project);
  const parsedFlow = parsedProject.flow ?? createFoundationFlow();
  const hasCreativeVariantFlow = parsedFlow.nodes.some(
    (node) => node.moduleId === "growth.creative-variant-generator",
  );

  return syncFoundationFlow({
    ...parsedProject,
    flow: hasCreativeVariantFlow ? parsedFlow : createFoundationFlow(),
  });
}
