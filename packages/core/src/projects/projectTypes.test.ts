import { createEmptyProject, validateProject } from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("projectTypes", () => {
  it("creates projects with an empty Director conversation", () => {
    expect(createEmptyProject("Conversation Test").directorMessages).toEqual([]);
  });

  it("migrates older saved projects without Director messages", () => {
    const oldProject: Record<string, unknown> = {
      ...createEmptyProject("Old Project"),
    };
    delete oldProject.directorMessages;

    expect(validateProject(oldProject).directorMessages).toEqual([]);
  });
});
