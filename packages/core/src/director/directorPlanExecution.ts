import type { RegisteredWorkflowModule } from "../modules/moduleTypes";
import type { DirectorPlan, DirectorPlanStep } from "./directorTypes";

export type DirectorPlanToolStep = {
  step: DirectorPlanStep;
  module: RegisteredWorkflowModule;
};

export function getRegisteredDirectorPlanToolSteps(
  plan: DirectorPlan,
  modules: RegisteredWorkflowModule[],
): DirectorPlanToolStep[] {
  return plan.steps.flatMap((step) => {
    if (!step.toolId) {
      return [];
    }

    const module = modules.find((candidate) => candidate.id === step.toolId);

    return module ? [{ step, module }] : [];
  });
}

export function planStepMentionsCreativeVariants(step: DirectorPlanStep): boolean {
  const text = `${step.title} ${step.rationale}`.toLowerCase();

  return text.includes("creative") && text.includes("variant");
}
