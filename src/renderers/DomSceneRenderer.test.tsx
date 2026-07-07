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

  it("marks the active scene and scenes with saved frames", () => {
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
    expect(screen.getByText("Frame saved")).toBeInTheDocument();
  });

  it("supports swapping chart data on a canvas scene", () => {
    render(<DomSceneRenderer scenes={[workbenchDeck.scenes[2]]} />);

    const scene = screen.getByRole("region", { name: "Data snapshots" });

    expect(within(scene).getByText("68%")).toBeInTheDocument();
    fireEvent.click(within(scene).getByRole("button", { name: "Swap data" }));

    expect(within(scene).getByText("42%")).toBeInTheDocument();
    expect(within(scene).getByText("Expansion cohort")).toBeInTheDocument();
  });
});
