import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";
import { PresentationApp } from "./PresentationApp";

describe("PresentationApp", () => {
  it("boots into the fullscreen stage at the first route stop", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "origin");
  });

  it("renders no workbench surfaces", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.querySelector(".app-shell")).toBeNull();
    expect(document.querySelector(".canvas-plane")).toBeNull();
    expect(document.querySelector(".workbench-chrome")).toBeNull();
  });

  it("keeps author-supplied interactive content live", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["data"] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const swap = within(stage).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const before = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(before);
  });

  it("filters route stops to scenes that exist", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["ghost", "media"] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "media");
  });

  it("falls back to authored scene order when the route is empty", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: [] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "origin");
  });

  it("titles the document after the deck", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.title).toBe("Workbench");
  });
});
