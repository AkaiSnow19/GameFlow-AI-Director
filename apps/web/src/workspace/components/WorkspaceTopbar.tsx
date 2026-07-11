import { RotateCcw } from "lucide-react";

type WorkspaceTopbarProps = {
  projectName: string;
  onResetProject: () => void;
};

export function WorkspaceTopbar({
  projectName,
  onResetProject,
}: WorkspaceTopbarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span>GameFlow</span>
        <strong>AI</strong>
      </div>
      <div className="project-title">
        <span>Project</span>
        <strong>{projectName}</strong>
      </div>
      <button className="icon-button" onClick={onResetProject}>
        <RotateCcw aria-hidden="true" />
        <span className="sr-only">Reset local project</span>
      </button>
    </header>
  );
}
