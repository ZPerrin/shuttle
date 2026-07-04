import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomSceneRenderer } from "./DomSceneRenderer";
import { workbenchStory } from "../story/workbenchStory";

describe("DomSceneRenderer", () => {
  it("renders the title scene as a named region", () => {
    render(<DomSceneRenderer scenes={[workbenchStory.scenes[0]]} />);

    expect(
      screen.getByRole("region", { name: workbenchStory.scenes[0].title }),
    ).toBeInTheDocument();
  });

  it("marks the active scene and scenes with saved frames", () => {
    render(
      <DomSceneRenderer
        scenes={[workbenchStory.scenes[0]]}
        activeSceneId="origin"
        framedSceneIds={["origin"]}
      />,
    );

    const node = screen.getByTestId("scene-node-origin");

    expect(node).toHaveAttribute("data-active", "true");
    expect(node).toHaveAttribute("data-framed", "true");
    expect(screen.getByText("Frame saved")).toBeInTheDocument();
  });
});
