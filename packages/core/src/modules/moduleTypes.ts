import { z } from "zod";
import type { ProjectRecord } from "../projects/projectTypes";

export const modulePortKindSchema = z.enum([
  "asset",
  "text",
  "number",
  "boolean",
  "choice",
]);

export type ModulePortKind = z.infer<typeof modulePortKindSchema>;

export const modulePortSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: modulePortKindSchema,
  required: z.boolean(),
  description: z.string().optional(),
});

export type ModulePort = z.infer<typeof modulePortSchema>;

export type ModuleExecutionContext = {
  project: ProjectRecord;
  now?: Date;
};

export type WorkflowResult = {
  project: ProjectRecord;
  createdAssetIds: string[];
  message: string;
};

export type WorkflowModule<TInput> = {
  id: string;
  version: string;
  name: string;
  description: string;
  categories: string[];
  capabilities: string[];
  inputs: ModulePort[];
  outputs: ModulePort[];
  confirmation: "never" | "expensive" | "always";
  supportsProgress: boolean;
  supportsCancel: boolean;
  cacheable: boolean;
  inputSchema: z.ZodType<TInput>;
  execute: (
    input: TInput,
    context: ModuleExecutionContext,
  ) => Promise<WorkflowResult>;
};

export type RegisteredWorkflowModule = Omit<
  WorkflowModule<unknown>,
  "inputSchema" | "execute"
> & {
  inputSchema: z.ZodType<unknown>;
  execute: (
    input: unknown,
    context: ModuleExecutionContext,
  ) => Promise<WorkflowResult>;
};
