import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PresentationScene } from "./PresentationScene";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";

describe("PresentationScene", () => {
  it("renders nothing without a selected slide", () => {
    const { container } = render(<PresentationScene slide={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders only the author-supplied content, never workbench metadata", () => {
    const slide = workbenchDeck.slides[1];

    render(<PresentationScene slide={slide} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-testid", "presentation-scene");
    expect(scene).toHaveAttribute("data-slide-id", slide.id);
    expect(within(scene).getByText(slide.content as string)).toBeInTheDocument();

    // The shipped page carries no canvas-card shell around the content.
    expect(scene.querySelector(".slide")).toBeNull();
  });

  it("keeps author-supplied interactive content live in the presentation scene", () => {
    const slide = workbenchDeck.slides.find((candidate) => candidate.id === "data");

    render(<PresentationScene slide={slide} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });
    const swap = within(scene).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });
});
