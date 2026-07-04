import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("renders the command dialog and reset canvas action when open", () => {
    render(<CommandPalette open onCommand={() => {}} />);

    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset canvas/i })).toBeInTheDocument();
  });

  it("renders nothing when closed", () => {
    const { container } = render(<CommandPalette open={false} onCommand={() => {}} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("dispatches command ids when a command is clicked", () => {
    const onCommand = vi.fn();

    render(<CommandPalette open onCommand={onCommand} />);
    fireEvent.click(screen.getByRole("button", { name: /Reset canvas/i }));

    expect(onCommand).toHaveBeenCalledWith("canvas.reset");
  });
});
