import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomSlideRenderer } from "./DomSlideRenderer";
import { fixtureDeck } from "../decks/__fixtures__/fixtureDeck";

describe("DomSlideRenderer", () => {
  it("renders a slide as a named region with the plain slide shell", () => {
    render(<DomSlideRenderer slides={[fixtureDeck.slides[0]]} />);

    const region = screen.getByRole("region", { name: fixtureDeck.slides[0].id });

    expect(region).toBeInTheDocument();
    expect(region.className).toBe("slide");
  });

  it("marks the active slide and framed slides without rendering transient frame chrome", () => {
    render(
      <DomSlideRenderer
        slides={[fixtureDeck.slides[0]]}
        activeSlideId="origin"
        framedSlideIds={["origin"]}
      />,
    );

    const node = screen.getByTestId("slide-node-origin");

    expect(node).toHaveAttribute("data-active", "true");
    expect(node).toHaveAttribute("data-card-active", "true");
    expect(node).toHaveAttribute("data-framed", "true");
    expect(screen.queryByText("Frame saved")).not.toBeInTheDocument();
  });

  it("moves the active-card bracket to the active deck's lead while collapsed", () => {
    const slides = [
      { ...fixtureDeck.slides[0], id: "a-back", deckId: "a", x: 28, y: 22 },
      { ...fixtureDeck.slides[0], id: "a-lead", deckId: "a", x: 0, y: 0 },
      { ...fixtureDeck.slides[0], id: "b-lead", deckId: "b", x: 1280, y: 0 },
    ];

    render(
      <DomSlideRenderer
        slides={slides}
        activeSlideId="a-back"
        activeDeckId="a"
        deckLayoutMode="stack"
      />,
    );

    expect(screen.getByTestId("slide-node-a-back")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("slide-node-a-back")).toHaveAttribute(
      "data-card-active",
      "false",
    );
    expect(screen.getByTestId("slide-node-a-lead")).toHaveAttribute(
      "data-card-active",
      "true",
    );
    expect(screen.getByTestId("slide-node-b-lead")).toHaveAttribute(
      "data-card-active",
      "false",
    );
  });

  it("keeps author-supplied interactive content live on the canvas", () => {
    render(<DomSlideRenderer slides={[fixtureDeck.slides[2]]} />);

    const slide = screen.getByRole("region", { name: "data" });
    const swap = within(slide).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });

  it("mounts only the front slide from each collapsed source deck", () => {
    const slides = [
      { ...fixtureDeck.slides[0], id: "a-back", deckId: "a", x: 28, y: 22 },
      { ...fixtureDeck.slides[0], id: "a-front", deckId: "a", x: 0, y: 0 },
      { ...fixtureDeck.slides[0], id: "b-front", deckId: "b", x: 1280, y: 0 },
      { ...fixtureDeck.slides[0], id: "b-back", deckId: "b", x: 1308, y: 22 },
    ];

    render(<DomSlideRenderer slides={slides} deckLayoutMode="stack" />);

    expect(screen.getByRole("region", { name: "a-front" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "b-front" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "a-back" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "b-back" })).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-node-a-back")).toHaveAttribute("data-stack-lead", "false");
    expect(
      screen.getByTestId("slide-node-a-front").querySelector(".slide-stack-backing"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByTestId("slide-node-a-front").querySelectorAll(".slide-stack-card"),
    ).toHaveLength(2);
    expect(
      screen.getByTestId("slide-node-a-back").querySelector(".slide-stack-backing"),
    ).not.toBeInTheDocument();
  });

  it("keeps the grabbed slide as the collapsed stack lead during an incoherent preview", () => {
    const slides = [
      { ...fixtureDeck.slides[0], id: "a-back", deckId: "a", x: 28, y: 22 },
      { ...fixtureDeck.slides[0], id: "a-front", deckId: "a", x: 120, y: 120 },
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

  it("delivers viewport visibility through lifecycle without changing canvas ownership", () => {
    const slide = fixtureDeck.slides[0];

    render(
      <DomSlideRenderer
        slides={[slide]}
        isSceneActive
        visibilityBySlideId={new Map([[slide.id, false]])}
      />,
    );

    const node = screen.getByTestId(`slide-node-${slide.id}`);

    expect(node).toHaveAttribute("data-slide-id", slide.id);
    // The renderer leaves content mounted; the lifecycle provider is the
    // opt-in pause signal for resource-owning slides.
    expect(screen.getByRole("region", { name: slide.id })).toBeInTheDocument();
  });
});
