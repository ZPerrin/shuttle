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
    expect(within(stage).getByRole("region", { name: scene.title })).toBeInTheDocument();
  });

  it("renders the data scene with an animated chart", () => {
    const scene = workbenchDeck.scenes.find((candidate) => candidate.id === "data");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const chart = within(stage).getByRole("img", { name: "Adoption velocity chart" });

    expect(chart).toHaveAttribute("data-animated", "true");
    expect(within(stage).getByText("Activation")).toBeInTheDocument();
    expect(within(stage).getByText("Retention")).toBeInTheDocument();
    expect(within(stage).getByText("Share rate")).toBeInTheDocument();
  });

  it("renders the annotation scene as a dense interactive data story", () => {
    const scene = workbenchDeck.scenes.find((candidate) => candidate.id === "annotation");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const annotationScene = within(stage).getByRole("region", { name: "Annotation callouts" });

    expect(
      within(annotationScene).getByRole("img", { name: "Engagement funnel chart" }),
    ).toBeInTheDocument();
    expect(
      within(annotationScene).getByRole("img", { name: "Narrative signal timeline" }),
    ).toBeInTheDocument();
    expect(within(annotationScene).getByText("Qualified attention")).toBeInTheDocument();
    expect(within(annotationScene).getByText("Scenario A")).toBeInTheDocument();

    fireEvent.click(within(annotationScene).getByRole("button", { name: "Run scenario" }));

    expect(within(annotationScene).getByText("Scenario B")).toBeInTheDocument();
    expect(within(annotationScene).getByText("+18%")).toBeInTheDocument();
  });

  it("renders the media scene with an embedded YouTube player", () => {
    const scene = workbenchDeck.scenes.find((candidate) => candidate.id === "media");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const iframe = within(stage).getByTitle("Embedded YouTube video");

    expect(iframe).toHaveAttribute("src", expect.stringContaining("youtube-nocookie.com/embed"));
    expect(iframe).toHaveAttribute("allowfullscreen");
  });

  it("swaps chart data inside the fullscreen stage", () => {
    const scene = workbenchDeck.scenes.find((candidate) => candidate.id === "data");

    render(<PresentationStage scene={scene} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(within(stage).getByText("68%")).toBeInTheDocument();
    fireEvent.click(within(stage).getByRole("button", { name: "Swap data" }));

    expect(within(stage).getByText("42%")).toBeInTheDocument();
    expect(within(stage).getByText("Expansion cohort")).toBeInTheDocument();
  });
});
