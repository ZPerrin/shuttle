import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { vi } from "vitest";
import { WorkbenchChrome } from "./WorkbenchChrome";

describe("WorkbenchChrome", () => {
  it("renders the compact canvas evidence readout", () => {
    const onCommandIndexToggle = vi.fn();

    render(
      <WorkbenchChrome
        isVisible
        isCommandIndexOpen
        onCommandIndexToggle={onCommandIndexToggle}
        presentationId="self-demo"
        activeDeckId="demo"
        activeDeckTitle="The slide is a program"
        activeDeckSceneIndex={1}
        activeDeckSceneTotal={5}
        isDeckHoverContext
        activeSceneId="origin"
        activeFrameId="origin-frame-001"
        routeIndex={0}
        routeTotal={3}
        scaleBand="focus"
        viewport={{ x: -120.4, y: 45.6, scale: 0.85 }}
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("self-demo");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent(
      "Deck under pointerThe slide is a programdemo",
    );
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Slides2/5");
    expect(screen.getByRole("button", { name: "Commands C" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("origin");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("origin-frame-001");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("1/3");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("focus");
    expect(screen.getByTestId("canvas-state-readout")).not.toHaveTextContent("Motion");
    expect(screen.getByText("-120")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("0.85")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Commands C" }));
    expect(onCommandIndexToggle).toHaveBeenCalledOnce();
  });

  it("renders nothing when hidden", () => {
    const { container } = render(
      <WorkbenchChrome
        isVisible={false}
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows write-back state in the persist chip", () => {
    render(
      <WorkbenchChrome
        isVisible
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
        persistStatus="error"
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persisterror");
  });

  it("defaults the persist chip to off", () => {
    render(
      <WorkbenchChrome
        isVisible
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persistoff");
  });
});
