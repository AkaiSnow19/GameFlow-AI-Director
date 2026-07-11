import { render, screen, within } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { App } from "./App";
import { beforeEach, describe, expect, it } from "vitest";

describe("App", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("creates the first project and shows the foundation workspace", async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: /create project/i }));

    expect(screen.getByText("UA Variant Campaign")).toBeInTheDocument();
    expect(screen.getByText("VNG Demo Campaign Control Map")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /open input \/ brief/i }));
    expect(screen.getAllByLabelText(/import image/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/ai director/i)).toBeInTheDocument();
    expect(screen.getByText("Input / Brief")).toBeInTheDocument();
    expect(screen.getByText("Generated Variants")).toBeInTheDocument();
    const workflowNavigation = screen.getByRole("navigation", {
      name: /creative variant workflow steps/i,
    });
    expect(
      within(workflowNavigation).getAllByRole("button").map((button) =>
        button.textContent?.replace(/^\d/, "").replace(/\s+/g, " ").trim(),
      ),
    ).toEqual([
      "Input / Brief",
      "Generated Variants",
      "Review",
      "Approve",
      "Layout",
      "Export",
    ]);
    const directorPanel = screen.getByLabelText(/ai director/i);
    expect(within(directorPanel).getByText(/current · brief/i)).toBeInTheDocument();
    fireEvent.click(
      within(workflowNavigation).getByRole("button", {
        name: /generated variants/i,
      }),
    );
    expect(
      within(directorPanel).getByText(/current · variants/i),
    ).toBeInTheDocument();
  });

  it("loads the VNG demo campaign brief", async () => {
    render(<App />);

    const createProjectButton = await screen.findByRole(
      "button",
      { name: /create project/i },
      { timeout: 250 },
    ).catch(() => null);

    if (createProjectButton) {
      fireEvent.click(createProjectButton);
    }

    await screen.findByText("UA Variant Campaign");
    fireEvent.click(
      screen.getByRole("button", { name: /open vng demo campaign/i }),
    );

    expect(screen.getByText("VNG demo campaign")).toBeInTheDocument();
    expect(screen.getByText("Operation: Iron Pulse")).toBeInTheDocument();
    expect(screen.getByText("12 total variants")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /generate 12 variants/i }).length,
    ).toBe(1);
    fireEvent.click(
      screen.getByRole("button", { name: /reset to fresh vng demo/i }),
    );
    expect(screen.getByText(/fresh vng demo loaded/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /edit brief/i }));

    expect(
      screen.getByDisplayValue(
        "Nostalgia, Fast action, Power fantasy, Hero recognition, Cooperative combat, Excitement at launch",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("Arcade legend returns with modern firepower"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Channel for target 1")).toHaveValue("TikTok");
    expect(screen.getByLabelText("Market for target 1")).toHaveValue("Vietnam");
    expect(
      screen.getByText(/channels and markets are not combined automatically/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /add target pair/i }));

    expect(screen.getByText("5 target pairs")).toBeInTheDocument();
    expect(screen.getByLabelText("Channel for target 5")).toHaveValue("TikTok");
    expect(screen.getByLabelText("Market for target 5")).toHaveValue("Thailand");
  });
});
