import type { AssetRecord } from "./assetTypes";
import { syncFoundationFlow } from "../flows/flowStore";
import type { ProjectRecord } from "../projects/projectTypes";

export type ImportedImageInput = {
  name: string;
  originalFileName: string;
  mimeType: string;
  dataUrl: string;
  tags?: string[];
};

export function addImportedImageAsset(
  project: ProjectRecord,
  input: ImportedImageInput,
  now = new Date(),
): ProjectRecord {
  const timestamp = now.toISOString();
  const asset: AssetRecord = {
    id: crypto.randomUUID(),
    kind: "image",
    name: input.name,
    originalFileName: input.originalFileName,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
    metadata: {},
    tags: input.tags ?? ["imported"],
    version: 1,
    parentAssetIds: [],
    createdAt: timestamp,
    updatedAt: timestamp,
    status: "imported",
  };

  return syncFoundationFlow({
    ...project,
    selectedAssetId: asset.id,
    assets: [...project.assets, asset],
    updatedAt: timestamp,
  });
}

export function getAsset(project: ProjectRecord, assetId: string): AssetRecord {
  const asset = project.assets.find((candidate) => candidate.id === assetId);

  if (!asset) {
    throw new Error(`Asset ${assetId} was not found in this project.`);
  }

  return asset;
}

export function getSelectedAsset(project: ProjectRecord): AssetRecord | undefined {
  if (!project.selectedAssetId) {
    return project.assets[0];
  }

  return project.assets.find((asset) => asset.id === project.selectedAssetId);
}

export function getAssetPreviewDataUrl(
  project: ProjectRecord,
  asset: AssetRecord | undefined,
): string | undefined {
  if (!asset) {
    return undefined;
  }

  if (asset.dataUrl) {
    return asset.dataUrl;
  }

  const parentAsset = asset.parentAssetIds
    .map((parentId) => project.assets.find((candidate) => candidate.id === parentId))
    .find(Boolean);

  return getAssetPreviewDataUrl(project, parentAsset);
}
