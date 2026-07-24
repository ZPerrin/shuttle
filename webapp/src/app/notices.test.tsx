import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoticeLayer, postNotice } from "./notices";

describe("notices", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    // Drain any outstanding notices so module state never leaks between tests.
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    vi.useRealTimers();
  });

  it("posts a notice, renders it, then expires it after the hold", () => {
    render(<NoticeLayer />);

    act(() => {
      postNotice("Exported dist/deck.tar · 120.6 KB");
    });

    expect(screen.getByText("Exported dist/deck.tar · 120.6 KB")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.queryByText("Exported dist/deck.tar · 120.6 KB")).not.toBeInTheDocument();
  });

  it("stacks multiple notices newest-last and posts them politely", () => {
    render(<NoticeLayer />);

    act(() => {
      postNotice("first");
      postNotice("second");
    });

    const cards = screen.getAllByRole("status");
    expect(cards.map((card) => card.textContent)).toEqual(["first", "second"]);
    // The layer announces politely to assistive tech.
    expect(document.querySelector(".notice-layer")).toHaveAttribute("aria-live", "polite");
  });
});
