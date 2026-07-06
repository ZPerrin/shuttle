import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PresentationStage } from "./PresentationStage";
import { workbenchStory } from "../story/workbenchStory";

describe("PresentationStage", () => {
  it("renders nothing without a selected scene", () => {
    const { container } = render(<PresentationStage scene={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the selected scene in a fullscreen presentation region", () => {
    const scene = workbenchStory.scenes[1];

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-testid", "presentation-stage");
    expect(stage).toHaveAttribute("data-scene-id", scene.id);
    expect(within(stage).getByRole("region", { name: scene.title })).toBeInTheDocument();
  });

  it("renders the data scene with an animated chart", () => {
    const scene = workbenchStory.scenes.find((candidate) => candidate.id === "data");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const chart = within(stage).getByRole("img", { name: "Adoption velocity chart" });

    expect(chart).toHaveAttribute("data-animated", "true");
    expect(within(stage).getByText("Activation")).toBeInTheDocument();
    expect(within(stage).getByText("Retention")).toBeInTheDocument();
    expect(within(stage).getByText("Share rate")).toBeInTheDocument();
  });

  it("swaps chart data inside the fullscreen stage", () => {
    const scene = workbenchStory.scenes.find((candidate) => candidate.id === "data");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(within(stage).getByText("68%")).toBeInTheDocument();
    fireEvent.click(within(stage).getByRole("button", { name: "Swap data" }));

    expect(within(stage).getByText("42%")).toBeInTheDocument();
    expect(within(stage).getByText("Expansion cohort")).toBeInTheDocument();
  });
});
