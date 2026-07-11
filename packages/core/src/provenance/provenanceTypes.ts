import { z } from "zod";

export const executionStatusSchema = z.enum([
  "succeeded",
  "failed",
  "cancelled",
]);

export type ExecutionStatus = z.infer<typeof executionStatusSchema>;

export const provenanceRecordSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().min(1),
  parentAssetIds: z.array(z.string().min(1)),
  moduleId: z.string().min(1),
  moduleVersion: z.string().min(1),
  workflowVersion: z.string().min(1).optional(),
  inputParameters: z.record(z.string(), z.unknown()),
  prompt: z.string().optional(),
  seed: z.number().int().optional(),
  modelIdentifiers: z.array(z.string()).default([]),
  timestamp: z.string().datetime(),
  status: executionStatusSchema,
  message: z.string().optional(),
});

export type ProvenanceRecord = z.infer<typeof provenanceRecordSchema>;
