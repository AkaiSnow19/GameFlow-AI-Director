import type { AssetRecord } from "@gameflow/core";
import { Box, ImagePlus, Trash2 } from "lucide-react";

type AssetSidebarProps = {
  assets: AssetRecord[];
  selectedAssetId: string | undefined;
  getPreviewDataUrl: (asset: AssetRecord | undefined) => string | undefined;
  onImportImage: (file: File | undefined) => void;
  onRemoveAsset?: (assetId: string) => void;
  onSelectAsset: (assetId: string) => void;
};

export function AssetSidebar({
  assets,
  selectedAssetId,
  getPreviewDataUrl,
  onImportImage,
  onRemoveAsset,
  onSelectAsset,
}: AssetSidebarProps) {
  return (
    <aside className="left-rail" aria-label="Project assets">
      <header className="asset-panel-header">
        <div>
          <p className="panel-heading">Assets</p>
          <strong>{assets.length} project image{assets.length === 1 ? "" : "s"}</strong>
        </div>
      </header>

      <details className="asset-import-drawer" open={assets.length === 0}>
        <summary>
          <span>Add source image</span>
          <small>Import</small>
        </summary>
        <label className="import-button">
          <ImagePlus aria-hidden="true" />
          Import Image
          <input
            aria-label="Import image"
            type="file"
            accept="image/*"
            onChange={(event) => {
              onImportImage(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </details>

      <div className="asset-list">
        {assets.length === 0 ? (
          <p className="empty-copy">Import a winning creative, logo, or reference frame.</p>
        ) : (
          assets.map((asset) => {
            const previewDataUrl = getPreviewDataUrl(asset);

            return (
              <div className="asset-row-shell" key={asset.id}>
                <button
                  className={
                    asset.id === selectedAssetId ? "asset-row selected" : "asset-row"
                  }
                  onClick={() => onSelectAsset(asset.id)}
                  type="button"
                >
                  {previewDataUrl ? (
                    <img src={previewDataUrl} alt="" />
                  ) : (
                    <Box aria-hidden="true" />
                  )}
                  <span>
                    <strong>{asset.name}</strong>
                    <small>
                      {asset.kind} v{asset.version}
                    </small>
                  </span>
                </button>
                {onRemoveAsset && asset.status === "imported" ? (
                  <button
                    aria-label={`Remove ${asset.name}`}
                    className="asset-remove-button"
                    title="Remove imported image"
                    type="button"
                    onClick={() => onRemoveAsset(asset.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
