import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JumpPalette } from "./JumpPalette";

describe("JumpPalette", () => {
  it("renders nothing while closed", () => {
    const { container } = render(
      <JumpPalette isOpen={false} onJump={() => {}} onDismiss={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("submits a jump target from a visible address field", () => {
    const onJump = vi.fn();

    render(<JumpPalette isOpen onJump={onJump} onDismiss={() => {}} />);

    fireEvent.change(screen.getByLabelText("Canvas address or slide"), {
      target: { value: "?slide=origin&scale=0.9" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Jump" }));

    expect(screen.getByRole("dialog", { name: "Jump" })).toBeInTheDocument();
    expect(onJump).toHaveBeenCalledWith("?slide=origin&scale=0.9");
  });

  it("dismisses from the close button", () => {
    const onDismiss = vi.fn();

    render(<JumpPalette isOpen onJump={() => {}} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss palette" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
