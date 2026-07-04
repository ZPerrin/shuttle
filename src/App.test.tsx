import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App canvas-native controls", () => {
  it("creates, frames, routes, sets motion, and jumps through visible controls", () => {
    render(<App />);

    const readout = screen.getByTestId("canvas-state-readout");
    expect(readout).toHaveTextContent("self-demo");
    expect(readout).toHaveTextContent("origin");

    fireEvent.keyDown(window, { key: "n" });
    fireEvent.change(screen.getByLabelText("Scene title"), {
      target: { value: "Camera notes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create scene" }));

    expect(screen.getByText("Camera notes")).toBeInTheDocument();
    expect(readout).toHaveTextContent("scene-006");
    expect(readout).toHaveTextContent("unframed");

    fireEvent.keyDown(window, { key: "f" });
    expect(readout).toHaveTextContent("scene-006-frame-001");

    fireEvent.keyDown(window, { key: "r" });
    expect(readout).toHaveTextContent("6/6");

    fireEvent.keyDown(window, { key: "m" });
    fireEvent.click(screen.getByLabelText("Drift"));
    fireEvent.click(screen.getByRole("button", { name: "Set motion" }));
    expect(readout).toHaveTextContent("drift");

    fireEvent.keyDown(window, { key: "j" });
    fireEvent.change(screen.getByLabelText("Canvas address or scene"), {
      target: { value: "origin" },
    });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Jump" })).getByRole("button", { name: "Jump" }));

    expect(readout).toHaveTextContent("origin");
  });
});
