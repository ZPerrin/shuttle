import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChromeLabSlide } from "./ChromeLabSlide";

type RailSignature = {
  id: string | undefined;
  edge: string | undefined;
  mode: string | undefined;
  items: (string | undefined)[];
};

function railSignatures(pane: HTMLElement): RailSignature[] {
  return Array.from(pane.querySelectorAll<HTMLElement>(".chr-rail")).map((rail) => ({
    id: rail.dataset.railId,
    edge: rail.dataset.edge,
    mode: rail.dataset.mode,
    items: Array.from(rail.querySelectorAll<HTMLElement>("[data-chrome-item]")).map(
      (item) => item.dataset.chromeItem,
    ),
  }));
}

describe("ChromeLabSlide", () => {
  it("starts pane A as shipped Shuttle chrome and pane B as a distinct alternative", () => {
    const { container } = render(<ChromeLabSlide />);

    const panes = container.querySelectorAll<HTMLElement>(".tlc-pane");
    expect(panes).toHaveLength(2);

    expect(railSignatures(panes[0])).toEqual([
      {
        id: "right-strip",
        edge: "right",
        mode: "strip",
        items: ["command", "map", "search"],
      },
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        items: ["settings", "arrange"],
      },
      {
        id: "bottom-strip",
        edge: "bottom",
        mode: "strip",
        items: ["cluster"],
      },
    ]);

    expect(railSignatures(panes[1])).toEqual([
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        items: ["settings"],
      },
      {
        id: "top-bank",
        edge: "top",
        mode: "bank",
        items: ["command", "dock"],
      },
      {
        id: "right-bank",
        edge: "right",
        mode: "bank",
        items: ["map", "search"],
      },
      {
        id: "bottom-tools",
        edge: "bottom",
        mode: "bank",
        items: ["arrange", "cluster"],
      },
    ]);
  });
});
