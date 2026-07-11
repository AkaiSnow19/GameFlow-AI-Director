import {
  addImportedImageAsset,
  createEmptyProject,
  mockImageVersionModule,
  ModuleRegistry,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("mockImageVersionModule", () => {
  it("registers and creates a versioned image asset with provenance", async () => {
    const registry = new ModuleRegistry();
    registry.register(mockImageVersionModule);

    const project = addImportedImageAsset(
      createEmptyProject("Test Project", new Date("2026-01-01T00:00:00.000Z")),
      {
        name: "source",
        originalFileName: "source.png",
        mimeType: "image/png",
        dataUrl: "data:image/png;base64,test",
        tags: ["concept"],
      },
      new Date("2026-01-01T00:01:00.000Z"),
    );

    const sourceAsset = project.assets[0];
    const module = registry.get("mock.image-version");
    const result = await module.execute(
      {
        sourceAssetId: sourceAsset.id,
        instruction: "Create the next approved version.",
      },
      {
        project,
        now: new Date("2026-01-01T00:02:00.000Z"),
      },
    );

    expect(result.createdAssetIds).toHaveLength(1);
    expect(result.project.assets).toHaveLength(2);

    const generatedAsset = result.project.assets[1];
    expect(generatedAsset.status).toBe("generated");
    expect(generatedAsset.version).toBe(2);
    expect(generatedAsset.parentAssetIds).toEqual([sourceAsset.id]);
    expect(generatedAsset.tags).toContain("mock-output");
    expect(generatedAsset.dataUrl).toBeUndefined();

    expect(result.project.provenance).toHaveLength(1);
    expect(result.project.provenance[0]).toMatchObject({
      assetId: generatedAsset.id,
      parentAssetIds: [sourceAsset.id],
      moduleId: "mock.image-version",
      moduleVersion: "0.1.0",
      status: "succeeded",
      prompt: "Create the next approved version.",
    });
  });
});
