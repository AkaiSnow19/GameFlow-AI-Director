import { z } from "zod";

export const flowNodeKindSchema = z.enum(["asset", "module", "output"]);

export type FlowNodeKind = z.infer<typeof flowNodeKindSchema>;

export const flowNodeStatusSchema = z.enum([
  "idle",
  "ready",
  "running",
  "completed",
  "failed",
]);

export type FlowNodeStatus = z.infer<typeof flowNodeStatusSchema>;

export const flowPositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export type FlowPosition = z.infer<typeof flowPositionSchema>;

export const flowNodeRecordSchema = z.object({
  id: z.string().min(1),
  kind: flowNodeKindSchema,
  title: z.string().min(1),
  moduleId: z.string().min(1).optional(),
  inputAssetIds: z.array(z.string().min(1)).default([]),
  outputAssetIds: z.array(z.string().min(1)).default([]),
  parameters: z.record(z.string(), z.unknown()).default({}),
  status: flowNodeStatusSchema,
  position: flowPositionSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  errorMessage: z.string().optional(),
});

export type FlowNodeRecord = z.infer<typeof flowNodeRecordSchema>;

export const flowEdgeRecordSchema = z.object({
  id: z.string().min(1),
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
});

export type FlowEdgeRecord = z.infer<typeof flowEdgeRecordSchema>;

export const flowRecordSchema = z.object({
  nodes: z.array(flowNodeRecordSchema),
  edges: z.array(flowEdgeRecordSchema),
});

export type FlowRecord = z.infer<typeof flowRecordSchema>;
