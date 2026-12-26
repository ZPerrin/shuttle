import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { fixtureDeck } from "./decks/__fixtures__/fixtureDeck";
import { getRegisteredDecks } from "./decks/registry";
import { tokens } from "./styles/tokens";
import { DECK_GRID_STRIDE, gridColumnsForDeckCount } from "./canvas/deckArrangement";
import { CANVAS_SLIDE_SIZE } from "./canvas/deckLayout";
import { postStampAddress } from "./scenes/CanvasScene";
import type { Deck } from "./decks/types";
import { useSlideLifecycle } from "./slides/slideLifecycle";
import { useDrilldown } from "./slides/drilldownContext";

function LifecycleHostFixture() {
  const lifecycle = useSlideLifecycle();

  return (
    <button
      type="button"
      data-testid={`host-lifecycle-${lifecycle.slideId}-${lifecycle.scene}`}
      data-active={lifecycle.isActive ? "true" : "false"}
      data-reason={lifecycle.reason}
    >
      {lifecycle.slideId} {lifecycle.scene}
    </button>
  );
}

function LifecycleDrillTrigger() {
  const { startRun } = useDrilldown();

  return (
    <button type="button" onClick={() => startRun(["drill-detail"])}>
      Open lifecycle drill
    </button>
  );
}

const lifecycleHostDeck: Deck = {
  id: "lifecycle-host",
  title: "Lifecycle host",
  slides: [
    {
      id: "lifecycle-a",
      x: 0,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: <LifecycleHostFixture />,
    },
    {
      id: "lifecycle-b",
      x: 1200,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: <LifecycleHostFixture />,
    },
  ],
  viewportTargets: [
    { id: "lifecycle-a", x: 480, y: 270, scale: 1 },
    { id: "lifecycle-b", x: 1680, y: 270, scale: 1 },
  ],
  slideRoute: ["lifecycle-a", "lifecycle-b"],
};

const lifecycleDrillDeck: Deck = {
  id: "lifecycle-drill",
  title: "Lifecycle drill",
  slides: [
    {
      id: "drill-diagram",
      x: 0,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: <LifecycleDrillTrigger />,
    },
    {
      id: "drill-detail",
      x: 1200,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: "Drill detail",
    },
  ],
  viewportTargets: [
    { id: "drill-diagram", x: 480, y: 270, scale: 1 },
    { id: "drill-detail", x: 1680, y: 270, scale: 1 },
  ],
  slideRoute: ["drill-diagram", "drill-detail"],
};

// Every canvas-scene boot lands its decks on the grid arrangement (P2/F3) —
// addressless, an addressed slide/frame, all of them — so a deck's on-screen
// position is always its grid cell, never the authored column stack. Derived
// from the live registry so a registered-deck change can't silently desync
// this from production math, and the column count comes from the same
// `gridColumnsForDeckCount` `arrangeDecksOnCanvas` uses rather than a
// re-derived copy that a column-rule change could leave stale.
function deckGridPosition(deckId: string) {
  const decks = getRegisteredDecks();
  const index = decks.findIndex((deck) => deck.id === deckId);
  const columns = gridColumnsForDeckCount(decks.length);

  return {
    x: (index % columns) * DECK_GRID_STRIDE.x,
    y: Math.floor(index / columns) * DECK_GRID_STRIDE.y,
  };
}

function totalRegisteredSlideCount() {
  return getRegisteredDecks().reduce((sum, deck) => sum + deck.slides.length, 0);
}

const writeBackMocks = vi.hoisted(() => ({
  initWriteBack: vi.fn(async (): Promise<boolean> => false),
  isWriteBackConnected: vi.fn((): boolean => false),
  persistDeckLayout: vi.fn(),
  getWriteBackStatus: vi.fn((): "off" | "on" | "error" => "off"),
  subscribeWriteBackStatus: vi.fn(() => () => {}),
}));

vi.mock("./persistence/deckWriteBack", () => writeBackMocks);

// The dev export service is absent under the default mock, so the "Export deck…"
// command stays out of the palette unless a test opts it in.
const exportClientMocks = vi.hoisted(() => ({
  fetchExportStatus: vi.fn(async () => ({
    available: false,
    toolsAvailable: false,
    settings: null,
  })),
  saveExportSettings: vi.fn(async () => true),
  requestTranscode: vi.fn(async () => ({ toolsAvailable: false, items: [] })),
  runExport: vi.fn(async () => ({ artifactPath: "", artifactBytes: 0 })),
}));

vi.mock("./persistence/exportClient", () => exportClientMocks);

// The scaffold endpoint is absent under the default mock — a static host —
// so N keeps minting the ephemeral in-memory slide instead of opening the
// Create surface.
const scaffoldClientMocks = vi.hoisted(() => ({
  initScaffold: vi.fn(async (): Promise<boolean> => false),
  isScaffoldAvailable: vi.fn((): boolean => false),
  requestScaffold: vi.fn(),
  resetScaffoldForTests: vi.fn(),
  SCAFFOLD_ENDPOINT: "/__shuttle/scaffold",
}));

vi.mock("./persistence/scaffoldClient", () => scaffoldClientMocks);

const deleteClientMocks = vi.hoisted(() => ({
  initDelete: vi.fn(async (): Promise<boolean> => false),
  isDeleteAvailable: vi.fn((): boolean => false),
  requestDeletePlan: vi.fn(),
  executeDelete: vi.fn(),
  resetDeleteForTests: vi.fn(),
  DELETE_ENDPOINT: "/__shuttle/delete",
}));

vi.mock("./persistence/deleteClient", () => deleteClientMocks);

function readTransformDelta(before: string, after: string) {
  const read = (transform: string) => {
    const match = transform.match(/translate3d\((-?[\d.]+)px, (-?[\d.]+)px/);

    return { x: Number(match?.[1]), y: Number(match?.[2]) };
  };
  const start = read(before);
  const end = read(after);

  return { x: end.x - start.x, y: end.y - start.y };
}

// The readout now lives behind the right-edge drawer (R toggles it, one
// surface open at a time) instead of always-on chrome, so every assertion
// against it must open the drawer first.
function openReadout() {
  fireEvent.keyDown(window, { key: "m" });
  return screen.getByTestId("canvas-state-readout");
}

// The drawer (and the rest of the rail chrome) unmounts while a slide is
// presented, so viewport assertions in that state read the canvas plane's
// own transform instead — rounded the same way the readout used to display it.
function readCanvasPlane() {
  const transform =
    (document.querySelector(".canvas-plane") as HTMLElement | null)?.style.transform ?? "";
  const match = transform.match(/translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0\) scale\((-?[\d.]+)\)/);

  return {
    x: Math.round(Number(match?.[1])),
    y: Math.round(Number(match?.[2])),
    scale: Math.round(Number(match?.[3]) * 100) / 100,
  };
}

