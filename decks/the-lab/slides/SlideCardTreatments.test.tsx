import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlideCardTreatmentsSlide } from "./SlideCardTreatments";

describe("SlideCardTreatmentsSlide", () => {
  it("keeps the chosen interaction rules fixed while tuning bezel geometry live", () => {
    const { container } = render(<SlideCardTreatmentsSlide />);

    const settingsButton = screen.getByRole("button", { name: "Settings — pane B" });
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

    const paneB = container.querySelectorAll<HTMLElement>(".sct-board")[1];
    const liveCard = paneB.querySelector<HTMLElement>(".sct-live-card .sct-card");
    expect(liveCard?.style.getPropertyValue("--sct-bezel-thickness")).toBe("20px");
    expect(liveCard?.style.getPropertyValue("--sct-bezel-radius")).toBe("14px");

    expect(paneB.querySelectorAll(".sct-stack-layer")).toHaveLength(2);
    const activeCards = paneB.querySelectorAll<HTMLElement>('.sct-card[data-state="active"]');
    expect(activeCards).toHaveLength(2);
    for (const card of activeCards) {
      expect(card.querySelectorAll(".sct-card-corner")).toHaveLength(2);
      expect(card.hasAttribute("data-active-treatment")).toBe(false);
    }

    const hoverCard = paneB.querySelector<HTMLElement>('.sct-card[data-state="hover"]');
    expect(hoverCard?.hasAttribute("data-hover-cue")).toBe(false);
  });
});
