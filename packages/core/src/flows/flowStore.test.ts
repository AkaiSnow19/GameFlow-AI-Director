import {
  attachFlowNodeOutputs,
  createEmptyProject,
  creativeVariantGeneratorModule,
  getCreativeVariantModuleNodeId,
  ModuleRegistry,
  updateFlowNodePosition,
} from "@gameflow/core";
import { describe, expect, it } from "vitest";

describe("flowStore", () => {
  it("creates a foundation flow and persists node positions", () => {
    const project = createEmptyProject(
      "Flow Project",
      new Date("2026-01-01T00:00:00.000Z"),
    );

    expect(project.flow.nodes).toHaveLength(3);
    expect(project.flow.edges).toHaveLength(2);

    const movedProject = updateFlowNodePosition(
      project,
      getCreativeVariantModuleNodeId(),
      { x: 120, y: 240 },
      new Date("2026-01-01T00:01:00.000Z"),
    );

    expect(
      movedProject.flow.nodes.find(
        (node) => node.id === getCreativeVariantModuleNodeId(),
      )?.position,
    ).toEqual({ x: 120, y: 240 });
  });

  it("attaches variant pack outputs to the creative generator node", async () => {
    const registry = new ModuleRegistry();
    registry.register(creativeVariantGeneratorModule);
    const project = createEmptyProject("Flow Project");
    const moduleNode = project.flow.nodes.find(
      (node) => node.id === getCreativeVariantModuleNodeId(),
    );

    if (!moduleNode) {
      throw new Error("Creative variant module node was not created.");
    }

    const result = await registry
      .get("growth.creative-variant-generator")
      .execute(moduleNode.parameters, { project });

    const updatedProject = attachFlowNodeOutputs(
      result.project,
      getCreativeVariantModuleNodeId(),
      result.createdAssetIds,
    );

    const updatedModuleNode = updatedProject.flow.nodes.find(
      (node) => node.id === getCreativeVariantModuleNodeId(),
    );

    expect(updatedModuleNode).toMatchObject({
      status: "completed",
      outputAssetIds: result.createdAssetIds,
    });
  });
});
