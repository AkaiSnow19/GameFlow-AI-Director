import { useCallback, useEffect, useRef, useState } from "react";
import type { ProjectWorkspace } from "../app/useProjectWorkspace";
import {
  DirectorPanel,
  type DirectorPanelStageContext,
} from "./components/DirectorPanel";
import {
  EditorFlow,
  type EditorMode,
  type WorkflowStageReadiness,
} from "./components/EditorFlow";
import type {
  LayoutMiraCompositionAction,
  OnLayoutMiraCompositionActionChange,
} from "./layoutMiraComposition";
import { WorkspaceTopbar } from "./components/WorkspaceTopbar";

type WorkspacePageProps = {
  workspace: ProjectWorkspace;
};

export function WorkspacePage({ workspace }: WorkspacePageProps) {
  const [activeMode, setActiveMode] = useState<EditorMode>("flow");
  const layoutMiraCompositionActionRef =
    useRef<LayoutMiraCompositionAction | null>(null);
  const stageReadiness = getWorkflowStageReadiness(workspace);
  const stageContext = createDirectorStageContext(activeMode, stageReadiness);
  const registerLayoutMiraCompositionAction =
    useCallback<OnLayoutMiraCompositionActionChange>((action) => {
      layoutMiraCompositionActionRef.current = action;
    }, []);
  const requestLayoutMiraComposition = useCallback(async () => {
    const action = layoutMiraCompositionActionRef.current;

    if (!action) {
      throw new Error(
        "Open an approved creative in Layout before asking Mira to draw its boxes.",
      );
    }

    return action();
  }, []);

  useEffect(() => {
    if (
      !stageReadiness.canReview &&
      ["review", "approval", "layout", "export"].includes(activeMode)
    ) {
      setActiveMode("brief");
      return;
    }

    if (activeMode === "approval" && !stageReadiness.canApprove) {
      setActiveMode("review");
      return;
    }

    if (
      (activeMode === "layout" || activeMode === "export") &&
      !stageReadiness.canLayout
    ) {
      setActiveMode(
        stageReadiness.canApprove ? "approval" : "review",
      );
    }
  }, [activeMode, stageReadiness.canApprove, stageReadiness.canLayout, stageReadiness.canReview]);

  if (!workspace.project) {
    return null;
  }

  const openMode = (mode: EditorMode) => {
    if (mode === "review" && !stageReadiness.canReview) {
      return;
    }

    if (mode === "approval" && !stageReadiness.canApprove) {
      return;
    }

    if (mode === "layout" && !stageReadiness.canLayout) {
      return;
    }

    if (mode === "export" && !stageReadiness.canExport) {
      return;
    }

    setActiveMode(mode);
  };

  return (
    <main className="workspace-shell">
      <WorkspaceTopbar
        projectName={workspace.project.name}
        onResetProject={() => void workspace.resetProject()}
      />
      <section className="workspace-grid">
        <EditorFlow
          activeMode={activeMode}
          onLayoutMiraCompositionActionChange={
            registerLayoutMiraCompositionAction
          }
          onModeChange={openMode}
          stageReadiness={stageReadiness}
          workspace={workspace}
        />
        <DirectorPanel
          onRequestLayoutComposition={
            activeMode === "layout" ? requestLayoutMiraComposition : undefined
          }
          stageContext={stageContext}
          workspace={workspace}
        />
      </section>
    </main>
  );
}

function getWorkflowStageReadiness(
  workspace: ProjectWorkspace,
): WorkflowStageReadiness {
  const variantPack = workspace.selectedVariantPack ?? workspace.latestVariantPack;
  const variants = Array.isArray(variantPack?.metadata.variants)
    ? variantPack.metadata.variants
    : [];
  const validVariantKeys = new Set(
    variants
      .filter(isRecord)
      .map((variant) => {
        const channel = String(variant.channel ?? "").trim();
        const market = String(variant.market ?? "").trim();
        const name = String(variant.name ?? "").trim();

        return channel && market && name ? `${channel}-${market}-${name}` : "";
      })
      .filter(Boolean),
  );
  const compareKeys = [
    ...new Set(getStringArray(variantPack?.metadata.shortlistedVariantKeys)),
  ].filter((key) => validVariantKeys.has(key));
  const approvedPlan = variantPack?.metadata.approvedTestPlan;
  const rawApprovedKeys = getStringArray(
    isRecord(approvedPlan) ? approvedPlan.candidateKeys : undefined,
  );
  const approvedKeys = [...new Set(rawApprovedKeys)].filter((key) =>
    validVariantKeys.has(key),
  );
  const hasApprovedPlan =
    approvedKeys.length > 0 &&
    approvedKeys.length === rawApprovedKeys.length &&
    approvedKeys.every((key) => compareKeys.includes(key));

  return {
    approvedCandidateCount: hasApprovedPlan ? approvedKeys.length : 0,
    canApprove: compareKeys.length > 0,
    canExport: hasApprovedPlan,
    canLayout: hasApprovedPlan,
    canReview: Boolean(variantPack),
    compareCandidateCount: compareKeys.length,
    variantCount: variants.length,
  };
}

function getStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function createDirectorStageContext(
  activeMode: EditorMode,
  readiness: WorkflowStageReadiness,
): DirectorPanelStageContext {
  switch (activeMode) {
    case "brief":
      return {
        stage: "Brief",
        title: "Shape the campaign brief",
        detail: "Ask Mira to update fields or add a specific channel–market target pair.",
        promptPlaceholder: "Try: Add TikTok for Thailand...",
      };
    case "generated":
      return {
        stage: "Variants",
        title: `${readiness.variantCount} generated variant${readiness.variantCount === 1 ? "" : "s"}`,
        detail: "Ask Mira to explain coverage, identify risks, or find promising hooks.",
        promptPlaceholder: "Ask Mira about the generated variants...",
      };
    case "review":
      return {
        stage: "Review",
        title: "Choose the strongest candidates",
        detail: `Mira can apply a focused draft from ${readiness.variantCount} variants, including market quotas.`,
        promptPlaceholder: "Try: Pick 3 — 2 Vietnam, 1 Thailand...",
      };
    case "approval":
      return {
        stage: "Approve",
        title: "Confirm the A/B test plan",
        detail: `${readiness.compareCandidateCount} candidate${readiness.compareCandidateCount === 1 ? "" : "s"} in the draft. Mira prepares the recommendation; you approve it.`,
        promptPlaceholder: "Ask Mira to recommend the A/B plan...",
      };
    case "layout":
      return {
        stage: "Layout",
        title: "Adapt approved creatives",
        detail: `${readiness.approvedCandidateCount} approved candidate${readiness.approvedCandidateCount === 1 ? "" : "s"} ready for channel layouts.`,
        promptPlaceholder: "Ask Mira about crops or composition...",
      };
    case "export":
      return {
        stage: "Export",
        title: "Package approved outputs",
        detail: `Only the ${readiness.approvedCandidateCount} approved candidate${readiness.approvedCandidateCount === 1 ? " is" : "s are"} eligible for export.`,
        promptPlaceholder: "Ask Mira to check export readiness...",
      };
    default:
      return {
        stage: "Campaign",
        title: "Creative production overview",
        detail: "Open a stage and Mira will automatically work with that context.",
        promptPlaceholder: "Ask Mira about this campaign...",
      };
  }
}
