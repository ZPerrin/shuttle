import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";
import { PresentationApp } from "./PresentationApp";

function presentSlideId(): string | null {
  return screen
    .getByRole("region", { name: "Presentation scene" })
    .getAttribute("data-slide-id");
}

// The hash-resume sync effect writes "#stop-..." on every render, so any
// hash set by one test would otherwise leak into the next test's initial
// state. Reset it after every test, file-wide.
afterEach(() => {
  window.history.replaceState(null, "", window.location.pathname);
});

describe("PresentationApp", () => {
  it("boots into the presentation scene at the first route stop", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "origin");
  });

  it("renders no workbench surfaces", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.querySelector(".app-shell")).toBeNull();
    expect(document.querySelector(".canvas-plane")).toBeNull();
    expect(document.querySelector(".workbench-chrome")).toBeNull();
  });

  it("keeps author-supplied interactive content live", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["data"] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });
    const swap = within(scene).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const before = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(before);
  });

  it("filters route stops to slides that exist", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["ghost", "media"] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "media");
  });

  it("falls back to authored slide order when the route is empty", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: [] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "origin");
  });

  it("titles the document after the deck", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.title).toBe("Workbench");
  });
});

describe("PresentationApp keyboard navigation", () => {
  it("advances with ArrowRight, Space, and PageDown", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("annotation");

    fireEvent.keyDown(window, { key: " " });
    expect(presentSlideId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageDown" });
    expect(presentSlideId()).toBe("media");
  });

  it("rewinds with ArrowLeft, Shift+Space, and PageUp", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "End" });
    expect(presentSlideId()).toBe("custom");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(presentSlideId()).toBe("media");

    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    expect(presentSlideId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageUp" });
    expect(presentSlideId()).toBe("annotation");

    fireEvent.keyDown(window, { key: "Home" });
    expect(presentSlideId()).toBe("origin");
  });

  it("clamps at both ends instead of wrapping", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(presentSlideId()).toBe("origin");

    fireEvent.keyDown(window, { key: "End" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("custom");
  });

  it("ignores keys originating in editable elements", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });
    const input = document.createElement("input");
    scene.appendChild(input);
    fireEvent.keyDown(input, { key: "ArrowRight" });

    expect(presentSlideId()).toBe("origin");
    input.remove();
  });

  it("yields to focused in-slide interactive controls", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["data", "media"] }} />);

    const button = screen.getByRole("button", { name: "Swap data" });
    fireEvent.keyDown(button, { key: " " });

    expect(presentSlideId()).toBe("data");
  });

  it("keeps keyboard navigation live after using the on-screen controls", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const next = screen.getByRole("button", { name: "Next stop" });
    fireEvent.click(next);
    next.focus();
    fireEvent.keyDown(next, { key: "ArrowRight" });

    expect(presentSlideId()).toBe("data");
  });
});

describe("PresentationApp controls", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("pages with the controls and reports progress", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(screen.getByText("1 / 5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next stop" }));
    expect(presentSlideId()).toBe("annotation");
    expect(screen.getByText("2 / 5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous stop" }));
    expect(presentSlideId()).toBe("origin");
  });

  it("disables the controls at their ends", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(screen.getByRole("button", { name: "Previous stop" })).toBeDisabled();

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByRole("button", { name: "Next stop" })).toBeDisabled();
  });

  it("fades the controls after idle and wakes them on pointer movement", () => {
    vi.useFakeTimers();
    render(<PresentationApp deck={workbenchDeck} />);
    const shell = screen.getByRole("main");

    expect(shell).toHaveAttribute("data-idle", "false");

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(shell).toHaveAttribute("data-idle", "true");

    fireEvent.pointerMove(window);
    expect(shell).toHaveAttribute("data-idle", "false");
  });

  it("wakes the controls on key navigation", () => {
    vi.useFakeTimers();
    render(<PresentationApp deck={workbenchDeck} />);
    const shell = screen.getByRole("main");

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(shell).toHaveAttribute("data-idle", "true");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(shell).toHaveAttribute("data-idle", "false");
  });
});

describe("PresentationApp hash resume", () => {
  it("restores the stop named by the location hash", () => {
    window.location.hash = "#stop-data";

    render(<PresentationApp deck={workbenchDeck} />);

    expect(presentSlideId()).toBe("data");
    expect(screen.getByText("3 / 5")).toBeInTheDocument();
  });

  it("boots at the first stop for an unrecognized hash", () => {
    window.location.hash = "#stop-ghost";

    render(<PresentationApp deck={workbenchDeck} />);

    expect(presentSlideId()).toBe("origin");
  });

  it("writes the current stop into the hash as navigation happens", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(window.location.hash).toBe("#stop-annotation");
  });
});
