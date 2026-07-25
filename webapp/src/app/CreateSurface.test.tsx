import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CreateSurface } from "./CreateSurface";

describe("CreateSurface", () => {
  it("offers all three templates for a new deck", () => {
    render(
      <CreateSurface
        context={{ deckId: null, hasDrawing: false }}
        onDismiss={() => {}}
        onCreate={vi.fn()}
      />,
    );

    expect(screen.getByRole("radio", { name: /blank/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /test bench/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /diagram/i })).toBeInTheDocument();
    expect(screen.getByText(/new deck/i)).toBeInTheDocument();
  });

  it("hides diagram when the target deck already has a drawing", () => {
    render(
      <CreateSurface
        context={{ deckId: "drawn-overview", hasDrawing: true }}
        onDismiss={() => {}}
        onCreate={vi.fn()}
      />,
    );

    expect(screen.queryByRole("radio", { name: /diagram/i })).not.toBeInTheDocument();
    expect(screen.getByText(/drawn-overview/)).toBeInTheDocument();
  });

  it("submits kind, deck, name, template, and brief", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(
      <CreateSurface
        context={{ deckId: "spectra", hasDrawing: false }}
        onDismiss={() => {}}
        onCreate={onCreate}
      />,
    );

    await userEvent.type(screen.getByLabelText(/name/i), "Fourth Wall");
    await userEvent.type(screen.getByLabelText(/brief/i), "break it");
    await userEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(onCreate).toHaveBeenCalledWith({
      kind: "slide",
      deckId: "spectra",
      name: "Fourth Wall",
      template: "blank",
      brief: "break it",
    });
  });

  it("carries the chosen template and omits an empty brief", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(
      <CreateSurface
        context={{ deckId: null, hasDrawing: false }}
        onDismiss={() => {}}
        onCreate={onCreate}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: /test bench/i }));
    await userEvent.type(screen.getByLabelText(/name/i), "  Scratch Ui  ");
    await userEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(onCreate).toHaveBeenCalledWith({
      kind: "deck",
      name: "Scratch Ui",
      template: "test-bench",
    });
  });

  it("refuses to submit a nameless stamp", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(
      <CreateSurface
        context={{ deckId: null, hasDrawing: false }}
        onDismiss={() => {}}
        onCreate={onCreate}
      />,
    );

    expect(screen.getByRole("button", { name: /create/i })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /create/i }));
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("shows the endpoint's refusal inline and stays open", async () => {
    const onCreate = vi.fn().mockRejectedValue(new Error("deck already has a drawing"));
    render(
      <CreateSurface
        context={{ deckId: "spectra", hasDrawing: false }}
        onDismiss={() => {}}
        onCreate={onCreate}
      />,
    );

    await userEvent.type(screen.getByLabelText(/name/i), "Map");
    await userEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(await screen.findByText(/already has a drawing/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create/i })).toBeEnabled();
  });

  it("hands Cancel back to the dismisser", async () => {
    const onDismiss = vi.fn();
    render(
      <CreateSurface
        context={{ deckId: null, hasDrawing: false }}
        onDismiss={onDismiss}
        onCreate={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(onDismiss).toHaveBeenCalled();
  });
});
