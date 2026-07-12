import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PresentationStage } from "./PresentationStage";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";

describe("PresentationStage", () => {
  it("renders nothing without a selected scene", () => {
    const { container } = render(<PresentationStage scene={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders only the author-supplied content, never workbench metadata", () => {
    const scene = workbenchDeck.scenes[1];

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-testid", "presentation-stage");
    expect(stage).toHaveAttribute("data-scene-id", scene.id);
    expect(within(stage).getByText(scene.content as string)).toBeInTheDocument();

    // The shipped page carries no canvas-card shell around the content.
    expect(stage.querySelector(".scene")).toBeNull();
  });

  it("keeps author-supplied interactive content live on the stage", () => {
    const scene = workbenchDeck.scenes.find((candidate) => candidate.id === "data");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const swap = within(stage).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });
});
