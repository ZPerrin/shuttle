import { describe, expect, it } from "vitest";
import type { SceneDefinition } from "../scenes/types";
import {
  appendFrameToRoute,
  arrangeScenesAsDeckRow,
  arrangeScenesAsDeckRows,
  arrangeScenesAsDeckStack,
  arrangeScenesAsDeckStacks,
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  cameraTargetForSceneFrame,
  cameraTargetForScenes,
  CANVAS_SLIDE_SIZE,
  carouselSceneIdsFromLead,
  createSceneAtAttention,
  DECK_ROW_GAP,
  frameViewportForScene,
  insertFrameInRoute,
  moveFrameInRoute,
  parseCanvasAddress,
  previewDeckOrder,
  removeFrameFromRoute,
  reseatScenesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForScenes,
  scaleBandForScale,
  sceneAtScreenPoint,
  screenPointToCanvasPoint,
  viewportForSceneAtScale,
} from "./canvasModel";

const originScene: SceneDefinition = {
  id: "origin",
  kind: "title",
  x: 0,
  y: 0,
  width: 960,
  height: 540,
  title: "Origin",
};

describe("canvasModel", () => {
  it("converts a screen attention point into canvas coordinates", () => {
    expect(
      screenPointToCanvasPoint({
        viewport: { x: -100, y: 50, scale: 2 },
        point: { x: 500, y: 300 },
      }),
    ).toEqual({ x: 300, y: 125 });
  });

  it("creates a scene centered at the attention point with a stable id", () => {
    const result = createSceneAtAttention({
      existingScenes: [originScene],
      viewport: { x: -100, y: 50, scale: 2 },
      attentionPoint: { x: 500, y: 300 },
      title: "Sketch camera control",
    });

    expect(result.scene).toMatchObject({
      id: "scene-002",
      kind: "custom",
      x: -180,
      y: -145,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Sketch camera control",
      eyebrow: "New scene",
    });
    expect(result.cameraTarget).toEqual({
      id: "scene-002",
      x: 300,
      y: 125,
      scale: 0.9,
    });
  });

  it("frames the current viewport for a scene", () => {
    const frame = frameViewportForScene({
      scene: originScene,
      viewport: { x: -320, y: -100, scale: 0.8 },
      viewportSize: { width: 1280, height: 720 },
      frameNumber: 2,
    });

    expect(frame).toEqual({
      id: "origin-frame-002",
      sceneId: "origin",
      label: "Origin frame 002",
      target: {
        id: "origin-frame-002",
        x: 1200,
        y: 575,
        scale: 0.8,
      },
    });
  });

  it("creates a camera target that fits a scene inside the viewport", () => {
    expect(
      cameraTargetForSceneFrame({
        scene: originScene,
        viewportSize: { width: 1200, height: 800 },
        padding: 32,
      }),
    ).toEqual({
      id: "origin-frame",
      x: 480,
      y: 270,
      scale: 1.1833,
    });
  });

  it("creates a viewport centered on a scene at a requested scale", () => {
    expect(
      viewportForSceneAtScale({
        scene: originScene,
        viewportSize: { width: 1024, height: 768 },
        scale: 0.5,
      }),
    ).toEqual({
      x: 272,
      y: 249,
      scale: 0.5,
    });
  });

  it("finds a scene under a screen point", () => {
    const annotationScene: SceneDefinition = {
      id: "annotation",
      kind: "annotation",
      x: 1200,
      y: 120,
      width: 720,
      height: 420,
      title: "Annotation",
    };

    expect(
      sceneAtScreenPoint({
        scenes: [originScene, annotationScene],
        viewport: { x: -100, y: -40, scale: 0.5 },
        point: { x: 560, y: 120 },
      })?.id,
    ).toBe("annotation");
  });

  it("appends a frame to a route without duplicating an existing frame id", () => {
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-002")).toEqual([
      "origin-frame-001",
      "origin-frame-002",
    ]);
    expect(appendFrameToRoute(["origin-frame-001"], "origin-frame-001")).toEqual([
      "origin-frame-001",
    ]);
  });

  it("stacks scenes as canonical widescreen deck cards with visible offsets", () => {
    const stackedScenes = arrangeScenesAsDeckStack({
      scenes: [
        originScene,
        {
          id: "annotation",
          kind: "annotation",
          x: 1200,
          y: 80,
          width: 720,
          height: 420,
          title: "Annotation",
        },
      ],
      anchor: { x: 100, y: 200 },
    });

    expect(stackedScenes.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: 100, y: 200, width: 960, height: 540 },
      { id: "annotation", x: 128, y: 222, width: 960, height: 540 },
    ]);
  });

  it("can stack scenes with the focused slide projected as the top card", () => {
    const scenes: SceneDefinition[] = [
      originScene,
      { ...originScene, id: "annotation", title: "Annotation" },
      { ...originScene, id: "media", title: "Media" },
    ];
    const stackedScenes = arrangeScenesAsDeckStack({
      scenes,
      anchor: { x: 100, y: 200 },
      leadSceneId: "media",
    });

    expect(stackedScenes.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "origin", x: 128, y: 222 },
      { id: "annotation", x: 156, y: 244 },
      { id: "media", x: 100, y: 200 },
    ]);
    expect(carouselSceneIdsFromLead(scenes, "media")).toEqual([
      "media",
      "origin",
      "annotation",
    ]);
  });

  it("unstacks scenes into a horizontal deck row with canonical slide sizing", () => {
    const unstackedScenes = arrangeScenesAsDeckRow({
      scenes: [originScene, { ...originScene, id: "data", title: "Data" }],
      origin: { x: -480, y: -270 },
    });

    expect(unstackedScenes.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      { id: "origin", x: -480, y: -270, width: 960, height: 540 },
      { id: "data", x: 800, y: -270, width: 960, height: 540 },
    ]);
    expect(DECK_ROW_GAP).toBe(CANVAS_SLIDE_SIZE.width / 3);
  });

  it("keeps composed decks in independent stacks and expansion lanes", () => {
    const scenes: SceneDefinition[] = [
      { ...originScene, id: "a-1", deckId: "a" },
      { ...originScene, id: "a-2", deckId: "a" },
      { ...originScene, id: "b-1", deckId: "b" },
      { ...originScene, id: "b-2", deckId: "b" },
    ];
    const stacks = arrangeScenesAsDeckStacks({ scenes, leadSceneId: "a-2" });

    expect(stacks.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 28, y: 1522 },
    ]);

    const rows = arrangeScenesAsDeckRows({ scenes: stacks });

    expect(rows.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 0, y: 0 },
      { id: "a-2", x: 1280, y: 0 },
      { id: "b-1", x: 0, y: 860 },
      { id: "b-2", x: 1280, y: 860 },
    ]);

    const onlyBExpanded = arrangeDeckGroupAsRow({ scenes: stacks, deckId: "b" });

    expect(onlyBExpanded.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);

    const bCollapsedAgain = arrangeDeckGroupAsStack({
      scenes: onlyBExpanded,
      deckId: "b",
      leadSceneId: "b-2",
    });

    expect(bCollapsedAgain.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 28, y: 1522 },
      { id: "b-2", x: 0, y: 1500 },
    ]);

    const bExpandedInRouteOrder = arrangeDeckGroupAsRow({
      scenes: bCollapsedAgain,
      deckId: "b",
      orderedSceneIds: ["b-1", "b-2"],
    });

    expect(bExpandedInRouteOrder.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: "a-1", x: 28, y: 22 },
      { id: "a-2", x: 0, y: 0 },
      { id: "b-1", x: 0, y: 1500 },
      { id: "b-2", x: 1280, y: 1500 },
    ]);
  });

  it("creates an overview camera target for a laid out scene collection", () => {
    expect(
      cameraTargetForScenes({
        scenes: [
          { ...originScene, x: 0, y: 0 },
          { ...originScene, id: "data", x: 1056, y: 0 },
        ],
        viewportSize: { width: 1280, height: 720 },
        padding: 64,
        id: "deck-row",
      }),
    ).toEqual({
      id: "deck-row",
      x: 1008,
      y: 270,
      scale: 0.5714,
    });
  });

  it("names scale bands from the current zoom level", () => {
    expect(scaleBandForScale(0.25)).toBe("world");
    expect(scaleBandForScale(0.55)).toBe("map");
    expect(scaleBandForScale(1)).toBe("focus");
    expect(scaleBandForScale(2.25)).toBe("detail");
  });

  it("parses a URL-oriented canvas address", () => {
    expect(
      parseCanvasAddress(
        "?presentation=self-demo&scene=origin&frame=origin-frame-002&view=stage&layout=stack&x=-120&y=84&scale=0.85",
      ),
    ).toEqual({
      presentationId: "self-demo",
      sceneId: "origin",
      frameId: "origin-frame-002",
      viewMode: "stage",
      deckLayoutMode: "stack",
      x: -120,
      y: 84,
      scale: 0.85,
    });
  });

  it("leaves scale undefined when an address omits scale", () => {
    expect(parseCanvasAddress("scene=origin")).toEqual({
      presentationId: undefined,
      sceneId: "origin",
      frameId: undefined,
      viewMode: undefined,
      deckLayoutMode: undefined,
      x: undefined,
      y: undefined,
      scale: undefined,
    });
  });
});

