import { gameflowDirectorProfile } from "@gameflow/core";
import { Activity, MessageSquare, Send, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import type { ProjectWorkspace } from "../../app/useProjectWorkspace";
import type { LayoutMiraCompositionResult } from "../layoutMiraComposition";

export type DirectorPanelStageContext = {
  /** Human-readable workflow stage, for example `Review` or `Layout`. */
  stage: string;
  /** The concise subject Mira is currently working with. */
  title: string;
  /** Optional one-line explanation of what Mira can do in this context. */
  detail?: string;
  /** Optional stage-specific composer hint. */
  promptPlaceholder?: string;
};

type DirectorPanelProps = {
  onRequestLayoutComposition?: () => Promise<LayoutMiraCompositionResult>;
  workspace: ProjectWorkspace;
  stageContext?: DirectorPanelStageContext;
};

const maximumVisibleMessages = 4;

export function DirectorPanel({
  onRequestLayoutComposition,
  workspace,
  stageContext,
}: DirectorPanelProps) {
  const [chatDraft, setChatDraft] = useState("");
  const [isStageActionBusy, setIsStageActionBusy] = useState(false);
  const baseContext = stageContext ?? getFallbackContext(workspace);
  const context = getFocusedVariantContext(baseContext, workspace);
  const recentMessages = useMemo(
    () => getRecentUsefulMessages(workspace.directorMessages, context.stage),
    [context.stage, workspace.directorMessages],
  );
  const genericActivity = getStageActivityCopy(context.stage);

  return (
    <aside className="director-panel mira-panel" aria-label="AI Director">
      <header className="director-title mira-title">
        <Sparkles aria-hidden="true" />
        <div>
          <strong>{gameflowDirectorProfile.name}</strong>
          <span>{gameflowDirectorProfile.title}</span>
        </div>
      </header>

      <section className="director-chat-card mira-chat-card">
        <div
          className="chat-card-header"
          aria-label={`Mira context: ${context.stage}`}
        >
          <div>
            <p className="eyebrow">Current · {context.stage}</p>
            <strong>{context.title}</strong>
            {context.detail ? <span>{context.detail}</span> : null}
          </div>
          <MessageSquare aria-hidden="true" />
        </div>

        <div className="chat-thread" aria-live="polite">
          {isStageActionBusy ? (
            <section
              className="mira-activity-card running"
              aria-label="Mira layout activity"
            >
              <Activity aria-hidden="true" />
              <div>
                <span>Mira is working on this stage</span>
                <strong>Inspecting the source and applying editable framing</strong>
                <small>Analyzing the active creative, crops, and safe areas.</small>
              </div>
              <progress aria-label="Layout analysis in progress" />
            </section>
          ) : null}

          {workspace.isDirectorBusy &&
          !isStageActionBusy &&
          workspace.miraReviewActivity?.status !== "running" ? (
            <section
              className="mira-activity-card running"
              aria-label={`Mira ${context.stage} activity`}
            >
              <Activity aria-hidden="true" />
              <div>
                <span>Mira is working in {context.stage}</span>
                <strong>{genericActivity.title}</strong>
                <small>{genericActivity.detail}</small>
              </div>
              <progress aria-label="Mira request in progress" />
            </section>
          ) : null}

          {workspace.miraReviewActivity?.status === "running" ? (
            <section
              className="mira-activity-card running"
              aria-label="Mira review activity"
            >
              <Activity aria-hidden="true" />
              <div>
                <span>Mira is working</span>
                <strong>{workspace.miraReviewActivity.currentStep}</strong>
                <small>{workspace.miraReviewActivity.summary}</small>
              </div>
              <progress
                max={workspace.miraReviewActivity.totalSteps}
                value={workspace.miraReviewActivity.completedSteps}
              />
            </section>
          ) : null}

          {recentMessages.length > 0 ? (
            recentMessages.map((message) => (
              <article
                className={`chat-message ${message.sender}`}
                key={message.id}
              >
                <span>{message.sender === "user" ? "You" : "Mira"}</span>
                <p>{message.content}</p>
              </article>
            ))
          ) : (
            <p className="chat-empty">
              Start a conversation. Mira automatically uses this stage and the
              current campaign context.
            </p>
          )}
        </div>

        <form
          className="chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            const message = chatDraft.trim();

            if (!message) {
              return;
            }

            setChatDraft("");

            if (
              onRequestLayoutComposition &&
              isLayoutCompositionRequest(message, context)
            ) {
              setIsStageActionBusy(true);
              void requestLayoutComposition({
                  message,
                  onRequestLayoutComposition,
                  workspace,
                })
                .finally(() => setIsStageActionBusy(false));
              return;
            }

            void workspace.sendDirectorMessage(message, context);
          }}
        >
          <textarea
            aria-label="Message Mira"
            placeholder={
              context.promptPlaceholder ?? `Ask Mira about ${context.stage}...`
            }
            value={chatDraft}
            onChange={(event) => setChatDraft(event.currentTarget.value)}
          />
          <button
            className="primary-action compact"
            disabled={
              workspace.isDirectorBusy || isStageActionBusy || !chatDraft.trim()
            }
            type="submit"
          >
            <Send aria-hidden="true" />
            {workspace.isDirectorBusy || isStageActionBusy ? "Working" : "Send"}
          </button>
        </form>
      </section>

      <p className="mira-disclaimer">
        Mira uses the current stage context. Confirm creative decisions before
        export.
      </p>
    </aside>
  );
}

