import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { filterGlobalSlides, GlobalSlideSearch, type GlobalSlideSearchItem } from "./GlobalSlideSearch";

const slides: GlobalSlideSearchItem[] = [
  {
    sceneId: "demo-thesis",
    title: "The slide is a program",
    deckId: "demo",
    deckTitle: "Demo deck",
    slideIndex: 0,
    slideTotal: 2,
    searchableText: "browser native",
  },
  {
    sceneId: "instrument-tempo",
    title: "Tap the room",
    deckId: "instrument",
    deckTitle: "Instrument No. 1",
    slideIndex: 0,
    slideTotal: 2,
  },
  {
    sceneId: "instrument-voice",
    title: "Give it a voice",
    deckId: "instrument",
    deckTitle: "Instrument No. 1",
    slideIndex: 1,
    slideTotal: 2,
  },
];

describe("GlobalSlideSearch", () => {
  it("searches across title, deck metadata, id, and authored text", () => {
    expect(filterGlobalSlides(slides, "instrument voice").map((slide) => slide.sceneId)).toEqual([
      "instrument-voice",
    ]);
    expect(filterGlobalSlides(slides, "browser native").map((slide) => slide.sceneId)).toEqual([
      "demo-thesis",
    ]);
  });

  it("live-previews the first match and iterates previews with arrow keys", () => {
    const onPreview = vi.fn();
    const onAccept = vi.fn();

    render(
      <GlobalSlideSearch
        isOpen
        slides={slides}
        activeSceneId="demo-thesis"
        onPreview={onPreview}
        onAccept={onAccept}
      />,
    );

    const input = screen.getByLabelText("Search global slides");

    fireEvent.change(input, { target: { value: "instrument" } });
    expect(onPreview).toHaveBeenLastCalledWith("instrument-tempo");
    expect(screen.getByRole("option", { name: /Tap the room/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(onPreview).toHaveBeenLastCalledWith("instrument-voice");
    expect(screen.getByRole("option", { name: /Give it a voice/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onAccept).toHaveBeenCalledWith("instrument-voice");
  });

  it("shows an empty state and renders nothing when closed", () => {
    const { rerender } = render(
      <GlobalSlideSearch
        isOpen
        slides={slides}
        onPreview={() => {}}
        onAccept={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("Search global slides"), {
      target: { value: "missing" },
    });
    expect(screen.getByText("No matching slides")).toBeInTheDocument();

    rerender(
      <GlobalSlideSearch
        isOpen={false}
        slides={slides}
        onPreview={() => {}}
        onAccept={() => {}}
      />,
    );
    expect(screen.queryByRole("dialog", { name: "Global slide search" })).not.toBeInTheDocument();
  });
});
