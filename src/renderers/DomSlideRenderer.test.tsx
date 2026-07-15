import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomSlideRenderer } from "./DomSlideRenderer";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";

describe("DomSlideRenderer", () => {
  it("renders a slide as a named region with the plain slide shell", () => {
    render(<DomSlideRenderer slides={[workbenchDeck.slides[0]]} />);

    const region = screen.getByRole("region", { name: workbenchDeck.slides[0].id });

    expect(region).toBeInTheDocument();
    expect(region.className).toBe("slide");
  });

  it("marks the active slide and framed slides without rendering transient frame chrome", () => {
    render(
      <DomSlideRenderer
        slides={[workbenchDeck.slides[0]]}
        activeSlideId="origin"
        framedSlideIds={["origin"]}
      />,
    );

    const node = screen.getByTestId("slide-node-origin");

    expect(node).toHaveAttribute("data-active", "true");
    expect(node).toHaveAttribute("data-framed", "true");
    expect(screen.queryByText("Frame saved")).not.toBeInTheDocument();
  });

  it("keeps author-supplied interactive content live on the canvas", () => {
    render(<DomSlideRenderer slides={[workbenchDeck.slides[2]]} />);

    const slide = screen.getByRole("region", { name: "data" });
    const swap = within(slide).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });

  it("mounts only the front slide from each collapsed source deck", () => {
    const slides = [
      { ...workbenchDeck.slides[0], id: "a-back", deckId: "a", x: 28, y: 22 },
      { ...workbenchDeck.slides[0], id: "a-front", deckId: "a", x: 0, y: 0 },
      { ...workbenchDeck.slides[0], id: "b-front", deckId: "b", x: 1280, y: 0 },
      { ...workbenchDeck.slides[0], id: "b-back", deckId: "b", x: 1308, y: 22 },
    ];

    render(<DomSlideRenderer slides={slides} deckLayoutMode="stack" />);

    expect(screen.getByRole("region", { name: "a-front" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "b-front" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "a-back" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "b-back" })).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-node-a-back")).toHaveAttribute("data-stack-lead", "false");
  });

  it("keeps the grabbed slide as the collapsed stack lead during an incoherent preview", () => {
    const slides = [
      { ...workbenchDeck.slides[0], id: "a-back", deckId: "a", x: 28, y: 22 },
      { ...workbenchDeck.slides[0], id: "a-front", deckId: "a", x: 120, y: 120 },
    ];

    render(
      <DomSlideRenderer
        slides={slides}
        deckLayoutMode="stack"
        draggingSlideId="a-front"
      />,
    );

    expect(screen.getByTestId("slide-node-a-front")).toHaveAttribute("data-stack-lead", "true");
    expect(screen.getByTestId("slide-node-a-back")).toHaveAttribute("data-stack-lead", "false");
    expect(screen.getByRole("region", { name: "a-front" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "a-back" })).not.toBeInTheDocument();
  });
});
