import { z } from "zod";

export const assetKindSchema = z.enum([
  "image",
  "mask",
  "depth",
  "normal",
  "material",
  "video",
  "mesh",
  "splat",
  "scene",
  "text",
  "metadata",
]);

export type AssetKind = z.infer<typeof assetKindSchema>;

export const assetStatusSchema = z.enum([
  "imported",
  "generated",
  "failed",
]);

export type AssetStatus = z.infer<typeof assetStatusSchema>;

export const assetRecordSchema = z.object({
  id: z.string().min(1),
  kind: assetKindSchema,
  name: z.string().min(1),
  originalFileName: z.string().min(1).optional(),
  mimeType: z.string().min(1).optional(),
  dataUrl: z.string().min(1).optional(),
  content: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  tags: z.array(z.string().min(1)).default([]),
  version: z.number().int().positive(),
  parentAssetIds: z.array(z.string().min(1)).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  status: assetStatusSchema,
  provenanceId: z.string().min(1).optional(),
});

export type AssetRecord = z.infer<typeof assetRecordSchema>;

export function isImageAsset(asset: AssetRecord): boolean {
  return asset.kind === "image" && Boolean(asset.dataUrl);
}
