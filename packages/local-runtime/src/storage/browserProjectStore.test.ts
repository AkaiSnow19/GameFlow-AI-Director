import {
  addImportedImageAsset,
  createEmptyProject,
  validateProject,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";
import { createBrowserProjectStore } from "./browserProjectStore";

describe("createBrowserProjectStore", () => {
  it("saves and reloads a project with imported assets", async () => {
    const store = createBrowserProjectStore();
    const project = addImportedImageAsset(createEmptyProject("Stored Project"), {
      name: "imported",
      originalFileName: "imported.png",
      mimeType: "image/png",
      dataUrl: "data:image/png;base64,test",
      tags: ["imported"],
    });

    await store.clearProject();
    await store.saveProject(project);

    const loadedProject = await store.loadProject();
    expect(loadedProject).not.toBeNull();
    expect(validateProject(loadedProject)).toMatchObject({
      name: "Stored Project",
      assets: [
        {
          name: "imported",
          kind: "image",
          status: "imported",
        },
      ],
    });
  });
});
