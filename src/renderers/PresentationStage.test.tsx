import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PresentationStage } from "./PresentationStage";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";

describe("PresentationStage", () => {
  it("renders nothing without a selected scene", () => {
    const { container } = render(<PresentationStage scene={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the selected scene in a fullscreen presentation region", () => {
    const scene = workbenchDeck.scenes[1];

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-testid", "presentation-stage");
    expect(stage).toHaveAttribute("data-scene-id", scene.id);

    const sceneRegion = within(stage).getByRole("region", { name: scene.title });

    expect(sceneRegion).toBeInTheDocument();
    expect(sceneRegion.className).toBe("scene");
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
