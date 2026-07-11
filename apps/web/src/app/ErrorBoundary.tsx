import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  message: string | null;
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = {
    message: null,
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      message:
        error instanceof Error
          ? error.message
          : "The workspace could not be rendered.",
    };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error("Workspace render failed", error, info);
  }

  override render() {
    if (this.state.message) {
      return (
        <main className="launch-shell">
          <section className="launch-panel">
            <p className="eyebrow">GameFlow AI</p>
            <h1>Workspace needs a refresh</h1>
            <p className="launch-copy">{this.state.message}</p>
            <button
              className="primary-action"
              onClick={() => window.location.reload()}
            >
              Reload Workspace
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
