import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { filterGlobalSlides, SearchPalette, type SearchItem } from "./SearchPalette";

const slides: SearchItem[] = [
  {
    slideId: "demo-thesis",
    title: "The slide is a program",
    deckId: "demo",
    deckTitle: "Demo deck",
    slideIndex: 0,
    slideTotal: 2,
    searchableText: "browser native",
  },
  {
    slideId: "studio-tap",
    title: "Tap the room",
    deckId: "studio",
    deckTitle: "Studio No. 1",
    slideIndex: 0,
    slideTotal: 2,
    searchableText: "studio 01 time",
  },
  {
    slideId: "studio-voice",
    title: "Give it a voice",
    deckId: "studio",
    deckTitle: "Studio No. 1",
    slideIndex: 1,
    slideTotal: 2,
    searchableText: "studio 02 language",
  },
];

describe("SearchPalette", () => {
  it("searches only slide-visible title and authored text", () => {
    expect(filterGlobalSlides(slides, "voice").map((slide) => slide.slideId)).toEqual([
      "studio-voice",
    ]);
    expect(filterGlobalSlides(slides, "browser native").map((slide) => slide.slideId)).toEqual([
      "demo-thesis",
    ]);
    expect(filterGlobalSlides(slides, "Studio No. 1")).toEqual([]);
    expect(filterGlobalSlides(slides, "studio-voice")).toEqual([]);
  });

  it("live-previews the first match and iterates previews with arrows and Enter", () => {
    const onPreview = vi.fn();
    const onAccept = vi.fn();

    render(
      <SearchPalette
        isOpen
        slides={slides}
        activeSlideId="demo-thesis"
        onPreview={onPreview}
        onAccept={onAccept}
      />,
    );

    const input = screen.getByLabelText("Search global slides");

    fireEvent.change(input, { target: { value: "studio" } });
    expect(onPreview).toHaveBeenLastCalledWith("studio-tap");
    expect(screen.getByRole("option", { name: /Tap the room/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(onPreview).toHaveBeenLastCalledWith("studio-voice");
    expect(screen.getByRole("option", { name: /Give it a voice/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onPreview).toHaveBeenLastCalledWith("studio-tap");
    expect(onAccept).not.toHaveBeenCalled();
    expect(screen.getByRole("option", { name: /Tap the room/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("shows an empty state and renders nothing when closed", () => {
    const { rerender } = render(
      <SearchPalette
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
    fireEvent.keyDown(screen.getByLabelText("Search global slides"), { key: "Enter" });
    expect(screen.getByText("No matching slides")).toBeInTheDocument();

    rerender(
      <SearchPalette
        isOpen={false}
        slides={slides}
        onPreview={() => {}}
        onAccept={() => {}}
      />,
    );
    expect(screen.queryByRole("dialog", { name: "Global slide search" })).not.toBeInTheDocument();
  });
});
