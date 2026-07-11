import type { RegisteredWorkflowModule } from "./moduleTypes";

export class ModuleRegistry {
  private readonly modules = new Map<string, RegisteredWorkflowModule>();

  register(module: RegisteredWorkflowModule): void {
    if (this.modules.has(module.id)) {
      throw new Error(`Workflow module ${module.id} is already registered.`);
    }

    this.modules.set(module.id, module);
  }

  list(): RegisteredWorkflowModule[] {
    return [...this.modules.values()];
  }

  get(moduleId: string): RegisteredWorkflowModule {
    const module = this.modules.get(moduleId);

    if (!module) {
      throw new Error(`Workflow module ${moduleId} is not registered.`);
    }

    return module;
  }
}
