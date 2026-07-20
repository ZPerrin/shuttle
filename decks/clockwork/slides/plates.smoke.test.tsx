import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EpicyclesPlate } from "./EpicyclesPlate";
import { EscapementPlate } from "./EscapementPlate";
import { LinkagePlate } from "./LinkagePlate";
import { TitlePlate } from "./TitlePlate";
import { TrainPlate } from "./TrainPlate";

afterEach(cleanup);

describe("clockwork plates render under jsdom", () => {
  it("mounts the title plate posed mid-mesh", () => {
    const { container, unmount } = render(<TitlePlate />);
    expect(container.querySelector(".clockwork-plate")).toBeTruthy();
    expect(screen.getByText(/machines built from math/i)).toBeTruthy();
    unmount();
  });

  it("mounts the train plate and re-derives the ratio when teeth step", () => {
    const { unmount } = render(<TrainPlate />);
    expect(screen.getByText(/\+12\/20/)).toBeTruthy();
    // Two clicks of +2 on wheel three: 20 → 24.
    const more = screen.getByLabelText("More teeth on wheel 3");
    fireEvent.click(more);
    fireEvent.click(more);
    expect(screen.getByText(/\+12\/24/)).toBeTruthy();
    expect(screen.getByText(/5\.0 rpm out/i)).toBeTruthy();
    unmount();
  });

  it("mounts the linkage plate with a Grashof crank-rocker default", () => {
    const { unmount } = render(<LinkagePlate />);
    expect(screen.getByText(/crank-rocker/i)).toBeTruthy();
    expect(screen.getByText(/full circle/i)).toBeTruthy();
    unmount();
  });

  it("mounts the escapement plate with the seconds-pendulum readout", () => {
    const { unmount } = render(<EscapementPlate />);
    // L = 0.99 m → T ≈ 2.00 s → ≈ 60 beats/min.
    expect(screen.getByText(/T = 2π·√\(L\/g\) = 2\.00 s/)).toBeTruthy();
    expect(screen.getByText(/60\.\d beats\/min/)).toBeTruthy();
    unmount();
  });

  it("mounts the epicycles plate and reports the partial-sum error", () => {
    const { unmount } = render(<EpicyclesPlate />);
    expect(screen.getByText(/8 \/ 30 circles/)).toBeTruthy();
    expect(screen.getByText(/rms error/i)).toBeTruthy();
    unmount();
  });
});