describe("route order operations", () => {
  const route = ["a-frame-001", "b-frame-001", "c-frame-001"];

  it("moves a stop later by swapping with its next neighbor", () => {
    expect(moveFrameInRoute(route, "a-frame-001", 1)).toEqual([
      "b-frame-001",
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("moves a stop earlier by swapping with its previous neighbor", () => {
    expect(moveFrameInRoute(route, "c-frame-001", -1)).toEqual([
      "a-frame-001",
      "c-frame-001",
      "b-frame-001",
    ]);
  });

  it("returns the same array when a move would leave the route bounds", () => {
    expect(moveFrameInRoute(route, "a-frame-001", -1)).toBe(route);
    expect(moveFrameInRoute(route, "c-frame-001", 1)).toBe(route);
  });

  it("returns the same array when the moved id is not in the route", () => {
    expect(moveFrameInRoute(route, "ghost", 1)).toBe(route);
  });

  it("removes a stop from the route", () => {
    expect(removeFrameFromRoute(route, "b-frame-001")).toEqual([
      "a-frame-001",
      "c-frame-001",
    ]);
  });

  it("returns the same array when the removed id is not in the route", () => {
    expect(removeFrameFromRoute(route, "ghost")).toBe(route);
  });
});

describe("slot model", () => {
  function slotScene(id: string, x: number, y: number): SceneDefinition {
    return { id, kind: "title", x, y, width: 960, height: 540, title: `${id} scene` };
  }

  const scenes = [slotScene("a", 0, 0), slotScene("b", 1200, 120), slotScene("c", 2400, 0)];

  it("orders slots by the route and skips unknown scenes", () => {
    expect(routeSlotsForScenes({ scenes, routeSceneIds: ["c", "ghost", "a"] })).toEqual([
      { sceneId: "c", x: 2400, y: 0 },
      { sceneId: "a", x: 0, y: 0 },
    ]);
  });

  it("previews the order by x with the dragged scene at its live position", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b", "c"] });

    expect(
      previewDeckOrder({ slots, draggedSceneId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["c", "a", "b"]);
    expect(
      previewDeckOrder({ slots, draggedSceneId: "a", dragPosition: { x: 1300, y: 0 } }),
    ).toEqual(["b", "a", "c"]);
    expect(
      previewDeckOrder({ slots, draggedSceneId: "a", dragPosition: { x: 9000, y: 0 } }),
    ).toEqual(["b", "c", "a"]);
  });

  it("keeps the order when the dragged scene is not routed", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });

    expect(
      previewDeckOrder({ slots, draggedSceneId: "c", dragPosition: { x: -50, y: 0 } }),
    ).toEqual(["a", "b"]);
  });

  it("re-seats routed scenes onto their order's slots and leaves the rest alone", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });
    const reseated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: ["b", "a"] });

    expect(reseated.map((scene) => scene.id)).toEqual(["a", "b", "c"]);
    expect(reseated[0]).toMatchObject({ id: "a", x: 1200, y: 120 });
    expect(reseated[1]).toMatchObject({ id: "b", x: 0, y: 0 });
    // Unrouted scene keeps its identity, not just its values.
    expect(reseated[2]).toBe(scenes[2]);
  });

  it("returns already-seated scenes by reference", () => {
    const slots = routeSlotsForScenes({ scenes, routeSceneIds: ["a", "b"] });
    const reseated = reseatScenesForOrder({ scenes, slots, orderedSceneIds: ["a", "b"] });

    expect(reseated[0]).toBe(scenes[0]);
    expect(reseated[1]).toBe(scenes[1]);
  });
});

