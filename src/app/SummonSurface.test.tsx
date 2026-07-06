import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SummonSurface } from "./SummonSurface";

describe("SummonSurface", () => {
  it("renders nothing without an active summon", () => {
    const { container } = render(
      <SummonSurface
        summon={null}
        onCreateScene={() => {}}
        onJump={() => {}}
        onDismiss={() => {}}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("submits a create scene title from a real form field", () => {
    const onCreateScene = vi.fn();

    render(
      <SummonSurface
        summon="create-scene"
        onCreateScene={onCreateScene}
        onJump={() => {}}
        onDismiss={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("Scene title"), {
      target: { value: "Camera notes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create scene" }));

    expect(screen.getByRole("dialog", { name: "Create scene" })).toBeInTheDocument();
    expect(onCreateScene).toHaveBeenCalledWith("Camera notes");
  });

  it("submits a jump target from a visible address field", () => {
    const onJump = vi.fn();

    render(
      <SummonSurface
        summon="jump"
        onCreateScene={() => {}}
        onJump={onJump}
        onDismiss={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("Canvas address or scene"), {
      target: { value: "?scene=origin&scale=0.9" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Jump" }));

    expect(screen.getByRole("dialog", { name: "Jump" })).toBeInTheDocument();
    expect(onJump).toHaveBeenCalledWith("?scene=origin&scale=0.9");
  });

  it("dismisses from the close button", () => {
    const onDismiss = vi.fn();

    render(
      <SummonSurface
        summon="jump"
        onCreateScene={() => {}}
        onJump={() => {}}
        onDismiss={onDismiss}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Dismiss summon" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
