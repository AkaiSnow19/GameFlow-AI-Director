import { LaunchView } from "./LaunchView";
import { useProjectWorkspace } from "./useProjectWorkspace";
import { WorkspacePage } from "../workspace/WorkspacePage";

export function App() {
  const workspace = useProjectWorkspace();

  if (workspace.isLoadingProject) {
    return (
      <LaunchView
        heading="Loading workspace"
        message={workspace.statusMessage}
        isLoading
      />
    );
  }

  if (!workspace.project) {
    return (
      <LaunchView
        heading="Creative variant generator"
        message={workspace.statusMessage}
        onCreateProject={workspace.createProject}
      />
    );
  }

  return <WorkspacePage workspace={workspace} />;
}