describe("insertFrameInRoute", () => {
  const route = ["a-frame-001", "b-frame-001"];

  it("splices at the ends and in the middle", () => {
    expect(insertFrameInRoute(route, "x-frame-001", 0)).toEqual([
      "x-frame-001",
      "a-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 1)).toEqual([
      "a-frame-001",
      "x-frame-001",
      "b-frame-001",
    ]);
    expect(insertFrameInRoute(route, "x-frame-001", 2)).toEqual([
      "a-frame-001",
      "b-frame-001",
      "x-frame-001",
    ]);
  });

  it("clamps out-of-range indices", () => {
    expect(insertFrameInRoute(route, "x-frame-001", -5)[0]).toBe("x-frame-001");
    expect(insertFrameInRoute(route, "x-frame-001", 99)[2]).toBe("x-frame-001");
  });

  it("returns the same array when the id is already routed", () => {
    expect(insertFrameInRoute(route, "a-frame-001", 1)).toBe(route);
  });
});

describe("routeIndexAfterRemoval", () => {
  it("keeps, shifts, or clamps the active index", () => {
    expect(routeIndexAfterRemoval(3, 1, 4)).toBe(1);
    expect(routeIndexAfterRemoval(0, 2, 4)).toBe(1);
    expect(routeIndexAfterRemoval(2, 2, 4)).toBe(2);
    expect(routeIndexAfterRemoval(3, 3, 3)).toBe(2);
    expect(routeIndexAfterRemoval(0, 0, 0)).toBe(0);
  });
});
