import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomSceneRenderer } from "./DomSceneRenderer";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";

describe("DomSceneRenderer", () => {
  it("renders the title scene as a named region", () => {
    render(<DomSceneRenderer scenes={[workbenchDeck.scenes[0]]} />);

    expect(
      screen.getByRole("region", { name: workbenchDeck.scenes[0].title }),
    ).toBeInTheDocument();
  });

  it("marks the active scene and framed scenes without rendering transient frame chrome", () => {
    render(
      <DomSceneRenderer
        scenes={[workbenchDeck.scenes[0]]}
        activeSceneId="origin"
        framedSceneIds={["origin"]}
      />,
    );

    const node = screen.getByTestId("scene-node-origin");

    expect(node).toHaveAttribute("data-active", "true");
    expect(node).toHaveAttribute("data-framed", "true");
    expect(screen.queryByText("Frame saved")).not.toBeInTheDocument();
  });

  it("supports swapping chart data on a canvas scene", () => {
    render(<DomSceneRenderer scenes={[workbenchDeck.scenes[2]]} />);

    const scene = screen.getByRole("region", { name: "Data snapshots" });

    expect(within(scene).getByText("68%")).toBeInTheDocument();
    fireEvent.click(within(scene).getByRole("button", { name: "Swap data" }));

    expect(within(scene).getByText("42%")).toBeInTheDocument();
    expect(within(scene).getByText("Expansion cohort")).toBeInTheDocument();
  });

  it("mounts only the front scene from each collapsed source deck", () => {
    const scenes = [
      { ...workbenchDeck.scenes[0], id: "a-back", deckId: "a", x: 28, y: 22, title: "A back" },
      { ...workbenchDeck.scenes[0], id: "a-front", deckId: "a", x: 0, y: 0, title: "A front" },
      { ...workbenchDeck.scenes[0], id: "b-front", deckId: "b", x: 1280, y: 0, title: "B front" },
      { ...workbenchDeck.scenes[0], id: "b-back", deckId: "b", x: 1308, y: 22, title: "B back" },
    ];

    render(<DomSceneRenderer scenes={scenes} deckLayoutMode="stack" />);

    expect(screen.getByRole("region", { name: "A front" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "B front" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "A back" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "B back" })).not.toBeInTheDocument();
    expect(screen.getByTestId("scene-node-a-back")).toHaveAttribute("data-stack-lead", "false");
  });

  it("keeps the grabbed scene as the collapsed stack lead during an incoherent preview", () => {
    const scenes = [
      { ...workbenchDeck.scenes[0], id: "a-back", deckId: "a", x: 28, y: 22, title: "A back" },
      { ...workbenchDeck.scenes[0], id: "a-front", deckId: "a", x: 120, y: 120, title: "A front" },
    ];

    render(
      <DomSceneRenderer
        scenes={scenes}
        deckLayoutMode="stack"
        draggingSceneId="a-front"
      />,
    );

    expect(screen.getByTestId("scene-node-a-front")).toHaveAttribute("data-stack-lead", "true");
    expect(screen.getByTestId("scene-node-a-back")).toHaveAttribute("data-stack-lead", "false");
    expect(screen.getByRole("region", { name: "A front" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "A back" })).not.toBeInTheDocument();
  });
});
