import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { workbenchDeck } from "./decks/__fixtures__/workbenchDeck";

const writeBackMocks = vi.hoisted(() => ({
  isWriteBackSupported: vi.fn((): boolean => false),
  isWriteBackConnected: vi.fn((): boolean => false),
  connectDecksFolder: vi.fn(async (): Promise<boolean> => false),
  persistDeckLayout: vi.fn(),
  getWriteBackStatus: vi.fn((): "off" | "on" | "error" => "off"),
  subscribeWriteBackStatus: vi.fn(() => () => {}),
}));

vi.mock("./persistence/deckWriteBack", () => writeBackMocks);

function readTransformDelta(before: string, after: string) {
  const read = (transform: string) => {
    const match = transform.match(/translate3d\((-?[\d.]+)px, (-?[\d.]+)px/);

    return { x: Number(match?.[1]), y: Number(match?.[2]) };
  };
  const start = read(before);
  const end = read(after);

  return { x: end.x - start.x, y: end.y - start.y };
}

describe("App canvas-native controls", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    // Run the suite under reduced motion so camera flights land in one step
    // and canvas positions can be asserted synchronously.
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("prefers-reduced-motion"),
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        }) as unknown as MediaQueryList,
    );
    writeBackMocks.isWriteBackSupported.mockReturnValue(false);
    writeBackMocks.isWriteBackConnected.mockReturnValue(false);
    writeBackMocks.connectDecksFolder.mockResolvedValue(false);
    writeBackMocks.getWriteBackStatus.mockReturnValue("off");
    writeBackMocks.persistDeckLayout.mockClear();
    writeBackMocks.connectDecksFolder.mockClear();
  });

  afterEach(() => vi.restoreAllMocks());

  it("opens every registered deck as a reviewable collapsed stack on the global stage", () => {
    render(<App />);

    const readout = screen.getByTestId("canvas-state-readout");

    expect(readout).toHaveTextContent("global-stage");
    expect(readout).toHaveTextContent("Layoutstack");
    expect(readout).toHaveTextContent("Active deckThe slide is a programdemo");
    expect(readout).toHaveTextContent("Slides1/5");
    expect(document.querySelector(".canvas-deck-label")).toBeNull();
    expect(screen.getByTestId("scene-node-demo-thesis")).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
    });
    expect(screen.getByTestId("scene-node-instrument-tempo")).toHaveStyle({
      transform: "translate3d(0px, 1500px, 0)",
    });
    expect(screen.getByTestId("scene-node-demo-thesis")).toHaveAttribute(
      "data-deck-active",
      "true",
    );
    expect(screen.getByRole("region", { name: "A slide is a picture. A web page is a program." })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Tap the room" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Compounding" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Registered decks" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("scene-node-instrument-tempo"));

    expect(screen.getByTestId("presentation-stage")).toHaveAttribute(
      "data-scene-id",
      "instrument-tempo",
    );
  });

  it("uses the hovered deck as the contextual expansion target without merging routes", () => {
    render(<App />);

    const readout = screen.getByTestId("canvas-state-readout");
    const instrument = screen.getByTestId("scene-node-instrument-tempo");

    fireEvent.pointerMove(instrument, { pointerId: 1, clientX: 200, clientY: 600 });

    expect(readout).toHaveTextContent("Deck under pointerInstrument No. 1instrument");
    expect(readout).toHaveTextContent("Slides1/3");

    fireEvent.keyDown(window, { key: "s" });

    expect(screen.getByTestId("scene-node-demo-thesis")).toHaveAttribute(
      "data-deck-layout",
      "stack",
    );
    expect(instrument).toHaveAttribute("data-deck-layout", "unstacked");
    expect(screen.getByTestId("scene-node-instrument-voice")).toHaveStyle({
      transform: "translate3d(1280px, 1500px, 0)",
    });
    expect(
      [...document.querySelectorAll(".route-graph-edge")].map(
        (edge) => `${edge.getAttribute("data-edge-from")}->${edge.getAttribute("data-edge-to")}`,
      ),
    ).toEqual([
      "instrument-tempo->instrument-voice",
      "instrument-voice->instrument-life",
    ]);
  });

  it("drags a collapsed deck as one object", () => {
    render(<App />);

    const tempo = screen.getByTestId("scene-node-instrument-tempo");
    const voice = screen.getByTestId("scene-node-instrument-voice");
    const demo = screen.getByTestId("scene-node-demo-thesis");
    const beforeTempo = tempo.style.transform;
    const beforeVoice = voice.style.transform;
    const beforeDemo = demo.style.transform;

    fireEvent.pointerDown(tempo, { pointerId: 1, clientX: 300, clientY: 500 });
    fireEvent.pointerMove(tempo, { pointerId: 1, clientX: 420, clientY: 620 });

    expect(tempo).toHaveAttribute("data-stack-lead", "true");
    expect(tempo).toBeVisible();
    expect(voice).toHaveAttribute("data-stack-lead", "false");
    expect(screen.getByRole("region", { name: "Tap the room" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Give it a voice" })).not.toBeInTheDocument();
    expect(readTransformDelta(beforeTempo, tempo.style.transform)).toEqual(
      readTransformDelta(beforeVoice, voice.style.transform),
    );

    fireEvent.pointerUp(tempo, { pointerId: 1, clientX: 420, clientY: 620 });

    expect(tempo.style.transform).not.toBe(beforeTempo);
    expect(voice.style.transform).not.toBe(beforeVoice);
    expect(demo.style.transform).toBe(beforeDemo);
    expect(readTransformDelta(beforeTempo, tempo.style.transform)).toEqual(
      readTransformDelta(beforeVoice, voice.style.transform),
    );
  });

  it("opens the command index from the chrome control and C hotkey", () => {
    render(<App deck={workbenchDeck} />);

    fireEvent.click(screen.getByRole("button", { name: "Commands C" }));
    expect(screen.getByRole("dialog", { name: "Command palette" })).toHaveTextContent(
      "Create scene",
    );

    fireEvent.keyDown(window, { key: "c" });
    expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "C" });
    expect(screen.getByRole("dialog", { name: "Command palette" })).toHaveTextContent(
      "Toggle presentation stage",
    );
    expect(screen.getByRole("dialog", { name: "Command palette" })).not.toHaveTextContent(
      "Set motion",
    );
  });

  it("creates, stages, restores, and jumps through visible controls", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    expect(readout).toHaveTextContent("workbench");
    expect(readout).toHaveTextContent("origin");

    fireEvent.keyDown(window, { key: "n" });
    fireEvent.change(screen.getByLabelText("Scene title"), {
      target: { value: "Camera notes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create scene" }));

    expect(screen.getByText("Camera notes")).toBeInTheDocument();
    expect(readout).toHaveTextContent("scene-006");
    expect(readout).toHaveTextContent("unframed");

    fireEvent.keyDown(window, { key: "f" });
    const stage = screen.getByTestId("presentation-stage");
    expect(stage).toHaveAttribute("data-scene-id", "scene-006");
    expect(within(stage).getByRole("region", { name: "Camera notes" })).toBeInTheDocument();
    expect(readout).toHaveTextContent("scene-006");
    expect(readout).toHaveTextContent("unframed");
    expect(readout).toHaveTextContent("0.9");

    fireEvent.keyDown(window, { key: "f" });
    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
    expect(readout).toHaveTextContent("0.9");

    fireEvent.keyDown(window, { key: "j" });
    fireEvent.change(screen.getByLabelText("Canvas address or scene"), {
      target: { value: "origin" },
    });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Jump" })).getByRole("button", { name: "Jump" }));

    expect(readout).toHaveTextContent("origin");
  });

  it("stages a clicked map card while keeping route navigation aligned with the spatial camera", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=annotation&frame=annotation-frame-001&layout=free&x=-446&y=162&scale=0.57",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.click(screen.getByTestId("scene-node-data"), { clientX: 512, clientY: 384 });

    expect(readout).toHaveTextContent("data");
    expect(readout).toHaveTextContent("data-frame-001");
    expect(readout).toHaveTextContent("Scale0.57");

    const dataStage = screen.getByTestId("presentation-stage");
    expect(dataStage).toHaveAttribute("data-scene-id", "data");
    expect(
      within(dataStage).getByRole("region", { name: "Data snapshots" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });

    const customStage = screen.getByTestId("presentation-stage");
    expect(customStage).toHaveAttribute("data-scene-id", "custom");
    expect(
      within(customStage).getByRole("region", { name: "Custom experiments" }),
    ).toBeInTheDocument();
    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("custom-frame-001");
    expect(readout).toHaveTextContent("Scale0.57");
    await waitFor(() => {
      expect(window.location.search).toContain("scene=custom");
      expect(window.location.search).toContain("view=stage");
    });

    fireEvent.keyDown(window, { key: "-" });

    expect(screen.getByTestId("presentation-stage")).toHaveAttribute("data-scene-id", "custom");
    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Scale0.5");
    expect(readout).toHaveTextContent("X-1878");
    expect(readout).toHaveTextContent("Y39");
    await waitFor(() => {
      expect(window.location.search).toContain("scene=custom");
      expect(window.location.search).toContain("view=stage");
      expect(window.location.search).toContain("scale=0.5");
    });
  });

  it("restores a staged presentation view from the canvas address", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=media&frame=media-frame-001&view=stage&layout=free&x=-2880&y=-46&scale=0.93",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const stage = screen.getByTestId("presentation-stage");

    expect(stage).toHaveAttribute("data-scene-id", "media");
    expect(within(stage).getByRole("region", { name: "Media moments" })).toBeInTheDocument();
    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("media-frame-001");
    expect(readout).toHaveTextContent("X-2880");
    expect(readout).toHaveTextContent("Y-46");
    expect(readout).toHaveTextContent("Scale0.93");
  });

  it("toggles the deck between stack and horizontal unstack without changing scale", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const originNode = screen.getByTestId("scene-node-origin");
    const annotationNode = screen.getByTestId("scene-node-annotation");

    fireEvent.keyDown(window, { key: "s" });

    expect(readout).toHaveTextContent("Layoutstack");
    expect(originNode).toHaveAttribute("data-deck-layout", "stack");
    expect(originNode).toHaveStyle({
      width: "960px",
      height: "540px",
      transform: "translate3d(0px, 0px, 0)",
    });
    expect(annotationNode).toHaveStyle({
      width: "960px",
      height: "540px",
      transform: "translate3d(28px, 22px, 0)",
    });
    expect(readout).toHaveTextContent("Scale1");

    fireEvent.keyDown(window, { key: "S" });

    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale1");
    expect(originNode).toHaveAttribute("data-deck-layout", "unstacked");
    expect(annotationNode).toHaveStyle({
      width: "960px",
      height: "540px",
      transform: "translate3d(1280px, 0px, 0)",
    });
  });

  it("projects the active slide to the top of the stack and advances stacked slides as a carousel", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=media&frame=media-frame-001&scale=1.54",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const mediaNode = screen.getByTestId("scene-node-media");
    const customNode = screen.getByTestId("scene-node-custom");

    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("Scale1.54");

    fireEvent.keyDown(window, { key: "s" });

    expect(readout).toHaveTextContent("Layoutstack");
    expect(readout).toHaveTextContent("media");
    expect(mediaNode).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
      zIndex: "5",
    });

    const stackedCameraTransform = canvasPlane.style.transform;

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Scale1.54");
    expect(customNode).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
      zIndex: "5",
    });
    expect(canvasPlane.style.transform).toBe(stackedCameraTransform);
  });

  it("stages the active stacked slide even when the pointer is over a lower card", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=custom&frame=custom-frame-001&layout=stack&x=64&y=242&scale=1.54",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const canvas = screen.getByRole("region", { name: "Infinite canvas" });

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Layoutstack");

    fireEvent.mouseMove(canvas, { clientX: 1573, clientY: 1104 });
    fireEvent.keyDown(window, { key: "f" });

    expect(screen.getByTestId("presentation-stage")).toHaveAttribute("data-scene-id", "custom");
    expect(readout).toHaveTextContent("custom");
    await waitFor(() => {
      expect(window.location.search).toContain("scene=custom");
      expect(window.location.search).toContain("view=stage");
    });

    fireEvent.keyDown(window, { key: "f" });

    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
    expect(readout).toHaveTextContent("custom");
    await waitFor(() => expect(window.location.search).toContain("scene=custom"));
  });

  it("maps deck layout and camera position through the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=media&frame=media-frame-001&layout=stack&x=120&y=-80&scale=1.54",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("media-frame-001");
    expect(readout).toHaveTextContent("Layoutstack");
    expect(readout).toHaveTextContent("X120");
    expect(readout).toHaveTextContent("Y-80");
    expect(readout).toHaveTextContent("Scale1.54");
    await waitFor(() => {
      expect(window.location.search).toContain("layout=stack");
      expect(window.location.search).toContain("x=120");
      expect(window.location.search).toContain("y=-80");
      expect(window.location.search).toContain("deck=workbench");
    });
  });

  it("orders the initial route by the deck's declared route, not target order", () => {
    render(
      <App
        deck={{
          ...workbenchDeck,
          route: ["data", "origin", "annotation", "media", "custom"],
        }}
      />,
    );

    const readout = screen.getByTestId("canvas-state-readout");

    expect(readout).toHaveTextContent("data-frame-001");
    expect(readout).toHaveTextContent("Route1/5");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("origin-frame-001");
    expect(readout).toHaveTextContent("Route2/5");
  });

  it("live-searches global slides on O and previews each highlighted result", () => {
    render(<App />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.keyDown(window, { key: "o" });

    const search = screen.getByRole("dialog", { name: "Global slide search" });
    const input = screen.getByLabelText("Search global slides");

    expect(search).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(search).toHaveTextContent("8 results");

    fireEvent.change(input, { target: { value: "program" } });
    expect(search).toHaveTextContent("1 results");
    expect(screen.getByRole("option", { name: /A slide is a picture/i })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "custom property" } });

    expect(search).toHaveTextContent("1 results");
    expect(screen.getByRole("option", { name: /Token playground/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(readout).toHaveTextContent("Scenedemo-tokens");

    fireEvent.change(input, { target: { value: "instrument" } });

    expect(search).toHaveTextContent("3 results");
    expect(screen.getByRole("option", { name: /Tap the room/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(readout).toHaveTextContent("Sceneinstrument-tempo");
    expect(screen.getByTestId("scene-node-instrument-tempo")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
    const tempoCameraTransform = document.querySelector<HTMLElement>(".canvas-plane")?.style.transform;

    fireEvent.keyDown(input, { key: "ArrowDown" });

    expect(screen.getByRole("option", { name: /Give it a voice/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(readout).toHaveTextContent("Sceneinstrument-voice");
    expect(document.querySelector<HTMLElement>(".canvas-plane")?.style.transform).not.toBe(
      tempoCameraTransform,
    );

    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByRole("dialog", { name: "Global slide search" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Teach it a rule/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(readout).toHaveTextContent("Sceneinstrument-life");
  });

  it("clears the stale slide focus treatment when a refined query has no matches", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "o" });
    const input = screen.getByLabelText("Search global slides");

    fireEvent.change(input, { target: { value: "ut" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(document.querySelector(".scene-node-active")).not.toBeNull();

    fireEvent.change(input, { target: { value: "uts" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByText("No matching slides")).toBeInTheDocument();
    expect(document.querySelector(".scene-node-active")).toBeNull();
  });

  it("dismisses overlays with Escape in priority order, ending with the stage", () => {
    render(<App deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("presentation-stage")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "c" });
    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();
    expect(screen.getByTestId("presentation-stage")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
  });

  it("grounds the background grid to the camera", () => {
    render(<App deck={workbenchDeck} />);

    const shell = screen.getByRole("main", { name: "Shuttle workbench" });
    const canvas = screen.getByRole("region", { name: "Infinite canvas" });

    expect(shell.style.getPropertyValue("--canvas-grid-step")).toBe("48px");

    fireEvent.wheel(canvas, { deltaY: -120, clientX: 100, clientY: 100 });

    expect(
      Number.parseFloat(shell.style.getPropertyValue("--canvas-grid-step")),
    ).toBeCloseTo(48 * 1.15, 5);
    expect(shell.style.getPropertyValue("--canvas-grid-x")).not.toBe("0px");
  });

  it("coalesces rapid viewport changes instead of writing history on every tick", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    render(<App deck={workbenchDeck} />);
    const canvas = screen.getByRole("region", { name: "Infinite canvas" });

    replaceState.mockClear();
    for (let index = 0; index < 12; index += 1) {
      fireEvent.wheel(canvas, {
        deltaY: index % 2 === 0 ? -120 : 120,
        clientX: 400,
        clientY: 300,
      });
    }

    // Safari throws SecurityError after ~100 history writes per 10s; a drag must
    // not write once per tick. The debounced sync collapses the burst.
    expect(replaceState.mock.calls.length).toBeLessThanOrEqual(1);

    // The settled state still reaches the URL once the debounce fires.
    await waitFor(() => expect(replaceState).toHaveBeenCalled());
    replaceState.mockRestore();
  });

  it("advances the unstacked deck to the correct slide without changing zoom", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=media&frame=media-frame-001&layout=unstacked&x=-4823&y=242&scale=1.54",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const beforeTransform = canvasPlane.style.transform;

    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale1.54");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("custom-frame-001");
    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale1.54");
    expect(canvasPlane.style.transform).not.toBe(beforeTransform);
    await waitFor(() => {
      expect(window.location.search).toContain("scene=custom");
      expect(window.location.search).toContain("scale=1.54");
    });
  });

  it("clicks a map slide to stage it while preserving scale and centering its canvas return", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=custom&frame=custom-frame-001&layout=unstacked&x=-6440&y=243&scale=0.44",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const beforeTransform = canvasPlane.style.transform;

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale0.44");

    fireEvent.click(screen.getByTestId("scene-node-media"));

    expect(screen.getByTestId("presentation-stage")).toHaveAttribute("data-scene-id", "media");
    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("media-frame-001");
    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale0.44");
    expect(canvasPlane.style.transform).not.toBe(beforeTransform);
    await waitFor(() => {
      expect(window.location.search).toContain("scene=media");
      expect(window.location.search).toContain("view=stage");
      expect(window.location.search).toContain("scale=0.44");
    });
  });

  it("keeps embedded controls interactive instead of staging their map card", () => {
    window.history.replaceState(null, "", "/?scene=data&frame=data-frame-001&x=96&y=308&scale=0.44");
    render(<App deck={workbenchDeck} />);

    const swap = screen.getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(screen.queryByTestId("presentation-stage")).not.toBeInTheDocument();
    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });

  it("stages a non-interactive card click at focus zoom", () => {
    render(<App deck={workbenchDeck} />);

    fireEvent.click(screen.getByTestId("scene-node-media"));

    expect(screen.getByTestId("presentation-stage")).toHaveAttribute("data-scene-id", "media");
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Scenemedia");
  });

  it("reorders the route with the bracket keys", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    // The active stop (origin, index 0) moves later; the index follows it.
    fireEvent.keyDown(window, { key: "]" });

    expect(readout).toHaveTextContent("Route2/5");
    expect(
      document.querySelector('[data-edge-from="annotation"][data-edge-to="origin"]'),
    ).not.toBeNull();

    fireEvent.keyDown(window, { key: "[" });

    expect(readout).toHaveTextContent("Route1/5");
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="annotation"]'),
    ).not.toBeNull();
  });

  it("removes the active stop from the route via the palette without moving the camera", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Route2/5");
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const beforeTransform = canvasPlane.style.transform;

    fireEvent.keyDown(window, { key: "c" });
    fireEvent.change(screen.getByLabelText("Filter commands"), {
      target: { value: "remove stop" },
    });
    fireEvent.keyDown(screen.getByLabelText("Filter commands"), { key: "Enter" });

    // The index clamps to the next surviving stop; the camera stays put.
    expect(readout).toHaveTextContent("Route2/4");
    expect(canvasPlane.style.transform).toBe(beforeTransform);
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);
    expect(document.querySelector('[data-edge-to="annotation"]')).toBeNull();
    expect(document.querySelector('[data-edge-from="annotation"]')).toBeNull();
    // The removed card reads as an orphan at rest.
    expect(screen.getByTestId("scene-node-annotation").className).toContain("scene-node-orphan");
  });

  it("hands the active frame to the surviving stop when the active stop is removed", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("annotation-frame-001");

    fireEvent.keyDown(window, { key: "c" });
    fireEvent.change(screen.getByLabelText("Filter commands"), {
      target: { value: "remove stop" },
    });
    fireEvent.keyDown(screen.getByLabelText("Filter commands"), { key: "Enter" });

    // The readout's frame follows the surviving stop, not the removed one.
    expect(readout).toHaveTextContent("Route2/4");
    expect(readout).toHaveTextContent("data-frame-001");

    // R appends the *current* frame; the survivor is already routed, so this
    // must be a no-op — not a resurrection of the removed stop.
    fireEvent.keyDown(window, { key: "r" });
    expect(readout).toHaveTextContent("Route2/4");
    expect(document.querySelector('[data-edge-to="annotation"]')).toBeNull();
  });

  it("threads the chain as a directed graph and hides it while stacked", () => {
    render(<App deck={workbenchDeck} />);

    const edges = [...document.querySelectorAll(".route-graph-edge")];
    expect(
      edges.map(
        (edge) => `${edge.getAttribute("data-edge-from")}->${edge.getAttribute("data-edge-to")}`,
      ),
    ).toEqual(["origin->annotation", "annotation->data", "data->media", "media->custom"]);
    expect(edges[0]).not.toHaveAttribute("marker-end");

    fireEvent.keyDown(window, { key: "s" });
    expect(document.querySelector(".route-graph")).toBeNull();
  });

  it("expands a stack in route order after a middle slide becomes its lead", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "o" });
    const input = screen.getByLabelText("Search global slides");
    fireEvent.change(input, { target: { value: "custom property" } });
    fireEvent.keyDown(input, { key: "Escape" });

    // Token playground is now the collapsed lead. Expansion must not rotate
    // the horizontal row around that positional accident: the ribbon and row
    // both remain in the deck's current route order.
    fireEvent.keyDown(window, { key: "s" });
    fireEvent.keyDown(window, { key: "s" });

    const routeOrder = ["demo-thesis", "demo-model", "demo-data", "demo-tokens", "demo-field"];
    const xPositions = routeOrder.map((sceneId) => {
      const transform = screen.getByTestId(`scene-node-${sceneId}`).style.transform;

      return Number.parseFloat(transform.match(/translate3d\(([-\d.]+)px/)?.[1] ?? "NaN");
    });

    expect(xPositions).toEqual([...xPositions].sort((first, second) => first - second));
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(4);
  });

  it("exposes the scale band so ribbon ink can fade at detail zoom", () => {
    render(<App deck={workbenchDeck} />);

    expect(screen.getByRole("main", { name: "Shuttle workbench" })).toHaveAttribute(
      "data-scale-band",
      "focus",
    );
  });

  it("drags a card between two others to reorder and re-seat the deck", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const mediaNode = screen.getByTestId("scene-node-media");
    const beforeCamera = canvasPlane.style.transform;

    // Grab media at screen (1600, 90) = canvas (3200, 180): grab offset (20, 20).
    fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
    // Screen (320, 90) = canvas (640, 180); card origin lands at (620, 160):
    // between origin (x 0) and annotation (x 1200).
    fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 320, clientY: 90 });

    expect(mediaNode).toHaveStyle({ transform: "translate3d(620px, 160px, 0)" });
    // Mid-drag the graph already threads media between origin and annotation,
    // and the ghost slot marks the seat it will take.
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="media"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-edge-from="media"][data-edge-to="annotation"]'),
    ).not.toBeNull();
    expect(document.querySelector(".route-graph-ghost")).not.toBeNull();

    fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 320, clientY: 90 });

    // Media seats into slot 2 (annotation's old berth); the others shuffle up.
    expect(mediaNode).toHaveStyle({ transform: "translate3d(1200px, 120px, 0)" });
    expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
      transform: "translate3d(2200px, 320px, 0)",
    });
    expect(screen.getByTestId("scene-node-data")).toHaveStyle({
      transform: "translate3d(3180px, 160px, 0)",
    });
    expect(screen.getByTestId("scene-node-custom")).toHaveStyle({
      transform: "translate3d(4300px, 420px, 0)",
    });
    // The route follows: origin, media, annotation, data, custom.
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="media"]'),
    ).not.toBeNull();
    expect(readout).toHaveTextContent("Route1/5");
    // The camera never moves on a reorder.
    expect(canvasPlane.style.transform).toBe(beforeCamera);

    // The click that follows the drop must not trigger click-fit.
    fireEvent.click(mediaNode);
    expect(readout).toHaveTextContent("Scale0.5");
    expect(readout).toHaveTextContent("origin-frame-001");
  });

  it("keeps card presses as pans when zoomed in past the map band", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=1",
    );
    render(<App deck={workbenchDeck} />);

    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const originNode = screen.getByTestId("scene-node-origin");
    const beforeCamera = canvasPlane.style.transform;

    fireEvent.pointerDown(originNode, { pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(originNode, { pointerId: 1, clientX: 400, clientY: 200 });
    fireEvent.pointerUp(originNode, { pointerId: 1, clientX: 400, clientY: 200 });

    // The press panned the camera; the card kept its canvas position.
    expect(canvasPlane.style.transform).not.toBe(beforeCamera);
    expect(originNode).toHaveStyle({ transform: "translate3d(0px, 0px, 0)" });
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="annotation"]'),
    ).not.toBeNull();
  });

  it("keeps a frameless scene out of the chain even when dropped beside it", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "n" });
    fireEvent.change(screen.getByLabelText("Scene title"), { target: { value: "Loose note" } });
    fireEvent.click(screen.getByRole("button", { name: "Create scene" }));

    // Creation focused the camera; zoom back out to the map band to drag.
    fireEvent.keyDown(window, { key: "-" });

    const readout = screen.getByTestId("canvas-state-readout");
    expect(readout).toHaveTextContent("Bandmap");

    const looseNode = screen.getByTestId("scene-node-scene-006");
    const before = looseNode.style.transform;

    fireEvent.pointerDown(looseNode, { pointerId: 1, clientX: 512, clientY: 384 });
    fireEvent.pointerMove(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });
    fireEvent.pointerUp(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });

    // The drop landed within tether range of the chain, but a frameless
    // scene cannot join — the route is a path through frames.
    expect(looseNode.style.transform).not.toBe(before);
    expect(readout).toHaveTextContent("Route1/5");
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(4);
    expect(document.querySelector('[data-edge-to="scene-006"]')).toBeNull();
  });

  it("breaks a card loose beyond the tether and closes the chain behind it", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const mediaNode = screen.getByTestId("scene-node-media");

    // Grab media at canvas (3200, 180) and pull it far below the chain.
    fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
    fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

    // Mid-drag preview: media's edges are gone and the chain has sealed.
    expect(document.querySelector('[data-edge-to="media"]')).toBeNull();
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);

    fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

    expect(readout).toHaveTextContent("Route1/4");
    expect(mediaNode).toHaveStyle({ transform: "translate3d(3180px, 2400px, 0)" });
    expect(mediaNode.className).toContain("scene-node-orphan");
    // custom closed ranks into media's vacated slot.
    expect(screen.getByTestId("scene-node-custom")).toHaveStyle({
      transform: "translate3d(3180px, 160px, 0)",
    });
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);
  });

  it("splices a framed orphan back into the chain where it is dropped", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&scene=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");
    const mediaNode = screen.getByTestId("scene-node-media");

    // First break media loose, far below the chain.
    fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
    fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });
    fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });
    expect(readout).toHaveTextContent("Route1/4");

    // Now drag it back between origin and annotation: grab at its new home
    // (canvas 3200, 2420 = screen 1600, 1210), drop at canvas (620, 160).
    fireEvent.pointerDown(mediaNode, { pointerId: 2, clientX: 1600, clientY: 1210 });
    fireEvent.pointerMove(mediaNode, { pointerId: 2, clientX: 320, clientY: 90 });

    // Mid-drag: forming edges preview the splice.
    expect(document.querySelectorAll('[data-edge-forming="true"]').length).toBeGreaterThan(0);

    fireEvent.pointerUp(mediaNode, { pointerId: 2, clientX: 320, clientY: 90 });

    expect(readout).toHaveTextContent("Route1/5");
    // The chain bends through the drop point: media keeps it, nobody re-seats.
    expect(mediaNode).toHaveStyle({ transform: "translate3d(620px, 160px, 0)" });
    expect(mediaNode.className).not.toContain("scene-node-orphan");
    expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
      transform: "translate3d(1200px, 120px, 0)",
    });
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="media"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-edge-from="media"][data-edge-to="annotation"]'),
    ).not.toBeNull();
  });

  it("re-seats card positions when the bracket keys reorder the route", () => {
    render(<App deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "]" });

    // origin and annotation swap slots as well as route indices.
    expect(screen.getByTestId("scene-node-origin")).toHaveStyle({
      transform: "translate3d(1200px, 120px, 0)",
    });
    expect(screen.getByTestId("scene-node-annotation")).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
    });
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route2/5");
  });

  it("zooms out to the previous overview scale while keeping the active slide context", () => {
    render(<App deck={workbenchDeck} />);

    const readout = screen.getByTestId("canvas-state-readout");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("annotation");
    expect(readout).toHaveTextContent("Scale1");

    fireEvent.keyDown(window, { key: "-" });

    expect(readout).toHaveTextContent("annotation");
    expect(readout).toHaveTextContent("Scale0.5");

    fireEvent.keyDown(window, { key: "=" });
    expect(readout).toHaveTextContent("Scale0.57");

    fireEvent.keyDown(window, { key: "-" });
    expect(readout).toHaveTextContent("Scale0.5");
  });

  it("loads scenes missing from the deck route as framed orphans off the chain", () => {
    render(<App deck={{ ...workbenchDeck, route: ["origin", "annotation", "data", "media"] }} />);

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route1/4");
    expect(document.querySelector('[data-edge-from="custom"]')).toBeNull();
    expect(document.querySelector('[data-edge-to="custom"]')).toBeNull();
  });

  it("persists the deck's layout when a bracket key reorders the route while connected", () => {
    writeBackMocks.isWriteBackConnected.mockReturnValue(true);

    render(<App deck={workbenchDeck} />);
    fireEvent.keyDown(window, { key: "]" });

    expect(writeBackMocks.persistDeckLayout).toHaveBeenCalledTimes(1);
    expect(writeBackMocks.persistDeckLayout).toHaveBeenCalledWith("workbench", {
      version: 1,
      route: ["annotation", "origin", "data", "media", "custom"],
    });
  });

  it("writes nothing when no decks folder is connected", () => {
    render(<App deck={workbenchDeck} />);
    fireEvent.keyDown(window, { key: "]" });

    expect(writeBackMocks.persistDeckLayout).not.toHaveBeenCalled();
  });

  it("connects via the palette and then persists only the edited deck", async () => {
    writeBackMocks.isWriteBackSupported.mockReturnValue(true);
    writeBackMocks.isWriteBackConnected.mockReturnValue(true);
    writeBackMocks.connectDecksFolder.mockResolvedValue(true);

    render(<App />);
    fireEvent.keyDown(window, { key: "c" });
    fireEvent.change(screen.getByLabelText("Filter commands"), {
      target: { value: "connect decks" },
    });
    fireEvent.keyDown(screen.getByLabelText("Filter commands"), { key: "Enter" });

    await waitFor(() =>
      expect(writeBackMocks.connectDecksFolder).toHaveBeenCalledWith(["demo", "instrument"]),
    );
    // Let the post-connect baseline seeding settle.
    await act(async () => {});

    fireEvent.keyDown(window, { key: "]" });

    expect(writeBackMocks.persistDeckLayout).toHaveBeenCalledTimes(1);
    expect(writeBackMocks.persistDeckLayout).toHaveBeenCalledWith("demo", {
      version: 1,
      route: ["demo-model", "demo-thesis", "demo-data", "demo-tokens", "demo-field"],
    });
  });

  it("surfaces write-back status through the persist chip", () => {
    writeBackMocks.getWriteBackStatus.mockReturnValue("on");

    render(<App deck={workbenchDeck} />);

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persiston");
  });

  it("quiets the stop commands while an orphan frame is focused", () => {
    writeBackMocks.isWriteBackConnected.mockReturnValue(true);

    render(<App deck={{ ...workbenchDeck, route: ["origin", "annotation", "data", "media"] }} />);
    // Focus the orphan: its frame exists but sits off the route, so the
    // indexed stop the bracket keys would act on is off-screen.
    fireEvent.click(screen.getByTestId("scene-node-custom"));
    fireEvent.keyDown(window, { key: "]" });

    expect(writeBackMocks.persistDeckLayout).not.toHaveBeenCalled();
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route1/4");
  });
});
