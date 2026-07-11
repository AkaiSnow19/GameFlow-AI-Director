import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProjectWorkspace } from "../../app/useProjectWorkspace";
import { DirectorPanel } from "./DirectorPanel";

describe("DirectorPanel layout actions", () => {
  it("shows the focused Review variant as Mira's active context", () => {
    const workspace = {
      directorMessages: [],
      isDirectorBusy: false,
      miraReviewActivity: null,
      miraVariantFocus: {
        variantPackAssetId: "pack-1",
        variantKey: "variant-1",
        name: "Challenge Hook",
        channel: "TikTok",
        market: "Vietnam",
      },
      sendDirectorMessage: vi.fn(),
    } as unknown as ProjectWorkspace;

    render(
      <DirectorPanel
        stageContext={{ stage: "Review", title: "Choose candidates" }}
        workspace={workspace}
      />,
    );

    expect(screen.getByText("Refine Challenge Hook")).toBeInTheDocument();
    expect(screen.getByText(/TikTok \/ Vietnam is active/)).toBeInTheDocument();
  });

  it("runs the mounted layout action for a request to draw boxes", async () => {
    const onRequestLayoutComposition = vi.fn().mockResolvedValue({
      appliedFormatCount: 4,
      summary: "Applied editable layout boxes to 4 formats.",
    });
    const workspace = {
      appendDirectorConversation: vi.fn(),
      directorMessages: [],
      isDirectorBusy: false,
      miraReviewActivity: null,
      sendDirectorMessage: vi.fn(),
    } as unknown as ProjectWorkspace;

    render(
      <DirectorPanel
        onRequestLayoutComposition={onRequestLayoutComposition}
        stageContext={{
          stage: "Layout",
          title: "Adapt approved creatives",
        }}
        workspace={workspace}
      />,
    );

    fireEvent.change(screen.getByLabelText("Message Mira"), {
      target: { value: "Mira, draw the boxes for this layout." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(onRequestLayoutComposition).toHaveBeenCalledTimes(1);
    });

    expect(workspace.sendDirectorMessage).not.toHaveBeenCalled();
    expect(workspace.appendDirectorConversation).toHaveBeenNthCalledWith(1, [
      { content: "Mira, draw the boxes for this layout.", sender: "user" },
    ]);
    expect(workspace.appendDirectorConversation).toHaveBeenNthCalledWith(2, [
      {
        content: "Applied editable layout boxes to 4 formats.",
        sender: "director",
      },
    ]);
  });

  it("keeps ordinary Layout questions in the normal conversation flow", () => {
    const workspace = {
      appendDirectorConversation: vi.fn(),
      directorMessages: [],
      isDirectorBusy: false,
      miraReviewActivity: null,
      sendDirectorMessage: vi.fn(),
    } as unknown as ProjectWorkspace;
    const onRequestLayoutComposition = vi.fn();

    render(
      <DirectorPanel
        onRequestLayoutComposition={onRequestLayoutComposition}
        stageContext={{ stage: "Layout", title: "Adapt approved creatives" }}
        workspace={workspace}
      />,
    );

    fireEvent.change(screen.getByLabelText("Message Mira"), {
      target: { value: "Why is the CTA on the right?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(onRequestLayoutComposition).not.toHaveBeenCalled();
    expect(workspace.sendDirectorMessage).toHaveBeenCalledWith(
      "Why is the CTA on the right?",
      expect.objectContaining({ stage: "Layout" }),
    );
  });

  it.each([
    "Could you help me to adjusting the Mira layout framing?",
    "Could you help me to arrange the layout?",
    "Refine this format and recommend the boxes",
  ])("runs the mounted artboard action for: %s", async (message) => {
    const onRequestLayoutComposition = vi.fn().mockResolvedValue({
      appliedFormatCount: 4,
      summary: "Mira framed all four formats.",
    });
    const workspace = {
      appendDirectorConversation: vi.fn(),
      directorMessages: [],
      isDirectorBusy: false,
      miraReviewActivity: null,
      sendDirectorMessage: vi.fn(),
    } as unknown as ProjectWorkspace;

    render(
      <DirectorPanel
        onRequestLayoutComposition={onRequestLayoutComposition}
        stageContext={{ stage: "Layout", title: "Adapt approved creatives" }}
        workspace={workspace}
      />,
    );

    fireEvent.change(screen.getByLabelText("Message Mira"), {
      target: { value: message },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(onRequestLayoutComposition).toHaveBeenCalledTimes(1);
    });
    expect(workspace.sendDirectorMessage).not.toHaveBeenCalled();
  });
});
