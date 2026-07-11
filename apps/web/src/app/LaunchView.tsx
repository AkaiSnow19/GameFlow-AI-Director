import { Play, Sparkles } from "lucide-react";

type LaunchViewProps = {
  heading: string;
  message: string;
  isLoading?: boolean;
  onCreateProject?: () => void;
};

export function LaunchView({
  heading,
  message,
  isLoading = false,
  onCreateProject,
}: LaunchViewProps) {
  return (
    <main className="launch-shell">
      <section className="launch-panel">
        <div className="brand-mark">
          <Sparkles aria-hidden="true" />
        </div>
        <p className="eyebrow">GameFlow AI</p>
        <h1>{heading}</h1>
        <p className="launch-copy">{message}</p>
        {!isLoading && onCreateProject ? (
          <button className="primary-action" onClick={onCreateProject}>
            <Play aria-hidden="true" />
            Create Project
          </button>
        ) : null}
      </section>
    </main>
  );
}