function getFocusedVariantContext(
  context: DirectorPanelStageContext,
  workspace: ProjectWorkspace,
): DirectorPanelStageContext {
  const focus = workspace.miraVariantFocus;

  if (context.stage.toLowerCase() !== "review" || !focus) {
    return context;
  }

  return {
    ...context,
    title: `Refine ${focus.name}`,
    detail: `${focus.channel} / ${focus.market} is active. Ask Mira to revise its hook, copy, CTA, tone, or localization.`,
    promptPlaceholder: "Try: Make the hook punchier and keep the CTA concise...",
  };
}

async function requestLayoutComposition({
  message,
  onRequestLayoutComposition,
  workspace,
}: {
  message: string;
  onRequestLayoutComposition: () => Promise<LayoutMiraCompositionResult>;
  workspace: ProjectWorkspace;
}) {
  workspace.appendDirectorConversation([{ content: message, sender: "user" }]);

  try {
    const result = await onRequestLayoutComposition();
    workspace.appendDirectorConversation([
      { content: result.summary, sender: "director" },
    ]);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Mira could not prepare the layout. Check the selected source image and try again.";
    workspace.appendDirectorConversation([{ content: message, sender: "director" }]);
  }
}

function isLayoutCompositionRequest(
  message: string,
  context: DirectorPanelStageContext,
): boolean {
  if (context.stage.trim().toLowerCase() !== "layout") {
    return false;
  }

  const normalizedMessage = message.toLowerCase();
  const asksForAction =
    /\b(draw|place|apply|set|create|help|prepare|fix|improve|recommend|optimi[sz]e|reframe)\b/.test(
      normalizedMessage,
    ) ||
    /\b(adjust(?:ing)?|arrang(?:e|ing)|refin(?:e|ing)|fram(?:e|ing)|cropp?(?:ing)?)\b/.test(
      normalizedMessage,
    );
  const mentionsComposition =
    /\b(box|boxes|headline|cta|logo|layout|format|composition|framing|crop|safe area)\b/.test(
      normalizedMessage,
    );
  const directlyRequestsAnalysis =
    /\b(analy[sz]e|compose|composition|safe area)\b/.test(normalizedMessage);

  return (asksForAction && mentionsComposition) || directlyRequestsAnalysis;
}

function getFallbackContext(
  workspace: ProjectWorkspace,
): DirectorPanelStageContext {
  if (workspace.latestVariantPack) {
    return {
      stage: "Campaign",
      title: "Generated variants ready",
      detail:
        "Ask Mira to compare candidates, explain tradeoffs, or recommend the next action.",
      promptPlaceholder: "Ask Mira about these variants...",
    };
  }

  return {
    stage: "Input / Brief",
    title: "Build the creative brief",
    detail:
      "Ask Mira to clarify the brief, find missing constraints, or prepare a generation plan.",
    promptPlaceholder: "Ask Mira to improve the brief...",
  };
}

function getRecentUsefulMessages(
  messages: ProjectWorkspace["directorMessages"],
  stage: string,
): Array<ProjectWorkspace["directorMessages"][number] & { content: string }> {
  const recentMessages: Array<
    ProjectWorkspace["directorMessages"][number] & { content: string }
  > = [];
  const seenMessages = new Set<string>();

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const content =
      message.sender === "director"
        ? sanitizeDirectorDisplayMessage(message.content, stage).trim()
        : message.content.trim();
    const messageKey = `${message.sender}:${content.toLowerCase()}`;

    if (!content || seenMessages.has(messageKey)) {
      continue;
    }

    seenMessages.add(messageKey);
    recentMessages.push({ ...message, content });

    if (recentMessages.length === maximumVisibleMessages) {
      break;
    }
  }

  return recentMessages.reverse();
}

function sanitizeDirectorDisplayMessage(content: string, stage: string): string {
  const lowerContent = content.toLowerCase();

  if (
    lowerContent.includes("invalid_type") ||
    lowerContent.includes("expected string") ||
    lowerContent.includes("unexpected token") ||
    lowerContent.includes("json.parse")
  ) {
    return stage.trim().toLowerCase() === "brief"
      ? "Mira could not read a structured brief update from the local model, so no ambiguous fields were changed. Try naming the field and the exact value."
      : "Mira could not read a structured response from the local model. No workflow state was changed; try a more specific request.";
  }

  if (
    lowerContent.includes("could not reach the local model server") ||
    lowerContent.includes("failed to fetch") ||
    lowerContent.includes("networkerror")
  ) {
    return "Mira could not reach the local model. Check LM Studio, then try again; the current workflow remains available.";
  }

  return content;
}

function getStageActivityCopy(stage: string): { title: string; detail: string } {
  switch (stage.trim().toLowerCase()) {
    case "brief":
      return {
        title: "Updating the campaign brief",
        detail: "Reading the current targets and applying only validated field changes.",
      };
    case "variants":
      return {
        title: "Working with the generated pack",
        detail: "Reading campaign coverage, variant scores, and production constraints.",
      };
    case "approve":
      return {
        title: "Preparing the A/B recommendation",
        detail: "Comparing only the candidates in the current draft.",
      };
    case "export":
      return {
        title: "Checking the approved package",
        detail: "Verifying approved candidates and their handoff assets.",
      };
    default:
      return {
        title: "Applying your request",
        detail: "Using the current stage and saved project context.",
      };
  }
}
