import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("renders the command dialog and reset canvas action when open", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Reset canvas/i })).toBeInTheDocument();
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
    expect(index).toHaveTextContent("Add frame to route");
    expect(index).toHaveTextContent("R");
    expect(index).toHaveTextContent("Stack/unstack deck");
    expect(index).toHaveTextContent("S");
    expect(index).toHaveTextContent("Fit global stage");
    expect(index).toHaveTextContent("Search global slides");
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
    fireEvent.click(screen.getByRole("option", { name: /Reset canvas/i }));

    expect(onCommand).toHaveBeenCalledWith("canvas.reset");
  });

  it("focuses the filter input when opened", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(screen.getByLabelText("Filter commands")).toHaveFocus();
  });

  it("filters commands as you type", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    fireEvent.change(screen.getByLabelText("Filter commands"), {
      target: { value: "zoom" },
    });

    expect(screen.getByRole("option", { name: /Zoom in/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Zoom out/i })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Create scene/i })).not.toBeInTheDocument();
  });

  it("runs the highlighted command on Enter", () => {
    const onCommand = vi.fn();

    render(<CommandPalette isOpen onCommand={onCommand} />);
    const filter = screen.getByLabelText("Filter commands");

    fireEvent.change(filter, { target: { value: "fit global" } });
    fireEvent.keyDown(filter, { key: "Enter" });

    expect(onCommand).toHaveBeenCalledWith("canvas.overview");
  });

  it("moves the highlight with arrow keys before running", () => {
    const onCommand = vi.fn();

    render(<CommandPalette isOpen onCommand={onCommand} />);
    const filter = screen.getByLabelText("Filter commands");

    expect(screen.getByRole("option", { name: /Zoom in/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(filter, { key: "ArrowDown" });

    expect(screen.getByRole("option", { name: /Zoom out/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(filter, { key: "Enter" });

    expect(onCommand).toHaveBeenCalledWith("zoom.out");
  });

  it("resets the highlight when the filter changes", () => {
    const onCommand = vi.fn();

    render(<CommandPalette isOpen onCommand={onCommand} />);
    const filter = screen.getByLabelText("Filter commands");

    fireEvent.keyDown(filter, { key: "ArrowDown" });
    fireEvent.change(filter, { target: { value: "reset" } });
    fireEvent.keyDown(filter, { key: "Enter" });

    expect(onCommand).toHaveBeenCalledWith("canvas.reset");
  });

  it("hides folder connection where the File System Access API is missing", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(
      screen.queryByRole("option", { name: /Connect decks folder/i }),
    ).not.toBeInTheDocument();
  });

  it("lists folder connection when the File System Access API exists", () => {
    window.showDirectoryPicker = vi.fn();

    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(screen.getByRole("option", { name: /Connect decks folder/i })).toBeInTheDocument();

    delete window.showDirectoryPicker;
  });
});
