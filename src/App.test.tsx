import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App canvas-native controls", () => {
  it("opens the command index from the chrome control and C hotkey", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Commands C" }));
    expect(screen.getByRole("dialog", { name: "Command palette" })).toHaveTextContent(
      "Create scene",
    );

    fireEvent.keyDown(window, { key: "c" });
    expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "C" });
    expect(screen.getByRole("dialog", { name: "Command palette" })).toHaveTextContent(
      "Toggle presentation stage",
    );
    expect(screen.getByRole("dialog", { name: "Command palette" })).not.toHaveTextContent(
      "Set motion",
    );
  });

  it("creates, stages, restores, and jumps through visible controls", () => {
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
    const stage = screen.getByTestId("presentation-stage");
    expect(stage).toHaveAttribute("data-scene-id", "scene-006");
    expect(within(stage).getByRole("region", { name: "Camera notes" })).toBeInTheDocument();
    expect(readout).toHaveTextContent("scene-006");
    expect(readout).toHaveTextContent("unframed");
    expect(readout).toHaveTextContent("0.9");

    fireEvent.keyDown(window, { key: "f" });
    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
    expect(readout).toHaveTextContent("0.9");

    fireEvent.keyDown(window, { key: "j" });
    fireEvent.change(screen.getByLabelText("Canvas address or scene"), {
      target: { value: "origin" },
    });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Jump" })).getByRole("button", { name: "Jump" }));

    expect(readout).toHaveTextContent("origin");
  });

  it("advances routes inside the fullscreen stage while preserving the map view", () => {
    render(<App />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.keyDown(window, { key: "f" });

    const originStage = screen.getByTestId("presentation-stage");
    expect(originStage).toHaveAttribute("data-scene-id", "origin");
    expect(
      within(originStage).getByRole("region", { name: "Infinite canvas workbench" }),
    ).toBeInTheDocument();
    expect(readout).toHaveTextContent("origin");
    expect(readout).toHaveTextContent("origin-frame-001");
    expect(readout).toHaveTextContent("Scale1");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    const annotationStage = screen.getByTestId("presentation-stage");
    expect(annotationStage).toHaveAttribute("data-scene-id", "annotation");
    expect(
      within(annotationStage).getByRole("region", { name: "Annotation callouts" }),
    ).toBeInTheDocument();
    expect(readout).toHaveTextContent("annotation");
    expect(readout).toHaveTextContent("annotation-frame-001");
    expect(readout).toHaveTextContent("Scale1");

    fireEvent.keyDown(window, { key: "f" });

    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
    expect(readout).toHaveTextContent("Scale1");
  });
});
