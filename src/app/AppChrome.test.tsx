import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { vi } from "vitest";
import { AppChrome } from "./AppChrome";

describe("AppChrome", () => {
  it("renders the compact canvas evidence readout", () => {
    const onCommandPaletteToggle = vi.fn();

    render(
      <AppChrome
        isVisible
        isCommandPaletteOpen
        onCommandPaletteToggle={onCommandPaletteToggle}
        presentationId="self-demo"
        activeDeckId="demo"
        activeDeckTitle="The slide is a program"
        activeDeckSlideIndex={1}
        activeDeckSlideTotal={5}
        isDeckHoverContext
        activeSlideId="origin"
        activeFrameId="origin-frame-001"
        routeIndex={0}
        routeTotal={3}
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
    expect(screen.getByTestId("canvas-state-readout")).not.toHaveTextContent("Motion");
    expect(screen.getByText("-120")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("0.85")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Commands C" }));
    expect(onCommandPaletteToggle).toHaveBeenCalledOnce();
  });

  it("renders nothing when hidden", () => {
    const { container } = render(
      <AppChrome
        isVisible={false}
        presentationId="self-demo"
        activeSlideId="origin"
        routeIndex={0}
        routeTotal={0}
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows write-back state in the persist chip", () => {
    render(
      <AppChrome
        isVisible
        presentationId="self-demo"
        activeSlideId="origin"
        routeIndex={0}
        routeTotal={0}
        viewport={{ x: 0, y: 0, scale: 1 }}
        persistStatus="error"
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persisterror");
  });

  it("defaults the persist chip to off", () => {
    render(
      <AppChrome
        isVisible
        presentationId="self-demo"
        activeSlideId="origin"
        routeIndex={0}
        routeTotal={0}
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persistoff");
  });
});
