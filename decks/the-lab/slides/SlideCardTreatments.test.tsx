import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SlideCardTreatmentsSlide } from "./SlideCardTreatments";

const css = readFileSync(path.join(__dirname, "SlideCardTreatments.css"), "utf8");

function blockFor(selector: string): string {
  const start = css.indexOf(selector);
  const end = css.indexOf("}", start);

  return css.slice(start, end);
}

describe("SlideCardTreatmentsSlide", () => {
  it("keeps the shipped bezel reference tunable while pane B starts as the alternate treatment", () => {
    const { container } = render(<SlideCardTreatmentsSlide />);

    const boards = container.querySelectorAll<HTMLElement>(".sct-board");
    expect(boards).toHaveLength(2);
    expect(boards[0]).toHaveAttribute("data-face", "bezel");
    expect(boards[1]).toHaveAttribute("data-face", "playing");
    expect(boards[1].querySelector(".sct-specimen-stage")).not.toBeNull();
    expect(boards[0].querySelector(".sct-card-handle")).toBeNull();
    expect(boards[1].querySelector(".sct-card-handle")).not.toBeNull();
    expect(boards[1].querySelector(".sct-card-dynamics")).not.toBeNull();
    expect(boards[0].querySelectorAll(".sct-stack-layer")).toHaveLength(2);
    expect(boards[1].querySelectorAll(".sct-stack-layer")).toHaveLength(4);
    expect(boards[0].querySelector(".sct-live-card")).toHaveAttribute("data-face", "bezel");
    expect(boards[1].querySelector(".sct-live-card")).toHaveAttribute("data-face", "playing");
    expect(boards[0].querySelector(".sct-stack")).toHaveAttribute("data-face", "bezel");
    expect(boards[1].querySelector(".sct-stack")).toHaveAttribute("data-face", "playing");
    expect(boards[0].querySelector(".sct-stack-key strong")?.textContent).toBe("3");
    expect(boards[1].querySelector(".sct-stack-key strong")?.textContent).toBe("5");

    const settingsButton = screen.getByRole("button", { name: /Settings.*pane A/ });
    fireEvent.click(settingsButton);
    expect(settingsButton).toHaveAttribute("aria-expanded", "true");

    expect(screen.queryByText("Border weight")).toBeNull();
    expect(screen.queryByText("Hover cue")).toBeNull();
    expect(screen.queryByText("Deck stack depth")).toBeNull();
    expect(screen.queryByText("Active treatment")).toBeNull();

    const sliders = container.querySelectorAll<HTMLInputElement>(".tb-drawer input[type=range]");
    expect(sliders).toHaveLength(2);
    expect(sliders[0]).toHaveValue("7");
    expect(sliders[1]).toHaveValue("7");

    fireEvent.change(sliders[0], { target: { value: "20" } });
    fireEvent.change(sliders[1], { target: { value: "14" } });

    const paneA = container.querySelectorAll<HTMLElement>(".sct-board")[0];
    const liveCard = paneA.querySelector<HTMLElement>(".sct-live-card .sct-card");
    expect(liveCard?.style.getPropertyValue("--sct-bezel-thickness")).toBe("20px");
    expect(liveCard?.style.getPropertyValue("--sct-bezel-radius")).toBe("14px");

    expect(paneA.querySelectorAll(".sct-stack-layer")).toHaveLength(2);
    const activeCards = paneA.querySelectorAll<HTMLElement>('.sct-card[data-state="active"]');
    expect(activeCards).toHaveLength(2);
    for (const card of activeCards) {
      expect(card.querySelectorAll(".sct-card-corner")).toHaveLength(2);
      expect(card.hasAttribute("data-active-treatment")).toBe(false);
    }

    const hoverCard = paneA.querySelector<HTMLElement>('.sct-card[data-state="hover"]');
    expect(hoverCard?.hasAttribute("data-hover-cue")).toBe(false);
  });

  it("lets the live specimen drag to the available stage bounds", () => {
    const { container } = render(<SlideCardTreatmentsSlide />);

    const paneB = container.querySelectorAll<HTMLElement>(".sct-board")[1];
    const stage = paneB.querySelector<HTMLElement>(".sct-specimen-stage");
    const liveCard = paneB.querySelector<HTMLElement>(".sct-live-card");
    expect(stage).not.toBeNull();
    expect(liveCard).not.toBeNull();
    if (!stage || !liveCard) return;

    Object.defineProperty(liveCard, "clientWidth", { value: 200, configurable: true });
    liveCard.getBoundingClientRect = vi.fn(() => ({
      x: 100,
      y: 100,
      left: 100,
      top: 100,
      right: 300,
      bottom: 212,
      width: 200,
      height: 112,
      toJSON: () => ({}),
    }));
    stage.getBoundingClientRect = vi.fn(() => ({
      x: 20,
      y: 40,
      left: 20,
      top: 40,
      right: 440,
      bottom: 300,
      width: 420,
      height: 260,
      toJSON: () => ({}),
    }));
    liveCard.setPointerCapture = vi.fn();

    fireEvent.pointerDown(liveCard, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(liveCard, { pointerId: 1, clientX: 300, clientY: 300 });

    expect(liveCard.style.getPropertyValue("--sct-drag-x")).toBe("132px");
    expect(liveCard.style.getPropertyValue("--sct-drag-y")).toBe("80px");
  });

  it("keeps the playing alternate off board-level backgrounds and centers the lower comparison", () => {
    const playingBoardBlock = blockFor('.sct-board[data-face="playing"] {');
    expect(playingBoardBlock).toContain("--sct-playing-cyan");
    expect(playingBoardBlock).not.toContain("background:");
    expect(css).not.toContain('.sct-board[data-face="playing"] .sct-header');
    expect(css).not.toContain('.sct-board[data-face="playing"] .sct-live-section');

    expect(blockFor(".sct-comparison-section {")).toContain(
      "grid-template-columns: repeat(2, minmax(0, 1fr));",
    );
    expect(blockFor(".sct-state-section {")).toContain("justify-items: center;");
    expect(blockFor(".sct-deck-section {")).toContain("justify-items: center;");
    expect(blockFor(".sct-stack-wrap {")).toContain("width: clamp(158px, 31cqw, 212px);");
    expect(blockFor(".sct-stack-wrap {")).toContain("grid-template-rows: auto auto;");
    expect(blockFor(".sct-stack-key {")).toContain("margin-top: 5px;");
    expect(css).toContain(".sct-card-handle");
    expect(blockFor('.sct-live-card[data-face="playing"] {')).toContain("aspect-ratio: 3 / 2;");
    expect(blockFor('.sct-stack[data-face="playing"] {')).toContain("aspect-ratio: 3 / 2;");
    expect(css).toContain("@keyframes sct-card-signal");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
