import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("renders the command dialog and reset canvas action when open", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset canvas/i })).toBeInTheDocument();
  });

  it("renders the implemented controls as a shortcut index", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    const index = screen.getByRole("dialog", { name: "Command palette" });

    expect(index).toHaveTextContent("Command palette");
    expect(index).toHaveTextContent("C");
    expect(index).toHaveTextContent("Create scene");
    expect(index).toHaveTextContent("N");
    expect(index).toHaveTextContent("Toggle presentation stage");
    expect(index).toHaveTextContent("F");
    expect(index).toHaveTextContent("Route next");
    expect(index).toHaveTextContent("R");
    expect(index).toHaveTextContent("Stack/unstack deck");
    expect(index).toHaveTextContent("S");
    expect(index).not.toHaveTextContent("Expand deck");
    expect(index).not.toHaveTextContent("Set motion");
  });

  it("renders nothing when closed", () => {
    const { container } = render(<CommandPalette isOpen={false} onCommand={() => {}} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("dispatches command ids when a command is clicked", () => {
    const onCommand = vi.fn();

    render(<CommandPalette isOpen onCommand={onCommand} />);
    fireEvent.click(screen.getByRole("button", { name: /Reset canvas/i }));

    expect(onCommand).toHaveBeenCalledWith("canvas.reset");
  });
});