describe("App canvas-native controls", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    // Each test boots from a clean slate — no persisted chrome layout, theme,
    // or preference leaking in from a prior test.
    window.localStorage.clear();
    // Run the suite under reduced motion so viewport flights land in one step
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
    writeBackMocks.initWriteBack.mockResolvedValue(false);
    writeBackMocks.isWriteBackConnected.mockReturnValue(false);
    writeBackMocks.getWriteBackStatus.mockReturnValue("off");
    writeBackMocks.persistDeckLayout.mockClear();
    writeBackMocks.initWriteBack.mockClear();
    exportClientMocks.fetchExportStatus.mockResolvedValue({
      available: false,
      toolsAvailable: false,
      settings: null,
    });
    exportClientMocks.fetchExportStatus.mockClear();
    scaffoldClientMocks.initScaffold.mockResolvedValue(false);
    scaffoldClientMocks.initScaffold.mockClear();
    scaffoldClientMocks.requestScaffold.mockClear();
    deleteClientMocks.initDelete.mockResolvedValue(false);
    deleteClientMocks.initDelete.mockClear();
    deleteClientMocks.requestDeletePlan.mockClear();
    deleteClientMocks.executeDelete.mockClear();
  });

  afterEach(() => vi.restoreAllMocks());

  it("opens every registered deck as a reviewable collapsed stack on the canvas scene", () => {
    render(<App />);

    const readout = openReadout();

    expect(readout).toHaveTextContent("canvas-scene");
    expect(readout).toHaveTextContent("Layoutstack");
    expect(readout).toHaveTextContent("Active deckDrawn Overviewdrawn-overview");
    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
    expect(readout).toHaveTextContent("Slides1/1");
    expect(document.querySelector(".canvas-deck-label")).toBeNull();
    // The addressless boot lands on the grid arrangement (P2), not the
    // authored column stack, so each collapsed deck sits at its grid cell.
    const freightGrid = deckGridPosition("freight");
    const spectraGrid = deckGridPosition("spectra");
    expect(screen.getByTestId("slide-node-freight-doctrine")).toHaveStyle({
      transform: `translate3d(${freightGrid.x}px, ${freightGrid.y}px, 0)`,
    });
    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveStyle({
      transform: `translate3d(${spectraGrid.x}px, ${spectraGrid.y}px, 0)`,
    });
    expect(screen.getByTestId("slide-node-drawn-overview-diagram")).toHaveAttribute(
      "data-deck-active",
      "true",
    );
    expect(screen.getByTestId("slide-node-drawn-overview-diagram")).toHaveAttribute(
      "data-deck-layout",
      "stack",
    );
    expect(screen.getByRole("region", { name: "freight-doctrine" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "spectra-bounce" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "freight-reel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Registered decks" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("slide-node-spectra-bounce"));

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
    expect(screen.getByTestId("slide-node-spectra-plasma")).toHaveStyle({
      transform: `translate3d(${spectraGrid.x + 1280}px, ${spectraGrid.y}px, 0)`,
    });
    expect(readout).toHaveTextContent("Active deckSpectraspectra");
    expect(readout).toHaveTextContent("Slides1/3");
  });

  it("keeps the default Drawn Overview selection independent from the global overview camera", () => {
    render(<App />);

    const planeTransform =
      (document.querySelector(".canvas-plane") as HTMLElement).style.transform.match(
        /translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0\) scale\((-?[\d.]+)\)/,
      );
    const plane = {
      x: Number(planeTransform?.[1]),
      y: Number(planeTransform?.[2]),
      scale: Number(planeTransform?.[3]),
    };
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(".slide-node"));
    const rects = nodes.map((node) => {
      const transform = node.style.transform.match(
        /translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0\)/,
      );

      return {
        x: Number(transform?.[1]),
        y: Number(transform?.[2]),
        width: Number.parseFloat(node.style.width),
        height: Number.parseFloat(node.style.height),
      };
    });
    const bounds = {
      minX: Math.min(...rects.map((rect) => rect.x)),
      minY: Math.min(...rects.map((rect) => rect.y)),
      maxX: Math.max(...rects.map((rect) => rect.x + rect.width)),
      maxY: Math.max(...rects.map((rect) => rect.y + rect.height)),
    };
    const cameraWorldCenter = {
      x: (window.innerWidth / 2 - plane.x) / plane.scale,
      y: ((window.innerHeight - 200) / 2 - plane.y) / plane.scale,
    };

    expect(screen.getByTestId("slide-node-drawn-overview-diagram")).toHaveAttribute(
      "data-deck-active",
      "true",
    );
    expect(cameraWorldCenter.x).toBeCloseTo((bounds.minX + bounds.maxX) / 2, -1);
    expect(cameraWorldCenter.y).toBeCloseTo((bounds.minY + bounds.maxY) / 2, -1);
  });

  it("resets arrangement, selection, and camera to the same global overview contract", () => {
    render(<App />);

    const initialViewport = readCanvasPlane();
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    fireEvent.keyDown(window, { key: "2" });

    expect(screen.getByTestId("slide-node-spectra-bounce")).not.toHaveStyle({
      transform: `translate3d(${deckGridPosition("spectra").x}px, ${deckGridPosition("spectra").y}px, 0)`,
    });

    fireEvent.keyDown(window, { key: "0" });

    expect(screen.getByTestId("slide-node-drawn-overview-diagram")).toHaveAttribute(
      "data-deck-active",
      "true",
    );
    expect(screen.getByTestId("slide-node-drawn-overview-diagram")).toHaveAttribute(
      "data-deck-layout",
      "stack",
    );
    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveStyle({
      transform: `translate3d(${deckGridPosition("spectra").x}px, ${deckGridPosition("spectra").y}px, 0)`,
    });
    expect(readCanvasPlane()).toEqual(initialViewport);
  });

  it("focuses the active slide on the canvas without entering presentation", () => {
    render(<App />);

    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    const activeNode = screen.getByTestId("slide-node-clockwork-title");

    expect(activeNode).toHaveAttribute("data-active", "true");
    expect(readCanvasPlane().scale).not.toBeGreaterThan(0.8);

    fireEvent.keyDown(window, { key: "[" });

    const width = Number.parseFloat(activeNode.style.width);
    const height = Number.parseFloat(activeNode.style.height);
    const fit =
      Math.round(
        Math.min(
          (window.innerWidth - 128) / width,
          (window.innerHeight - 200 - 128) / height,
        ) * 100,
      ) / 100;

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(activeNode).toHaveAttribute("data-active", "true");
    expect(readCanvasPlane().scale).toBeCloseTo(fit, 2);
  });

  it("expands a spatial neighbor when an arrow leaves the collapsed diagram deck", () => {
    render(<App />);

    const readout = openReadout();
    const diagram = screen.getByTestId("slide-node-drawn-overview-diagram");
    expect(diagram).toHaveAttribute("data-active", "true");
    expect(diagram).toHaveAttribute("data-deck-layout", "stack");

    fireEvent.keyDown(window, { key: "ArrowLeft" });

    // Moving left enters Clockwork at its near edge (the last routed slide)
    // and expands it immediately; no extra E gesture is needed to discover
    // the route the arrow just selected.
    expect(readout).toHaveTextContent("Slideclockwork-epicycles");
    expect(screen.getByTestId("slide-node-clockwork-epicycles")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
  });

  it("expands a collapsed multi-slide deck when an arrow advances its route", () => {
    render(<App />);

    const readout = openReadout();
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slideclockwork-train");

    fireEvent.keyDown(window, { key: "e" });
    expect(screen.getByTestId("slide-node-clockwork-train")).toHaveAttribute(
      "data-deck-layout",
      "stack",
    );

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("Slideclockwork-linkage");
    expect(screen.getByTestId("slide-node-clockwork-linkage")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
  });

  it("clamps arrow navigation at the expanded deck's route end (no wrap)", async () => {
    render(<App />);

    const readout = openReadout();
    fireEvent.click(screen.getByTestId("slide-node-spectra-bounce"));

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidespectra-plasma");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidespectra-life");

    // Spectra sits in the grid boot's rightmost column (P2), so no deck lies
    // to its right either — the route end clamps here instead of cycling
    // back to the first slide.
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidespectra-life");
    expect(readout).toHaveTextContent("Active deckSpectraspectra");
    expect(readout).toHaveTextContent("Slides3/3");
    await waitFor(() => {
      expect(window.location.search).not.toContain("deck=");
      expect(window.location.search).toContain("slide=spectra-life");
    });
  });

  it("continues the grid's top row from Clockwork through Drawn Overview to Spectra", () => {
    render(<App />);

    const readout = openReadout();
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));

    for (const slideId of [
      "clockwork-train",
      "clockwork-linkage",
      "clockwork-escapement",
      "clockwork-epicycles",
    ]) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
      expect(readout).toHaveTextContent(`Slide${slideId}`);
    }

    // Crossing the route end follows the stable grid cell to the right.
    // Expanded Clockwork's temporary wide centroid must not redirect this to
    // Freight on the second row.
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
    expect(readout).toHaveTextContent("Active deckDrawn Overviewdrawn-overview");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidespectra-bounce");
    expect(readout).toHaveTextContent("Active deckSpectraspectra");
  });

  it("establishes a cross-deck layout glide before the camera's first frame", () => {
    render(<App />);

    const readout = openReadout();
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));

    for (let index = 0; index < 4; index += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    expect(readout).toHaveTextContent("Slideclockwork-epicycles");

    const drawnOverview = screen.getByTestId("slide-node-drawn-overview-diagram");
    const pushedTransform = drawnOverview.style.transform;
    const animationFrames: FrameRequestCallback[] = [];

    // Earlier steps use the suite's reduced-motion seam and land
    // synchronously. Turn full motion on only for the route-end hop, then
    // control the shared paint boundary for the coupled camera/layout glide.
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        }) as unknown as MediaQueryList,
    );
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      animationFrames.push(callback);
      return animationFrames.length;
    });

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
    expect(drawnOverview.style.transform).toBe(pushedTransform);
    expect(animationFrames).toHaveLength(1);

    // The coordinator callback establishes the card layout and then queues the
    // camera's t=0 callback. CSS gets the intervening paint to register its
    // transition, so the camera cannot paint a wrong-way frame on its own.
    act(() => animationFrames[0](100));
    expect(drawnOverview.style.transform).not.toBe(pushedTransform);
    expect(animationFrames.length).toBeGreaterThan(1);

    // Slide content can own independent animation frames; focus queues the
    // camera after the flushed layout, so its callback is the newest one.
    const cameraFrame = animationFrames.at(-1);
    expect(cameraFrame).toBeDefined();
    act(() => cameraFrame?.(116));
  });

  it("expands a deck with the camera on the card glide's clock", () => {
    render(<App />);

    const lead = screen.getByTestId("slide-node-clockwork-title");
    const buried = screen.getByTestId("slide-node-clockwork-epicycles");
    const plane = document.querySelector<HTMLElement>(".canvas-plane");
    const stackedTransform = buried.style.transform;
    let animationFrames: FrameRequestCallback[] = [];

    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        }) as unknown as MediaQueryList,
    );
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      animationFrames.push(callback),
    );
    const tick = (now: number) => {
      const batch = animationFrames;
      animationFrames = [];
      act(() => {
        for (const callback of batch) callback(now);
      });
      return plane?.style.transform;
    };

    fireEvent.pointerMove(lead);
    fireEvent.keyDown(window, { key: "e" });

    // The row must not open before the camera is ready to follow it.
    expect(buried.style.transform).toBe(stackedTransform);
    tick(100);
    expect(buried.style.transform).not.toBe(stackedTransform);

    const glideMs = parseFloat(tokens.motion.glideDuration);
    const flightMs = parseFloat(tokens.motion.flightDuration);
    const start = tick(116);
    const atFlightEnd = tick(116 + flightMs);
    const settled = tick(116 + glideMs);

    expect(atFlightEnd).not.toBe(start);
    expect(atFlightEnd).not.toBe(settled);
    expect(tick(116 + glideMs * 2)).toBe(settled);
  });

  it("transfers lifecycle, inertness, gesture ownership, and focus across presentation", () => {
    render(<App deck={lifecycleHostDeck} />);

    const canvas = screen.getByRole("region", { name: "Infinite canvas" });
    const canvasOwner = screen.getByTestId("host-lifecycle-lifecycle-a-canvas");
    const canvasPlane = document.querySelector<HTMLElement>(".canvas-plane");

    expect(canvasOwner).toHaveAttribute("data-active", "true");
    expect(canvasOwner).toHaveAttribute("data-reason", "canvas-foreground");
    canvasOwner.focus();

    fireEvent.keyDown(window, { key: "f" });

    const presentation = screen.getByRole("region", { name: "Presentation scene" });
    const coveredTransform = canvasPlane?.style.transform;

    expect(presentation).toHaveAttribute("data-slide-id", "lifecycle-a");
    expect(presentation).toHaveFocus();
    expect(canvas).toHaveAttribute("inert");
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvasOwner).toHaveAttribute("data-active", "false");
    expect(canvasOwner).toHaveAttribute("data-reason", "canvas-covered");
    expect(screen.getByTestId("host-lifecycle-lifecycle-a-presentation")).toHaveAttribute(
      "data-active",
      "true",
    );

    // jsdom does not implement inert event suppression, so dispatch directly
    // at the covered canvas to prove its own entry points are mutation-safe.
    fireEvent.wheel(canvas, { deltaY: -120, clientX: 300, clientY: 200 });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 260, clientY: 240 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 260, clientY: 240 });
    fireEvent.click(screen.getByTestId("slide-node-lifecycle-b"));

    expect(canvasPlane?.style.transform).toBe(coveredTransform);
    expect(presentation).toHaveAttribute("data-slide-id", "lifecycle-a");

    const outgoingContent = screen.getByTestId(
      "host-lifecycle-lifecycle-a-presentation",
    );
    outgoingContent.focus();
    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(presentation).toHaveAttribute("data-slide-id", "lifecycle-b");
    expect(screen.queryByTestId("host-lifecycle-lifecycle-a-presentation"))
      .not.toBeInTheDocument();
    expect(presentation).toHaveFocus();
    expect(screen.getByTestId("host-lifecycle-lifecycle-b-presentation")).toHaveAttribute(
      "data-reason",
      "presentation-foreground",
    );

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(canvas).not.toHaveAttribute("inert");
    expect(canvas).not.toHaveAttribute("aria-hidden");
    expect(canvasOwner).toHaveAttribute("data-active", "true");
    expect(canvasOwner).toHaveAttribute("data-reason", "canvas-foreground");
    expect(canvasOwner).toHaveFocus();
  });

  it("returns a card-started drill to its canvas origin and restores origin focus", () => {
    render(<App deck={lifecycleDrillDeck} />);

    fireEvent.click(screen.getByRole("button", { name: "Open lifecycle drill" }));

    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "drill-detail",
    );
    expect(document.querySelector(".canvas-shell")).toHaveAttribute("inert");

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(document.querySelector(".canvas-shell")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("slide-node-drill-diagram")).toHaveFocus();
  });

  it("returns a presentation-started drill to its presented origin before exiting", () => {
    render(<App deck={lifecycleDrillDeck} />);

    fireEvent.keyDown(window, { key: "f" });
    const diagramScene = screen.getByTestId("presentation-scene");

    expect(diagramScene).toHaveAttribute("data-slide-id", "drill-diagram");
    fireEvent.click(
      within(diagramScene).getByRole("button", { name: "Open lifecycle drill" }),
    );
    expect(diagramScene).toHaveAttribute("data-slide-id", "drill-detail");

    fireEvent.keyDown(window, { key: "Escape" });

    expect(diagramScene).toHaveAttribute("data-slide-id", "drill-diagram");
    expect(document.querySelector(".canvas-shell")).toHaveAttribute("inert");
    expect(diagramScene).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(document.querySelector(".canvas-shell")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("slide-node-drill-diagram")).toHaveFocus();
  });

  it("keeps presentation navigation on the same physical grid sequence", () => {
    render(<App />);

    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "clockwork-title",
    );

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "clockwork-train",
    );
    for (let index = 0; index < 3; index += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "clockwork-epicycles",
    );

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "drawn-overview-diagram",
    );

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute(
      "data-slide-id",
      "spectra-bounce",
    );
  });

  it("uses the physical axis of column and row deck arrangements", () => {
    render(<App />);

    const readout = openReadout();

    // Column: vertical arrows cross decks; there is no horizontal neighbor.
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(readout).toHaveTextContent("Slideclockwork-title");

    // Row: horizontal arrows cross decks; there is no vertical neighbor.
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.click(screen.getByTestId("slide-node-clockwork-title"));
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(readout).toHaveTextContent("Slideclockwork-title");

    for (let index = 0; index < 5; index += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    expect(readout).toHaveTextContent("Slidedrawn-overview-diagram");
  });

  it("expands the pointer-focused deck without merging routes", () => {
    render(<App />);

    const readout = openReadout();
    const spectra = screen.getByTestId("slide-node-spectra-bounce");

    // Pointer activation seats the keyboard cursor on the spectra deck; E
    // then expands the focused deck (hover alone no longer targets expansion).
    fireEvent.pointerDown(spectra, { pointerId: 1, clientX: 200, clientY: 600 });

    expect(readout).toHaveTextContent("Active deckSpectraspectra");
    expect(readout).toHaveTextContent("Slides1/3");

    fireEvent.keyDown(window, { key: "e" });

    expect(screen.getByTestId("slide-node-freight-doctrine")).toHaveAttribute(
      "data-deck-layout",
      "stack",
    );
    expect(spectra).toHaveAttribute("data-deck-layout", "unstacked");
    // Rowed out from its grid cell (P2's addressless boot), not the authored
    // column position: the 1280px stride is the row layout's own (deckLayout's
    // DECK_ROW_GAP-based math), added to spectra's grid-cell anchor.
    const spectraGrid = deckGridPosition("spectra");
    expect(screen.getByTestId("slide-node-spectra-plasma")).toHaveStyle({
      transform: `translate3d(${spectraGrid.x + 1280}px, ${spectraGrid.y}px, 0)`,
    });
    expect(
      [...document.querySelectorAll(".route-graph-edge")].map(
        (edge) => `${edge.getAttribute("data-edge-from")}->${edge.getAttribute("data-edge-to")}`,
      ),
    ).toEqual(["spectra-bounce->spectra-plasma", "spectra-plasma->spectra-life"]);
  });

  it("drags a collapsed deck as one object", () => {
    render(<App />);

    const tempo = screen.getByTestId("slide-node-spectra-bounce");
    const voice = screen.getByTestId("slide-node-spectra-plasma");
    const bystander = screen.getByTestId("slide-node-freight-doctrine");
    const beforeTempo = tempo.style.transform;
    const beforeVoice = voice.style.transform;
    const beforeBystander = bystander.style.transform;

    fireEvent.pointerDown(tempo, { pointerId: 1, clientX: 300, clientY: 500 });
    fireEvent.pointerMove(tempo, { pointerId: 1, clientX: 420, clientY: 620 });

    expect(tempo).toHaveAttribute("data-stack-lead", "true");
    expect(tempo).toBeVisible();
    expect(voice).toHaveAttribute("data-stack-lead", "false");
    expect(screen.getByRole("region", { name: "spectra-bounce" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "spectra-plasma" })).not.toBeInTheDocument();
    expect(readTransformDelta(beforeTempo, tempo.style.transform)).toEqual(
      readTransformDelta(beforeVoice, voice.style.transform),
    );

    fireEvent.pointerUp(tempo, { pointerId: 1, clientX: 420, clientY: 620 });

    expect(tempo.style.transform).not.toBe(beforeTempo);
    expect(voice.style.transform).not.toBe(beforeVoice);
    expect(bystander.style.transform).toBe(beforeBystander);
    expect(readTransformDelta(beforeTempo, tempo.style.transform)).toEqual(
      readTransformDelta(beforeVoice, voice.style.transform),
    );
  });

  it("opens the command index from the COMMAND tab and C hotkey", () => {
    render(<App deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "c" });
    expect(screen.getByRole("dialog", { name: "Command index" })).toHaveTextContent(
      "Create slide",
    );

    fireEvent.keyDown(window, { key: "c" });
    expect(screen.queryByRole("dialog", { name: "Command index" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "C" });
    expect(screen.getByRole("dialog", { name: "Command index" })).toHaveTextContent(
      "Toggle presentation scene",
    );
    expect(screen.getByRole("dialog", { name: "Command index" })).not.toHaveTextContent(
      "Set motion",
    );
  });

  it("carries the graduated settings rows: motion, auto save, and movable chrome", () => {
    render(<App deck={fixtureDeck} />);

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const drawer = screen.getByRole("dialog", { name: "Settings" });
    expect(within(drawer).getByRole("checkbox", { name: "Reduce motion" })).toBeInTheDocument();
    // Auto save is a DEV-folded placeholder, not shipped drawer contract — no assertion.
    expect(within(drawer).getByRole("checkbox", { name: "Movable chrome" })).toBeChecked();
    // Dark mode moved out with the graduation — theme lives on the cluster.
    expect(within(drawer).queryByRole("checkbox", { name: "Dark mode" })).not.toBeInTheDocument();
  });

  it("removes every drag grip when Movable chrome is unchecked", () => {
    render(<App deck={fixtureDeck} />);

    expect(document.querySelectorAll(".chr-grip").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Movable chrome" }));
    expect(document.querySelectorAll(".chr-grip").length).toBe(0);

    fireEvent.click(screen.getByRole("checkbox", { name: "Movable chrome" }));
    expect(document.querySelectorAll(".chr-grip").length).toBeGreaterThan(0);
  });

  it("restores the default chrome arrangement from the Settings reset", () => {
    // Seed a stored layout with the cluster dragged off to a lone top rail (the
    // rest intact, so Settings is still reachable) — the recovery case.
    window.localStorage.setItem(
      "shuttle.chromeLayout",
      JSON.stringify({
        rails: [
          { id: "bottom-bank", edge: "bottom", mode: "bank", offset: null, itemIds: ["settings", "command", "export"] },
          { id: "right-rail", edge: "right", mode: "bank", offset: null, itemIds: ["map", "search"] },
          { id: "dock-top-cluster", edge: "top", mode: "bank", offset: 0.5, itemIds: ["cluster", "arrange"] },
        ],
      }),
    );
    render(<App deck={fixtureDeck} />);

    // The stored layout is honored: cluster is off on the stray top rail.
    expect(
      document.querySelector('[data-rail-id="dock-top-cluster"] [data-chrome-item="cluster"]'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset chrome layout" }));

    // Default restored: the stray rail is gone, the cluster is back on the
    // default bottom strip, storage cleared.
    expect(document.querySelector('[data-rail-id="dock-top-cluster"]')).toBeNull();
    expect(document.querySelector('[data-rail-id="bottom-strip"] [data-chrome-item="cluster"]')).toBeInTheDocument();
    expect(window.localStorage.getItem("shuttle.chromeLayout")).toBeNull();
  });

  it("installs the dev automation probe with a working census and address lookup", async () => {
    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(window.__shuttle).toBeDefined());

    expect(window.__shuttle!.addressFor("custom")).toBe("?slide=custom");

    const census = window.__shuttle!.census();
    expect(census.mountedSlideIds).toContain(census.activeSlideId);
  });

  it("keeps the export command out of the palette when the dev service is absent", async () => {
    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(exportClientMocks.fetchExportStatus).toHaveBeenCalled());

    fireEvent.keyDown(window, { key: "c" });

    expect(screen.getByRole("dialog", { name: "Command index" })).not.toHaveTextContent(
      "Export deck",
    );
  });

  it("offers the export command once the dev export service answers the probe", async () => {
    exportClientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: true,
      settings: null,
    });

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(exportClientMocks.fetchExportStatus).toHaveBeenCalled());

    fireEvent.keyDown(window, { key: "c" });

    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Command index" })).toHaveTextContent(
        "Export deck",
      ),
    );
  });

  it("offers the delete command once the dev delete endpoint answers", async () => {
    deleteClientMocks.initDelete.mockResolvedValue(true);

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(deleteClientMocks.initDelete).toHaveBeenCalled());

    fireEvent.keyDown(window, { key: "c" });

    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Command index" })).toHaveTextContent(
        "Delete selected content",
      ),
    );
  });

  it("requests a delete plan for the active slide from the Delete hotkey", async () => {
    deleteClientMocks.initDelete.mockResolvedValue(true);
    deleteClientMocks.requestDeletePlan.mockResolvedValue({
      target: { kind: "slide", deckId: "fixture", slideId: "origin" },
      title: "origin",
      summary: "Delete user-authored slide.",
      deletePaths: ["fixture/slides/Origin.tsx"],
      writePaths: ["fixture/index.ts"],
      warnings: [],
      nextAddress: "?slide=annotation",
    });

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(deleteClientMocks.initDelete).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "Delete" });

    await screen.findByRole("dialog", { name: "Confirm delete" });
    expect(deleteClientMocks.requestDeletePlan).toHaveBeenCalledWith({
      kind: "slide",
      deckId: "fixture",
      slideId: "origin",
    });
  });

  it("requests deck deletion when the active slide is the deck's only slide", async () => {
    deleteClientMocks.initDelete.mockResolvedValue(true);
    deleteClientMocks.requestDeletePlan.mockResolvedValue({
      target: { kind: "deck", deckId: "fixture" },
      title: "Fixture",
      summary: "Delete user-authored deck.",
      deletePaths: ["fixture/"],
      writePaths: [],
      warnings: [],
      nextAddress: "?",
    });

    render(<App deck={{ ...fixtureDeck, slides: [fixtureDeck.slides[0]], slideRoute: ["origin"] }} />);

    await waitFor(() => expect(deleteClientMocks.initDelete).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "Delete" });

    await screen.findByRole("dialog", { name: "Confirm delete" });
    expect(deleteClientMocks.requestDeletePlan).toHaveBeenCalledWith({
      kind: "deck",
      deckId: "fixture",
    });
  });

  it("exposes delete through the readout drawer when the endpoint is available", async () => {
    deleteClientMocks.initDelete.mockResolvedValue(true);
    deleteClientMocks.requestDeletePlan.mockResolvedValue({
      target: { kind: "slide", deckId: "fixture", slideId: "origin" },
      title: "origin",
      summary: "Delete user-authored slide.",
      deletePaths: [],
      writePaths: ["fixture/index.ts"],
      warnings: [],
      nextAddress: "?slide=annotation",
    });

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(deleteClientMocks.initDelete).toHaveBeenCalled());
    const readout = openReadout();
    fireEvent.click(within(readout).getByRole("button", { name: "Delete slide" }));

    await screen.findByRole("dialog", { name: "Confirm delete" });
    expect(deleteClientMocks.requestDeletePlan).toHaveBeenCalledWith({
      kind: "slide",
      deckId: "fixture",
      slideId: "origin",
    });
  });

  it("summons the Export Palette with X from the canvas scene once the service answers", async () => {
    exportClientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: true,
      settings: null,
    });

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(exportClientMocks.fetchExportStatus).toHaveBeenCalled());

    // Bare X opens the Export Palette over the canvas scene once the probe's
    // availability has settled (retry absorbs the async state flush).
    await waitFor(() => {
      fireEvent.keyDown(window, { key: "X" });
      expect(screen.getByRole("dialog", { name: "Export palette" })).toBeInTheDocument();
    });
  });

  it("exits the presentation scene and opens the Export drawer on X", async () => {
    exportClientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: true,
      settings: null,
    });

    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(exportClientMocks.fetchExportStatus).toHaveBeenCalled());

    // Enter the presentation scene, then press X.
    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("presentation-scene")).toBeInTheDocument();

    await waitFor(() => {
      fireEvent.keyDown(window, { key: "x" });
      expect(screen.getByRole("dialog", { name: "Export palette" })).toBeInTheDocument();
    });
    // Export lives on the bottom rail (canvas scene), so X leaves presentation.
    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
  });

  it("ignores the X summon while the dev export service is absent", async () => {
    render(<App deck={fixtureDeck} />);

    await waitFor(() => expect(exportClientMocks.fetchExportStatus).toHaveBeenCalled());

    fireEvent.keyDown(window, { key: "x" });

    expect(screen.queryByRole("dialog", { name: "Export palette" })).not.toBeInTheDocument();
  });

  it("opens the Settings drawer on T", () => {
    render(<App deck={fixtureDeck} />);

    // The keymap resolving T to surface.settings is not enough on its own —
    // an unhandled command id still swallows the keystroke, so assert the
    // drawer's own content, not the binding.
    fireEvent.keyDown(window, { key: "t" });
    expect(screen.getByLabelText("Reduce motion")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "T" });
    expect(screen.queryByLabelText("Reduce motion")).not.toBeInTheDocument();
  });

  it("mints the ephemeral slide on N while the scaffold endpoint is absent", async () => {
    render(<App deck={fixtureDeck} />);
    await waitFor(() => expect(scaffoldClientMocks.initScaffold).toHaveBeenCalled());

    await act(async () => {
      fireEvent.keyDown(window, { key: "n" });
    });

    // No form, no stamp — the static-host path is exactly today's behavior.
    // (The surface is lazy, so the act() above gives a mount its chance.)
    expect(screen.queryByRole("region", { name: "Create" })).not.toBeInTheDocument();
    expect(scaffoldClientMocks.requestScaffold).not.toHaveBeenCalled();

    const createdNode = document.querySelector<HTMLElement>('[data-testid^="slide-node-slide-"]');
    expect(createdNode?.getAttribute("data-slide-id")).toMatch(/^slide-[0-9a-f]{8}-/);
  });

  it("opens the Create surface on N once the scaffold endpoint answers", async () => {
    scaffoldClientMocks.initScaffold.mockResolvedValue(true);
    render(<App deck={fixtureDeck} />);
    // Let the mount probe's resolution land in state before N is pressed.
    await act(async () => {
      await scaffoldClientMocks.initScaffold.mock.results[0]?.value;
    });

    await act(async () => {
      fireEvent.keyDown(window, { key: "n" });
    });

    // The surface is a DEV-folded lazy chunk, so its mount is async.
    const surface = await screen.findByRole("region", { name: "Create" });
    // The active source deck is the stamp target; no ephemeral slide is minted.
    expect(surface).toHaveTextContent("New slide in fixture");
    expect(document.querySelector('[data-testid^="slide-node-slide-"]')).toBeNull();
  });

  it("creates a new deck from empty canvas even while another deck is expanded", async () => {
    scaffoldClientMocks.initScaffold.mockResolvedValue(true);
    render(<App />);

    await act(async () => {
      await scaffoldClientMocks.initScaffold.mock.results[0]?.value;
    });

    fireEvent.keyDown(window, { key: "e" });
    fireEvent.pointerMove(screen.getByRole("region", { name: "Infinite canvas" }), {
      pointerId: 1,
      clientX: 24,
      clientY: 24,
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: "n" });
    });

    expect(await screen.findByRole("region", { name: "Create" })).toHaveTextContent("New deck");
  });

  it("targets a hovered deck for slide creation instead of the expanded deck", async () => {
    scaffoldClientMocks.initScaffold.mockResolvedValue(true);
    render(<App />);

    await act(async () => {
      await scaffoldClientMocks.initScaffold.mock.results[0]?.value;
    });

    fireEvent.keyDown(window, { key: "e" });
    fireEvent.pointerMove(screen.getByTestId("slide-node-clockwork-title"), {
      pointerId: 1,
      clientX: 320,
      clientY: 180,
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: "n" });
    });

    expect(await screen.findByRole("region", { name: "Create" })).toHaveTextContent(
      "New slide in clockwork",
    );
  });

  it("creates, presents, restores, and searches back through visible controls", () => {
    render(<App deck={fixtureDeck} />);

    let readout = openReadout();
    expect(readout).toHaveTextContent("fixture");
    expect(readout).toHaveTextContent("origin");

    // N creates an empty slide immediately — no dialog, no text prompt — and
    // dismisses the open drawer along with any other surface.
    fireEvent.keyDown(window, { key: "n" });

    const createdNode = document.querySelector<HTMLElement>('[data-testid^="slide-node-slide-"]');
    const createdId = createdNode?.getAttribute("data-slide-id") ?? "";

    expect(createdId).toMatch(/^slide-[0-9a-f]{8}-/);

    readout = openReadout();
    expect(readout).toHaveTextContent(createdId);
    expect(readout).toHaveTextContent("unframed");

    // The rails (and the readout drawer with them) unmount while a slide is
    // presented, so check the presentation scene directly here, then read the
    // drawer again once back on the canvas (it re-mounts on its own since the
    // readout surface is still the active one).
    fireEvent.keyDown(window, { key: "f" });
    const scene = screen.getByTestId("presentation-scene");
    expect(scene).toHaveAttribute("data-slide-id", createdId);

    fireEvent.keyDown(window, { key: "f" });
    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    readout = screen.getByTestId("canvas-state-readout");
    expect(readout).toHaveTextContent("unframed");
    expect(readout).toHaveTextContent("0.9");

    fireEvent.keyDown(window, { key: "s" });
    fireEvent.change(screen.getByLabelText("Search global slides"), {
      target: { value: "origin" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Global slide search" })).getByRole("option", {
        name: /origin/i,
      }),
    );

    readout = openReadout();
    expect(readout).toHaveTextContent("origin");
  });

  it("presents a clicked map card while keeping route navigation aligned with the spatial viewport", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=annotation&frame=annotation-frame-001&layout=free&x=-446&y=162&scale=0.57",
    );
    render(<App deck={fixtureDeck} />);

    // The readout drawer unmounts for as long as a slide is presented (this
    // test never returns to the canvas), so the presented scene, the URL
    // address, and the canvas plane transform stand in for it below.
    fireEvent.click(screen.getByTestId("slide-node-data"), { clientX: 512, clientY: 384 });

    const dataScene = screen.getByTestId("presentation-scene");
    expect(dataScene).toHaveAttribute("data-slide-id", "data");
    expect(
      within(dataScene).getByRole("button", { name: "Swap data" }),
    ).toBeInTheDocument();
    expect(readCanvasPlane().scale).toBe(0.57);
    await waitFor(() => {
      expect(window.location.search).toContain("slide=data");
      expect(window.location.search).toContain("frame=data-frame-001");
    });

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });

    const customScene = screen.getByTestId("presentation-scene");
    expect(customScene).toHaveAttribute("data-slide-id", "custom");
    expect(
      within(customScene).getByText(
        "This placeholder reserves space for expressive bespoke work.",
      ),
    ).toBeInTheDocument();
    expect(readCanvasPlane().scale).toBe(0.57);
    await waitFor(() => {
      expect(window.location.search).toContain("slide=custom");
      expect(window.location.search).toContain("frame=custom-frame-001");
      expect(window.location.search).toContain("view=presentation");
    });

    fireEvent.keyDown(window, { key: "-" });

    expect(screen.getByTestId("presentation-scene")).toHaveAttribute("data-slide-id", "custom");
    expect(readCanvasPlane()).toEqual({ x: -1878, y: 39, scale: 0.5 });
    await waitFor(() => {
      expect(window.location.search).toContain("slide=custom");
      expect(window.location.search).toContain("view=presentation");
      expect(window.location.search).toContain("scale=0.5");
    });
  });

  it("restores a presented view from the canvas address", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=media&frame=media-frame-001&view=presentation&layout=free&x=-2880&y=-46&scale=0.93",
    );
    render(<App deck={fixtureDeck} />);

    const scene = screen.getByTestId("presentation-scene");

    expect(scene).toHaveAttribute("data-slide-id", "media");
    expect(
      within(scene).getByText("Use this space for embedded visuals or live media later on."),
    ).toBeInTheDocument();
    // The readout drawer unmounts while a slide is presented (rails hide with
    // it), so the restored viewport is verified through the canvas plane
    // transform instead of the readout. The frame target wins over the raw
    // x/y in the address, so the plane centers the frame at the given scale.
    expect(readCanvasPlane()).toEqual({ x: -2892, y: -16, scale: 0.93 });
  });

  it("boots straight into the presentation scene from a semantic-only address and Escapes back to the canvas", async () => {
    window.history.replaceState(null, "", "/?view=presentation&slide=custom");
    render(<App deck={fixtureDeck} />);

    // The addressed slide's content mounts in the presentation scene on boot —
    // no coordinates in the address, the semantic target alone carries it.
    await waitFor(() => {
      const scene = screen.getByTestId("presentation-scene");
      expect(scene).toHaveAttribute("data-slide-id", "custom");
      expect(
        within(scene).getByText(
          "This placeholder reserves space for expressive bespoke work.",
        ),
      ).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(window.location.search).toContain("view=presentation");
      expect(window.location.search).toContain("slide=custom");
    });
    expect(screen.getByTestId("presentation-scene")).toHaveFocus();
    expect(document.querySelector(".canvas-shell")).toHaveAttribute("inert");
    expect(document.querySelector(".canvas-shell")).toHaveAttribute("aria-hidden", "true");

    // Escape peels the presentation scene and lands back on the canvas scene.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Infinite canvas" })).toBeInTheDocument();
    await waitFor(() => {
      expect(window.location.search).not.toContain("view=presentation");
    });
  });

  it("slide address beats stale coordinates", async () => {
    window.history.replaceState(null, "", "/?slide=custom&x=99999&y=99999&scale=1");
    render(<App deck={fixtureDeck} />);

    const plane = readCanvasPlane();

    // A raw coordinate restore would park the plane at 99999-magnitude
    // offsets; the semantic slide target wins instead and centers custom.
    expect(plane.scale).toBe(1);
    expect(plane.x).not.toBe(99999);
    expect(plane.y).not.toBe(99999);
    expect(plane.x).toBeLessThan(0);
    await waitFor(() => {
      expect(window.location.search).toContain("slide=custom");
      expect(window.location.search).not.toContain("x=99999");
    });
  });

  it("never pairs a slide-addressed boot with a leftover foreign frame", async () => {
    // The writer emits ?slide=X&layout=... on refresh; if the boot leaves the
    // subject's default frame in place, the rewritten URL pairs X with another
    // deck's frame= — and the NEXT reload teleports there (frame beats slide).
    window.history.replaceState(null, "", "/?slide=custom&layout=stack");
    render(<App deck={fixtureDeck} />);

    await waitFor(() => {
      expect(window.location.search).toContain("slide=custom");
    });
    expect(window.location.search).not.toContain("frame=");
  });

  it("holds the address boot until the window has real size", async () => {
    // Automation panes can mount the app in a 0x0 window; consuming the
    // one-shot there centers into a degenerate viewport. The boot must wait
    // for the first resize and then apply the address at true dimensions.
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;

    window.innerWidth = 0;
    window.innerHeight = 0;
    window.history.replaceState(null, "", "/?x=123&y=456&scale=1");
    render(<App deck={fixtureDeck} />);

    // Unapplied: the coordinate restore has not landed.
    expect(readCanvasPlane().x).not.toBe(123);

    window.innerWidth = originalWidth;
    window.innerHeight = originalHeight;
    fireEvent(window, new Event("resize"));

    await waitFor(() => {
      expect(readCanvasPlane()).toEqual({ x: 123, y: 456, scale: 1 });
    });
  });

  it("a stale slide id degrades to the default boot view", async () => {
    window.history.replaceState(null, "", "/?slide=does-not-exist");
    render(<App deck={fixtureDeck} />);

    expect(screen.getByLabelText("Shuttle app")).toBeInTheDocument();
    await waitFor(() => {
      expect(window.location.search).toContain("slide=origin");
      expect(window.location.search).not.toContain("does-not-exist");
    });
  });

  it("toggles the deck between stack and horizontal unstack without changing scale", () => {
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const originNode = screen.getByTestId("slide-node-origin");
    const annotationNode = screen.getByTestId("slide-node-annotation");

    fireEvent.keyDown(window, { key: "e" });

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

    fireEvent.keyDown(window, { key: "E" });

    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale1");
    expect(originNode).toHaveAttribute("data-deck-layout", "unstacked");
    expect(annotationNode).toHaveStyle({
      width: "960px",
      height: "540px",
      transform: "translate3d(1280px, 0px, 0)",
    });
  });

  it("projects the active slide to the top of the stack and advances stacked slides by stack lead", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=media&frame=media-frame-001&scale=1.54",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const mediaNode = screen.getByTestId("slide-node-media");
    const customNode = screen.getByTestId("slide-node-custom");

    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("Scale1.54");

    fireEvent.keyDown(window, { key: "e" });

    expect(readout).toHaveTextContent("Layoutstack");
    expect(readout).toHaveTextContent("media");
    expect(mediaNode).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
      zIndex: "5",
    });

    const stackedViewportTransform = canvasPlane.style.transform;

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Scale1.54");
    expect(customNode).toHaveStyle({
      transform: "translate3d(0px, 0px, 0)",
      zIndex: "5",
    });
    expect(canvasPlane.style.transform).toBe(stackedViewportTransform);
  });

  it("presents the active stacked slide even when the pointer is over a lower card", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=custom&frame=custom-frame-001&layout=stack&x=64&y=242&scale=1.54",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const canvas = screen.getByRole("region", { name: "Infinite canvas" });

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Layoutstack");

    fireEvent.mouseMove(canvas, { clientX: 1573, clientY: 1104 });
    fireEvent.keyDown(window, { key: "f" });

    // The drawer unmounts while presenting; the presented scene is the
    // visible proof of which slide is active.
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute("data-slide-id", "custom");
    await waitFor(() => {
      expect(window.location.search).toContain("slide=custom");
      expect(window.location.search).toContain("view=presentation");
    });

    fireEvent.keyDown(window, { key: "f" });

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    // The readout surface was never switched away, so the drawer re-mounts
    // on its own once the presentation scene closes.
    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("custom");
    await waitFor(() => expect(window.location.search).toContain("slide=custom"));
  });

  it("maps deck layout and viewport position through the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=media&frame=media-frame-001&layout=stack&x=120&y=-80&scale=1.54",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();

    expect(readout).toHaveTextContent("media");
    expect(readout).toHaveTextContent("media-frame-001");
    expect(readout).toHaveTextContent("Layoutstack");
    // The frame target beats the raw x/y in the address: the stacked deck is
    // centered around media's POST-layout seat at the addressed scale (the
    // stack anchors at the origin, so media's center is (480, 270):
    // x = 512 - 480 * 1.54 = -227, y = 384 - 270 * 1.54 = -32), and the URL
    // re-reports that focused viewport instead of the stale coordinates.
    expect(readout).toHaveTextContent("X-227");
    expect(readout).toHaveTextContent("Y-32");
    expect(readout).toHaveTextContent("Scale1.54");
    await waitFor(() => {
      expect(window.location.search).toContain("layout=stack");
      expect(window.location.search).toContain("x=-227");
      expect(window.location.search).toContain("y=-32");
      expect(window.location.search).not.toContain("deck=");
    });
  });

  it("orders the initial route by the deck's declared route, not target order", () => {
    render(
      <App
        deck={{
          ...fixtureDeck,
          slideRoute: ["data", "origin", "annotation", "media", "custom"],
        }}
      />,
    );

    const readout = openReadout();

    expect(readout).toHaveTextContent("data-frame-001");
    expect(readout).toHaveTextContent("Route1/5");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(readout).toHaveTextContent("origin-frame-001");
    expect(readout).toHaveTextContent("Route2/5");
  });

  it("live-searches global slides on S and previews each highlighted result", () => {
    render(<App />);

    // The readout drawer and the search dialog are both "surfaces" sharing
    // one active slot, so search closes the drawer for the length of this
    // test; the live preview is verified on the canvas's active-slide marker
    // instead of the readout.
    fireEvent.keyDown(window, { key: "s" });

    const search = screen.getByRole("dialog", { name: "Global slide search" });
    const input = screen.getByLabelText("Search global slides");

    expect(search).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(search).toHaveTextContent(`${totalRegisteredSlideCount()} results`);

    fireEvent.change(input, { target: { value: "screensaver" } });
    expect(search).toHaveTextContent("1 results");
    expect(screen.getByRole("option", { name: /spectra-bounce/i })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "webgl" } });

    expect(search).toHaveTextContent("1 results");
    expect(screen.getByRole("option", { name: /spectra-plasma/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.querySelector('[data-active="true"]')).toHaveAttribute(
      "data-slide-id",
      "spectra-plasma",
    );

    fireEvent.change(input, { target: { value: "spectra" } });

    expect(search).toHaveTextContent("3 results");
    expect(screen.getByRole("option", { name: /spectra-bounce/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.querySelector('[data-active="true"]')).toHaveAttribute(
      "data-slide-id",
      "spectra-bounce",
    );
    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
    const bounceViewportTransform = document.querySelector<HTMLElement>(".canvas-plane")?.style.transform;

    fireEvent.keyDown(input, { key: "ArrowDown" });

    expect(screen.getByRole("option", { name: /spectra-plasma/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.querySelector('[data-active="true"]')).toHaveAttribute(
      "data-slide-id",
      "spectra-plasma",
    );
    expect(document.querySelector<HTMLElement>(".canvas-plane")?.style.transform).not.toBe(
      bounceViewportTransform,
    );

    fireEvent.keyDown(input, { key: "Enter" });

    // Enter advances to the next match.
    expect(screen.getByRole("dialog", { name: "Global slide search" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /spectra-life/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.querySelector('[data-active="true"]')).toHaveAttribute(
      "data-slide-id",
      "spectra-life",
    );
  });

  it("clears the stale slide focus treatment when a refined query has no matches", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "s" });
    const input = screen.getByLabelText("Search global slides");

    fireEvent.change(input, { target: { value: "ut" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(document.querySelector(".slide-node-active")).not.toBeNull();

    fireEvent.change(input, { target: { value: "uts" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByText("No matching slides")).toBeInTheDocument();
    expect(document.querySelector(".slide-node-active")).toBeNull();
  });

  it("dismisses the open surface before the presentation scene on Escape", async () => {
    render(<App deck={fixtureDeck} />);

    // A canvas surface (map) takes Escape first, staying on the canvas scene.
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.getByRole("dialog", { name: "Canvas map" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Canvas map" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();

    // With no surface open, Escape peels the presentation scene.
    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("presentation-scene")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
  });

  it("grounds the background grid to the viewport", () => {
    render(<App deck={fixtureDeck} />);

    const shell = screen.getByRole("main", { name: "Shuttle app" });
    const canvas = screen.getByRole("region", { name: "Infinite canvas" });

    expect(shell.style.getPropertyValue("--canvas-grid-step")).toBe("48px");

    // A precise two-axis trackpad scroll pans, so the grid slides but its step
    // (which tracks scale) holds.
    fireEvent.wheel(canvas, { deltaX: 12, deltaY: -40, clientX: 100, clientY: 100 });

    expect(shell.style.getPropertyValue("--canvas-grid-step")).toBe("48px");
    expect(shell.style.getPropertyValue("--canvas-grid-y")).not.toBe("0px");

    // A vertical mouse-wheel notch zooms, and the grid step follows the scale.
    fireEvent.wheel(canvas, { deltaY: -120, clientX: 100, clientY: 100 });

    expect(Number.parseFloat(shell.style.getPropertyValue("--canvas-grid-step"))).toBeGreaterThan(
      48,
    );
  });

  it("coalesces rapid viewport changes instead of writing history on every tick", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    render(<App deck={fixtureDeck} />);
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
      "/?presentation=self-demo&slide=media&frame=media-frame-001&layout=unstacked&x=-4823&y=242&scale=1.54",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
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
      expect(window.location.search).toContain("slide=custom");
      expect(window.location.search).toContain("scale=1.54");
    });
  });

  it("clicks a map slide to present it while preserving scale and centering its canvas return", async () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=custom&frame=custom-frame-001&layout=unstacked&x=-6440&y=243&scale=0.44",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const beforeTransform = canvasPlane.style.transform;

    expect(readout).toHaveTextContent("custom");
    expect(readout).toHaveTextContent("Layoutunstacked");
    expect(readout).toHaveTextContent("Scale0.44");

    fireEvent.click(screen.getByTestId("slide-node-media"));

    // The click presents the slide, which unmounts the readout drawer; the
    // presented scene, the URL address, and the canvas transform take over.
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute("data-slide-id", "media");
    expect(canvasPlane.style.transform).not.toBe(beforeTransform);
    await waitFor(() => {
      expect(window.location.search).toContain("slide=media");
      expect(window.location.search).toContain("frame=media-frame-001");
      expect(window.location.search).toContain("view=presentation");
      expect(window.location.search).toContain("scale=0.44");
    });
  });

  it("centers a stack-addressed slide at fit scale, not the boot zoom", async () => {
    window.history.replaceState(null, "", "/?slide=spectra-bounce");
    render(<App />);

    await waitFor(() => {
      expect(window.location.search).toContain("slide=spectra-bounce");
    });

    const node = document.querySelector(
      'article[data-slide-id="spectra-bounce"]',
    ) as HTMLElement;
    const width = Number.parseFloat(node.style.width);
    const height = Number.parseFloat(node.style.height);
    // Fit-frame math from viewportTargetForSlideFrame at padding 64.
    const fit =
      Math.round(
        Math.min(
          (window.innerWidth - 128) / width,
          (window.innerHeight - 128) / height,
        ) * 100,
      ) / 100;

    expect(readCanvasPlane().scale).toBeCloseTo(fit, 2);
  });

  it("clears the right-hand neighbour when an address unstacks a deck on the grid", async () => {
    window.history.replaceState(null, "", "/?slide=facet-threshold&layout=unstacked");
    render(<App />);

    await waitFor(() => {
      expect(window.location.search).toContain("slide=facet-threshold");
    });

    const nodeX = (slideId: string) => {
      const transform = screen.getByTestId(`slide-node-${slideId}`).style.transform;

      return Number(transform.match(/translate3d\((-?[\d.]+)px/)?.[1]);
    };
    const facet = getRegisteredDecks().find((deck) => deck.id === "facet");
    const facetRightEdge =
      Math.max(...(facet?.slides ?? []).map((slide) => nodeX(slide.id))) +
      CANVAS_SLIDE_SIZE.width;

    // A deck rows out further than one grid column is wide, so freight —
    // facet's right-hand neighbour in the grid — has to be pushed clear.
    // Without that, freight's collapsed stack paints over facet-threshold,
    // and the address centers a slide the operator cannot see.
    expect(nodeX("freight-doctrine")).toBeGreaterThanOrEqual(facetRightEdge);
  });

  it("centers a stack-addressed frame at its target scale, not the boot zoom", async () => {
    window.history.replaceState(null, "", "/?frame=clockwork-title-frame-001");
    render(<App />);

    await waitFor(() => {
      expect(window.location.search).toContain("frame=clockwork-title-frame-001");
    });

    // The frame's own target scale (clockwork-title-frame-001 aims at 1),
    // not whatever zoom the viewport booted with.
    expect(readCanvasPlane().scale).toBe(1);
  });

  it("frames a bare ?layout= boot instead of leaving the viewport at its {0,0,1} default (F3 defect 1)", () => {
    // No slide/frame/coordinates addressed, only a per-deck layout mode — the
    // grid branch used to require `action.kind === "none"` AND no layout
    // intent, so this fell through every branch and the camera never moved
    // off the controller's raw default.
    window.history.replaceState(null, "", "/?layout=unstacked");
    render(<App />);

    expect(readCanvasPlane()).not.toEqual({ x: 0, y: 0, scale: 1 });
  });

  it("keeps the grid arrangement under a post-stamp reload instead of reverting to the authored column (F3 defect 2)", () => {
    // postStampAddress's exact shape: an addressed slide at the overview
    // scale, same as a stamp reload. The addressed deck's arrangement used to
    // be the only path that skipped the grid branch (action.kind !== "none"),
    // so every OTHER deck fell back to its authored column position.
    window.history.replaceState(null, "", postStampAddress({ slideId: "freight-doctrine" }));
    render(<App />);

    const freightGrid = deckGridPosition("freight");
    const spectraGrid = deckGridPosition("spectra");

    expect(screen.getByTestId("slide-node-freight-doctrine")).toHaveStyle({
      transform: `translate3d(${freightGrid.x}px, ${freightGrid.y}px, 0)`,
    });
    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveStyle({
      transform: `translate3d(${spectraGrid.x}px, ${spectraGrid.y}px, 0)`,
    });
  });

  it("boots an addressed unstacked deck with true row geometry, not a restacked pile", async () => {
    // A reload of an expanded-deck session boots via `slide=X&layout=unstacked`.
    // The boot effect commits the grid arrangement, then the row layout on top
    // of it; the focus helpers' closures predate that commit, so falling into
    // focusSlideById would restack the STALE slides into a pile over the
    // just-committed row. The second slide's position is the geometry proof:
    // spectra's grid-cell anchor plus the 1280px row stride (same as the
    // passing click-to-expand test above), not the 28px/22px pile stride —
    // and not the authored column anchor either (F3: grid is the arrangement
    // for every boot, not just the addressless one).
    window.history.replaceState(null, "", "/?slide=spectra-bounce&layout=unstacked");
    render(<App />);

    expect(screen.getByTestId("slide-node-spectra-bounce")).toHaveAttribute(
      "data-deck-layout",
      "unstacked",
    );
    const spectraGrid = deckGridPosition("spectra");
    expect(screen.getByTestId("slide-node-spectra-plasma")).toHaveStyle({
      transform: `translate3d(${spectraGrid.x + 1280}px, ${spectraGrid.y}px, 0)`,
    });
    await waitFor(() => {
      expect(window.location.search).toContain("layout=unstacked");
      expect(window.location.search).toContain("slide=spectra-bounce");
    });
  });

  it("centers an addressed slide on its post-layout position when the address carries a layout", async () => {
    // `layout=unstacked` moves media from x=3180 to its row seat before the
    // viewport resolves; centering must track the committed row, not the
    // pre-layout viewport target baked into the boot effect's stale closures.
    window.history.replaceState(null, "", "/?slide=media&layout=unstacked");
    render(<App deck={fixtureDeck} />);

    // Row layout (deckLayout.ts): stride = slide width 960 + DECK_ROW_GAP 320
    // = 1280; media is 4th on the route, so its center lands at
    // (3 * 1280 + 480, 270) = (4320, 270). Fit scale with padding 64 in the
    // 1024x768 jsdom viewport = (1024 - 128) / 960 = 0.9333, so the plane
    // sits at x = 512 - 4320 * 0.9333 = -3520, y = 384 - 270 * 0.9333 = 132.
    expect(readCanvasPlane()).toEqual({ x: -3520, y: 132, scale: 0.93 });
    await waitFor(() => {
      expect(window.location.search).toContain("slide=media");
      expect(window.location.search).toContain("layout=unstacked");
    });
  });

  it("keeps embedded controls interactive instead of staging their map card", () => {
    window.history.replaceState(null, "", "/?slide=data&frame=data-frame-001&x=96&y=308&scale=0.44");
    render(<App deck={fixtureDeck} />);

    const swap = screen.getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const beforeVariant = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(screen.queryByTestId("presentation-scene")).not.toBeInTheDocument();
    expect(figure?.getAttribute("data-viz-variant")).not.toBe(beforeVariant);
  });

  it("presents a non-interactive card click at focus zoom", () => {
    render(<App deck={fixtureDeck} />);

    fireEvent.click(screen.getByTestId("slide-node-media"));

    // The readout drawer unmounts while presenting; the presentation scene
    // is the visible proof of which slide is active.
    expect(screen.getByTestId("presentation-scene")).toHaveAttribute("data-slide-id", "media");
  });

  it("threads the chain as a directed graph and hides it while stacked", () => {
    render(<App deck={fixtureDeck} />);

    const edges = [...document.querySelectorAll(".route-graph-edge")];
    expect(
      edges.map(
        (edge) => `${edge.getAttribute("data-edge-from")}->${edge.getAttribute("data-edge-to")}`,
      ),
    ).toEqual(["origin->annotation", "annotation->data", "data->media", "media->custom"]);
    expect(edges[0]).not.toHaveAttribute("marker-end");

    fireEvent.keyDown(window, { key: "e" });
    expect(document.querySelector(".route-graph")).toBeNull();
  });

  it("expands a stack in route order after a middle slide becomes its lead", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "s" });
    const input = screen.getByLabelText("Search global slides");
    fireEvent.change(input, { target: { value: "webgl" } });
    fireEvent.keyDown(input, { key: "Escape" });

    // The plasma slide is now the collapsed lead. Expansion must not
    // rotate the horizontal row around that positional accident: the ribbon
    // and row both remain in the deck's current route order.
    fireEvent.keyDown(window, { key: "e" });
    fireEvent.keyDown(window, { key: "e" });

    const routeOrder = ["spectra-bounce", "spectra-plasma", "spectra-life"];
    const xPositions = routeOrder.map((slideId) => {
      const transform = screen.getByTestId(`slide-node-${slideId}`).style.transform;

      return Number.parseFloat(transform.match(/translate3d\(([-\d.]+)px/)?.[1] ?? "NaN");
    });

    expect(xPositions).toEqual([...xPositions].sort((first, second) => first - second));
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(2);
  });

  it("drags a card between two others to reorder and re-seat the deck", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const canvasPlane = document.querySelector(".canvas-plane") as HTMLElement;
    const mediaNode = screen.getByTestId("slide-node-media");
    const beforeViewport = canvasPlane.style.transform;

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
    expect(screen.getByTestId("slide-node-annotation")).toHaveStyle({
      transform: "translate3d(2200px, 320px, 0)",
    });
    expect(screen.getByTestId("slide-node-data")).toHaveStyle({
      transform: "translate3d(3180px, 160px, 0)",
    });
    expect(screen.getByTestId("slide-node-custom")).toHaveStyle({
      transform: "translate3d(4300px, 420px, 0)",
    });
    // The route follows: origin, media, annotation, data, custom.
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="media"]'),
    ).not.toBeNull();
    expect(readout).toHaveTextContent("Route1/5");
    // the viewport never moves on a reorder.
    expect(canvasPlane.style.transform).toBe(beforeViewport);

    // The click that follows the drop must not trigger click-fit.
    fireEvent.click(mediaNode);
    expect(readout).toHaveTextContent("Scale0.5");
    expect(readout).toHaveTextContent("origin-frame-001");
  });

  it("keeps a frameless slide out of the chain even when dropped beside it", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "n" });

    // Creation focused the viewport; zoom back out for stable drag coordinates.
    fireEvent.keyDown(window, { key: "-" });

    // N dismissed whatever surface was open (there wasn't one here), so the
    // drawer starts closed; open it before reading it.
    const readout = openReadout();

    const looseNode = document.querySelector<HTMLElement>(
      '[data-testid^="slide-node-slide-"]',
    ) as HTMLElement;
    const looseId = looseNode.getAttribute("data-slide-id") ?? "";
    const before = looseNode.style.transform;

    fireEvent.pointerDown(looseNode, { pointerId: 1, clientX: 512, clientY: 384 });
    fireEvent.pointerMove(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });
    fireEvent.pointerUp(looseNode, { pointerId: 1, clientX: 700, clientY: 500 });

    // The drop landed within tether range of the chain, but a frameless
    // slide cannot join — the route is a path through frames.
    expect(looseNode.style.transform).not.toBe(before);
    expect(readout).toHaveTextContent("Route1/5");
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(4);
    expect(document.querySelector(`[data-edge-to="${looseId}"]`)).toBeNull();
  });

  it("breaks a card loose beyond the tether and closes the chain behind it", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const mediaNode = screen.getByTestId("slide-node-media");

    // Grab media at canvas (3200, 180) and pull it far below the chain.
    fireEvent.pointerDown(mediaNode, { pointerId: 1, clientX: 1600, clientY: 90 });
    fireEvent.pointerMove(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

    // Mid-drag preview: media's edges are gone and the chain has sealed.
    expect(document.querySelector('[data-edge-to="media"]')).toBeNull();
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);

    fireEvent.pointerUp(mediaNode, { pointerId: 1, clientX: 1600, clientY: 1210 });

    expect(readout).toHaveTextContent("Route1/4");
    expect(mediaNode).toHaveStyle({ transform: "translate3d(3180px, 2400px, 0)" });
    expect(mediaNode.className).toContain("slide-node-orphan");
    // custom closed ranks into media's vacated slot.
    expect(screen.getByTestId("slide-node-custom")).toHaveStyle({
      transform: "translate3d(3180px, 160px, 0)",
    });
    expect(document.querySelectorAll(".route-graph-edge")).toHaveLength(3);
  });

  it("splices a framed orphan back into the chain where it is dropped", () => {
    window.history.replaceState(
      null,
      "",
      "/?presentation=self-demo&slide=origin&frame=origin-frame-001&layout=free&x=0&y=0&scale=0.5",
    );
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();
    const mediaNode = screen.getByTestId("slide-node-media");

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
    expect(mediaNode.className).not.toContain("slide-node-orphan");
    expect(screen.getByTestId("slide-node-annotation")).toHaveStyle({
      transform: "translate3d(1200px, 120px, 0)",
    });
    expect(
      document.querySelector('[data-edge-from="origin"][data-edge-to="media"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-edge-from="media"][data-edge-to="annotation"]'),
    ).not.toBeNull();
  });

  it("zooms out to the previous overview scale while keeping the active slide context", () => {
    render(<App deck={fixtureDeck} />);

    const readout = openReadout();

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

  it("loads slides missing from the deck route as framed orphans off the chain", () => {
    render(<App deck={{ ...fixtureDeck, slideRoute: ["origin", "annotation", "data", "media"] }} />);

    expect(openReadout()).toHaveTextContent("Route1/4");
    expect(document.querySelector('[data-edge-from="custom"]')).toBeNull();
    expect(document.querySelector('[data-edge-to="custom"]')).toBeNull();
  });

  it("surfaces write-back status through the persist chip", () => {
    writeBackMocks.getWriteBackStatus.mockReturnValue("on");

    render(<App deck={fixtureDeck} />);

    expect(openReadout()).toHaveTextContent("Persiston");
  });
});
