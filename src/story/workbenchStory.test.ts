import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getSceneComponent, sceneRegistry } from "../scenes/registry";
import { workbenchStory } from "./workbenchStory";

describe("workbenchStory", () => {
  it("registers every scene kind and exposes the title component directly", () => {
    expect(Object.keys(sceneRegistry)).toEqual(["title", "annotation", "data", "media", "custom"]);
    expect(getSceneComponent("title")).toBe(sceneRegistry.title);
  });

  it("defines scenes with positive dimensions and registered kinds", () => {
    for (const scene of workbenchStory.scenes) {
      expect(scene.width).toBeGreaterThan(0);
      expect(scene.height).toBeGreaterThan(0);
      expect(sceneRegistry[scene.kind]).toBeDefined();
    }
  });

  it("includes an origin camera target and several named focus targets", () => {
    const targetIds = workbenchStory.cameraTargets.map((target) => target.id);

    expect(targetIds).toContain("origin");
    expect(targetIds.length).toBeGreaterThanOrEqual(4);
  });

  it("routes through the workbench scene ids", () => {
    expect(workbenchStory.route).toEqual(workbenchStory.scenes.map((scene) => scene.id));
  });

  it("renders placeholder scenes with the expected structure", () => {
    const Scene = getSceneComponent("annotation");

    render(
      createElement(Scene, {
        scene: {
          id: "annotation",
          kind: "annotation",
          x: 240,
          y: 140,
          width: 520,
          height: 280,
          title: "Annotation scene",
          eyebrow: "Eyebrow",
          body: "Body copy",
          content: createElement("span", null, "Nested content"),
        },
      }),
    );

    const section = screen.getByRole("region", { name: "Annotation scene" });

    expect(section).toHaveClass("scene", "scene-annotation");
    expect(screen.getByText("Eyebrow")).toHaveClass("scene-eyebrow");
    expect(screen.getByRole("heading", { level: 2, name: "Annotation scene" })).toBeInTheDocument();
    expect(screen.getByText("Body copy")).toBeInTheDocument();
    expect(screen.getByText("Nested content")).toBeInTheDocument();
  });
});
