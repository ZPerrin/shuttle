import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkbenchChrome } from "./WorkbenchChrome";

describe("WorkbenchChrome", () => {
  it("renders the compact canvas evidence readout", () => {
    render(
      <WorkbenchChrome
        isVisible
        presentationId="self-demo"
        activeSceneId="origin"
        activeFrameId="origin-frame-001"
        routeIndex={0}
        routeTotal={3}
        motion="glide"
        scaleBand="focus"
        viewport={{ x: -120.4, y: 45.6, scale: 0.85 }}
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("self-demo");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("origin");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("origin-frame-001");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("1/3");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("glide");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("focus");
    expect(screen.getByText("-120")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("0.85")).toBeInTheDocument();
  });

  it("renders nothing when hidden", () => {
    const { container } = render(
      <WorkbenchChrome
        isVisible={false}
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        motion="snap"
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
