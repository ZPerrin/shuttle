// src/drawing/BindingsSidebar.test.tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { BindingsSidebar } from "./BindingsSidebar";
import type { Deck } from "../decks/types";

// The sidebar's own save/bindings logic is the point of this suite, not
// Excalidraw's real Sidebar chrome — stand in with a passthrough so the
// component tree renders without pulling in canvas/DOM machinery.
vi.mock("@excalidraw/excalidraw", () => {
  const Sidebar = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  Sidebar.Header = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  return { Sidebar };
});

function fixtureDeck(overrides: Partial<Deck> & Pick<Deck, "id" | "title" | "slides">): Deck {
  return {
    description: undefined,
    tags: undefined,
    slideRoute: overrides.slides.map((slide) => slide.id),
    viewportTargets: [],
    ...overrides,
  };
}

const ownDeck = fixtureDeck({
  id: "drawn-overview",
  title: "Drawn Overview",
  slides: [{ id: "drawn-overview-diagram", x: 0, y: 0, width: 100, height: 100 }],
});

const otherDeck = fixtureDeck({
  id: "the-lab",
  title: "The Lab",
  slides: [
    {
      id: "the-lab-attention",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      searchText: "visual attention prototype",
    },
    { id: "the-lab-chrome", x: 0, y: 0, width: 100, height: 100, searchText: "chrome motion testbed" },
  ],
});

const allDecks = [ownDeck, otherDeck];

function baseProps() {
  return {
    deck: ownDeck,
    deckId: "drawn-overview",
    allDecks,
    bindings: {},
    docked: true,
    onDockChange: vi.fn(),
    onMoveBinding: vi.fn(),
    onRemoveBinding: vi.fn(),
    onAddBinding: vi.fn(),
    onToggleBinding: vi.fn(),
  };
}

describe("BindingsSidebar", () => {
  it("offers slides from decks other than the drawing's own", () => {
    render(<BindingsSidebar {...baseProps()} selectedIds={["el1"]} />);

    expect(screen.getByText("the-lab-attention")).toBeInTheDocument();
    expect(screen.getByText("the-lab-chrome")).toBeInTheDocument();
    // Grouped under its own deck's title, own deck first — "Drawn Overview"
    // appears twice (the header hint plus its own group title).
    expect(screen.getByText("The Lab")).toBeInTheDocument();
    expect(screen.getAllByText("Drawn Overview")).toHaveLength(2);
  });

  it("narrows the picker to matches when filtered by id or hint", () => {
    render(<BindingsSidebar {...baseProps()} selectedIds={["el1"]} />);

    fireEvent.change(screen.getByLabelText("Filter slides"), {
      target: { value: "chrome" },
    });

    expect(screen.getByText("the-lab-chrome")).toBeInTheDocument();
    expect(screen.queryByText("the-lab-attention")).not.toBeInTheDocument();
  });

  it("adds a foreign slide to the single element's run", () => {
    const onAddBinding = vi.fn();
    render(
      <BindingsSidebar {...baseProps()} selectedIds={["el1"]} onAddBinding={onAddBinding} />,
    );

    fireEvent.click(screen.getByLabelText("Add the-lab-attention"));

    expect(onAddBinding).toHaveBeenCalledWith("el1", "the-lab-attention");
  });

  it("orders an added foreign slide into the visible run", () => {
    const bindings = { el1: { slideIds: ["drawn-overview-diagram"] } };
    render(<BindingsSidebar {...baseProps()} bindings={bindings} selectedIds={["el1"]} />);

    // Already-bound slides drop out of the add list...
    expect(screen.queryByLabelText("Add drawn-overview-diagram")).not.toBeInTheDocument();
    // ...and the run shows the bound slide at its position.
    const run = screen.getByText("drawn-overview-diagram").closest("li");
    expect(run?.textContent).toContain("1");
  });

  it("extends the multi-select quick-toggle list across decks too", () => {
    const onToggleBinding = vi.fn();
    render(
      <BindingsSidebar
        {...baseProps()}
        selectedIds={["el1", "el2"]}
        onToggleBinding={onToggleBinding}
      />,
    );

    const checkbox = screen.getByText("the-lab-chrome").closest("label")?.querySelector("input");
    expect(checkbox).toBeTruthy();
    fireEvent.click(checkbox as HTMLInputElement);

    expect(onToggleBinding).toHaveBeenCalledWith("the-lab-chrome");
  });
});
