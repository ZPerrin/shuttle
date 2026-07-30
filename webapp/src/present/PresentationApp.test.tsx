import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";
import { fixtureDeck } from "../decks/__fixtures__/fixtureDeck";
import type { Deck } from "../decks/types";
import { useDrilldown } from "../slides/drilldownContext";
import { useSlideLifecycle } from "../slides/slideLifecycle";
import { PresentationApp } from "./PresentationApp";

function StandaloneLifecycleProbe() {
  const lifecycle = useSlideLifecycle();

  return (
    <span
      data-testid="standalone-lifecycle"
      data-slide-id={lifecycle.slideId}
      data-scene={lifecycle.scene}
      data-active={lifecycle.isActive ? "true" : "false"}
      data-reason={lifecycle.reason}
    />
  );
}

function presentSlideId(): string | null {
  return screen
    .getByRole("region", { name: "Presentation scene" })
    .getAttribute("data-slide-id");
}

// A diagram-slide stand-in: the real `DiagramSlide` resolves clicks on
// `[data-bound-slides]` groups to slide ids and calls `startRun` (see
// `DiagramSlide.test.tsx`); this fixture skips straight to the context call
// PresentationApp is actually responsible for hosting.
function DrillTrigger({ ids, label }: { ids: string[]; label: string }) {
  const { startRun } = useDrilldown();
  return (
    <button type="button" onClick={() => startRun(ids)}>
      {label}
    </button>
  );
}

const slideBox = { width: CANVAS_SLIDE_SIZE.width, height: CANVAS_SLIDE_SIZE.height };

// `detail-a`/`detail-b` are a bound run; `borrowed-orphan` stands in for a
// cross-deck slide materialized into this deck's `slides` array but never
// added to its route (see the spec's P6 cross-deck grounding) — both must
// resolve, since a run walks the full slide census, not `stops`. `ghost`
// stands in for an id that never resolves to any slide — dropped whether it
// is the run's only id or sits in the middle of an otherwise-valid one
// (P6 defect 4: `DiagramSlide` forwards ids raw, unresolved, exactly like
// `DrillTrigger` does here; resolving and dropping is this host's job).
// `detail-a`'s own button and `detail-b`'s own field cover, respectively,
// P6 defect 1 (a focused button must not swallow corridor keys) and the
// text-entry exemption (a field keeps its own key handling). `detail-b`'s
// nested trigger pins the still-open P6 defect 7 asymmetry with
// `CanvasScene` (see `returnStopIndex`'s own comment above).
const drilldownDeck: Deck = {
  id: "drilldown-fixture",
  title: "Drilldown Fixture",
  slides: [
    {
      id: "diagram",
      x: 0,
      y: 0,
      ...slideBox,
      content: (
        <>
          <DrillTrigger ids={["detail-a", "detail-b"]} label="Open run" />
          <DrillTrigger ids={["borrowed-orphan"]} label="Open borrowed" />
          <DrillTrigger ids={["ghost"]} label="Open ghost" />
          <DrillTrigger ids={["detail-a", "ghost", "detail-b"]} label="Open run with a gap" />
        </>
      ),
    },
    {
      id: "second",
      x: 100,
      y: 0,
      ...slideBox,
      content: <DrillTrigger ids={["borrowed-orphan"]} label="Open borrowed from second" />,
    },
    {
      id: "detail-a",
      x: 200,
      y: 0,
      ...slideBox,
      content: (
        <>
          Detail A.
          <button type="button">Detail A control</button>
        </>
      ),
    },
    {
      id: "detail-b",
      x: 300,
      y: 0,
      ...slideBox,
      content: (
        <>
          <input type="text" aria-label="Detail B field" />
          <DrillTrigger ids={["borrowed-orphan"]} label="Open nested from detail-b" />
        </>
      ),
    },
    { id: "borrowed-orphan", x: 400, y: 0, ...slideBox, content: "Borrowed, off route." },
  ],
  viewportTargets: [],
  slideRoute: ["diagram", "second"],
};

function openRun(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

// The hash-resume sync effect writes "#stop-..." on every render, so any
// hash set by one test would otherwise leak into the next test's initial
// state. Reset it after every test, file-wide.
afterEach(() => {
  window.history.replaceState(null, "", window.location.pathname);
});

describe("PresentationApp", () => {
  it("boots into the presentation scene at the first route stop", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "origin");
  });

  it("hosts its current slide as the active presentation owner", () => {
    render(
      <PresentationApp
        deck={{
          ...fixtureDeck,
          slides: [
            {
              ...fixtureDeck.slides[0],
              content: <StandaloneLifecycleProbe />,
            },
          ],
          slideRoute: ["origin"],
        }}
      />,
    );

    expect(screen.getByTestId("standalone-lifecycle")).toHaveAttribute(
      "data-slide-id",
      "origin",
    );
    expect(screen.getByTestId("standalone-lifecycle")).toHaveAttribute(
      "data-scene",
      "presentation",
    );
    expect(screen.getByTestId("standalone-lifecycle")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("standalone-lifecycle")).toHaveAttribute(
      "data-reason",
      "presentation-foreground",
    );
  });

  it("renders no app chrome", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    expect(document.querySelector(".app-shell")).toBeNull();
    expect(document.querySelector(".canvas-plane")).toBeNull();
    expect(document.querySelector(".app-chrome")).toBeNull();
  });

  it("keeps author-supplied interactive content live", () => {
    render(<PresentationApp deck={{ ...fixtureDeck, slideRoute: ["data"] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });
    const swap = within(scene).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const before = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(before);
  });

  it("filters route stops to slides that exist", () => {
    render(<PresentationApp deck={{ ...fixtureDeck, slideRoute: ["ghost", "media"] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "media");
  });

  it("falls back to authored slide order when the route is empty", () => {
    render(<PresentationApp deck={{ ...fixtureDeck, slideRoute: [] }} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });

    expect(scene).toHaveAttribute("data-slide-id", "origin");
  });

  it("titles the document after the deck", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    expect(document.title).toBe("Fixture");
  });
});

describe("PresentationApp keyboard navigation", () => {
  it("advances with ArrowRight, Space, and PageDown", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("annotation");

    fireEvent.keyDown(window, { key: " " });
    expect(presentSlideId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageDown" });
    expect(presentSlideId()).toBe("media");
  });

  it("rewinds with ArrowLeft, Shift+Space, and PageUp", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "End" });
    expect(presentSlideId()).toBe("custom");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(presentSlideId()).toBe("media");

    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    expect(presentSlideId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageUp" });
    expect(presentSlideId()).toBe("annotation");

    fireEvent.keyDown(window, { key: "Home" });
    expect(presentSlideId()).toBe("origin");
  });

  it("clamps at both ends instead of wrapping", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(presentSlideId()).toBe("origin");

    fireEvent.keyDown(window, { key: "End" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("custom");
  });

  it("ignores keys originating in editable elements", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    const scene = screen.getByRole("region", { name: "Presentation scene" });
    const input = document.createElement("input");
    scene.appendChild(input);
    fireEvent.keyDown(input, { key: "ArrowRight" });

    expect(presentSlideId()).toBe("origin");
    input.remove();
  });

  it("yields to focused in-slide interactive controls", () => {
    render(<PresentationApp deck={{ ...fixtureDeck, slideRoute: ["data", "media"] }} />);

    const button = screen.getByRole("button", { name: "Swap data" });
    fireEvent.keyDown(button, { key: " " });

    expect(presentSlideId()).toBe("data");
  });

  it("keeps keyboard navigation live after using the on-screen controls", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    const next = screen.getByRole("button", { name: "Next stop" });
    fireEvent.click(next);
    next.focus();
    fireEvent.keyDown(next, { key: "ArrowRight" });

    expect(presentSlideId()).toBe("data");
  });
});

describe("PresentationApp controls", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("pages with the controls and reports progress", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    expect(screen.getAllByText("1 / 5")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Next stop" }));
    expect(presentSlideId()).toBe("annotation");
    expect(screen.getAllByText("2 / 5")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Previous stop" }));
    expect(presentSlideId()).toBe("origin");
  });

  it("preserves focus on persistent controls while keyed slide content changes", () => {
    render(<PresentationApp deck={fixtureDeck} />);
    const next = screen.getByRole("button", { name: "Next stop" });

    next.focus();
    fireEvent.click(next);

    expect(presentSlideId()).toBe("annotation");
    expect(next).toHaveFocus();
    expect(next.isConnected).toBe(true);
  });

  it("pages with the touch controls and reports progress", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    fireEvent.click(screen.getByRole("button", { name: "Touch next stop" }));
    expect(presentSlideId()).toBe("annotation");
    expect(screen.getAllByText("2 / 5")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Touch previous stop" }));
    expect(presentSlideId()).toBe("origin");
  });

  it("swipes touch left and right between stops", () => {
    render(<PresentationApp deck={fixtureDeck} />);
    const shell = screen.getByRole("main");

    fireEvent.pointerDown(shell, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 320,
      clientY: 180,
    });
    fireEvent.pointerMove(shell, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 230,
      clientY: 186,
    });
    fireEvent.pointerUp(shell, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 230,
      clientY: 186,
    });

    expect(presentSlideId()).toBe("annotation");

    fireEvent.pointerDown(shell, {
      pointerId: 2,
      pointerType: "touch",
      clientX: 230,
      clientY: 180,
    });
    fireEvent.pointerMove(shell, {
      pointerId: 2,
      pointerType: "touch",
      clientX: 320,
      clientY: 186,
    });
    fireEvent.pointerUp(shell, {
      pointerId: 2,
      pointerType: "touch",
      clientX: 320,
      clientY: 186,
    });

    expect(presentSlideId()).toBe("origin");
  });

  it("does not turn a desktop mouse drag into viewer navigation", () => {
    render(<PresentationApp deck={fixtureDeck} />);
    const shell = screen.getByRole("main");

    fireEvent.pointerDown(shell, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 320,
      clientY: 180,
    });
    fireEvent.pointerMove(shell, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 230,
      clientY: 186,
    });
    fireEvent.pointerUp(shell, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 230,
      clientY: 186,
    });

    expect(presentSlideId()).toBe("origin");
  });

  it("leaves touch gestures on in-slide interactive controls with the slide", () => {
    render(<PresentationApp deck={{ ...fixtureDeck, slideRoute: ["data", "media"] }} />);
    const button = screen.getByRole("button", { name: "Swap data" });

    fireEvent.pointerDown(button, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 320,
      clientY: 180,
    });
    fireEvent.pointerMove(button, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 230,
      clientY: 186,
    });
    fireEvent.pointerUp(button, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 230,
      clientY: 186,
    });

    expect(presentSlideId()).toBe("data");
  });

  it("disables the controls at their ends", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    expect(screen.getByRole("button", { name: "Previous stop" })).toBeDisabled();

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByRole("button", { name: "Next stop" })).toBeDisabled();
  });

  it("fades the controls after idle and wakes them on pointer movement", () => {
    vi.useFakeTimers();
    render(<PresentationApp deck={fixtureDeck} />);
    const shell = screen.getByRole("main");

    expect(shell).toHaveAttribute("data-idle", "false");

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(shell).toHaveAttribute("data-idle", "true");

    fireEvent.pointerMove(window);
    expect(shell).toHaveAttribute("data-idle", "false");
  });

  it("wakes the controls on key navigation", () => {
    vi.useFakeTimers();
    render(<PresentationApp deck={fixtureDeck} />);
    const shell = screen.getByRole("main");

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(shell).toHaveAttribute("data-idle", "true");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(shell).toHaveAttribute("data-idle", "false");
  });
});

describe("PresentationApp hash resume", () => {
  it("restores the stop named by the location hash", () => {
    window.location.hash = "#stop-data";

    render(<PresentationApp deck={fixtureDeck} />);

    expect(presentSlideId()).toBe("data");
    expect(screen.getAllByText("3 / 5")).toHaveLength(2);
  });

  it("boots at the first stop for an unrecognized hash", () => {
    window.location.hash = "#stop-ghost";

    render(<PresentationApp deck={fixtureDeck} />);

    expect(presentSlideId()).toBe("origin");
  });

  it("writes the current stop into the hash as navigation happens", () => {
    render(<PresentationApp deck={fixtureDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(window.location.hash).toBe("#stop-annotation");
  });
});

// The exported artifact's own drill-down host: same reducer
// (`slides/drilldownRun.ts`), same `DrilldownContext` channel `DiagramSlide`
// calls, as the dev canvas scene — see `CanvasScene.test.ts`'s
// `drilldownCommandOverride` tests for that host's twin coverage.
describe("PresentationApp drill-down", () => {
  it("starts a run through the drill-down context and presents its first slide", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");

    expect(presentSlideId()).toBe("detail-a");
  });

  it("resolves a run target against the full slide set, not the route", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open borrowed");

    expect(presentSlideId()).toBe("borrowed-orphan");
  });

  it("drops a run whose id never resolves to a slide", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open ghost");

    expect(presentSlideId()).toBe("diagram");
  });

  it("uses the deployed pagination chrome for a multi-slide drill-down run", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    expect(screen.getByRole("button", { name: "Next stop" })).toBeInTheDocument();

    openRun("Open run");
    expect(screen.getAllByText("1 / 2")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));

    expect(presentSlideId()).toBe("detail-b");
    expect(screen.getAllByText("2 / 2")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();
  });

  it("exits a linked drill-down run from the touch controls", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    expect(presentSlideId()).toBe("detail-a");

    fireEvent.click(screen.getByRole("button", { name: "Exit deck" }));

    expect(presentSlideId()).toBe("diagram");
  });

  it("hides pagination on a one-slide map and reveals it only inside its run", () => {
    render(
      <PresentationApp
        deck={{
          ...drilldownDeck,
          slideRoute: ["diagram"],
        }}
      />,
    );

    expect(
      screen.queryByRole("navigation", { name: "Presentation controls" }),
    ).toBeNull();

    openRun("Open run");

    expect(
      screen.getByRole("navigation", { name: "Presentation controls" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("1 / 2")).toHaveLength(2);

    fireEvent.keyDown(window, { key: "Escape" });

    expect(
      screen.queryByRole("navigation", { name: "Presentation controls" }),
    ).toBeNull();
  });

  it("walks the run forward and backward with the arrow keys", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    expect(presentSlideId()).toBe("detail-a");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(presentSlideId()).toBe("detail-a");
  });

  it("walks the run with Space, Shift+Space, and PageUp/PageDown", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");

    fireEvent.keyDown(window, { key: " " });
    expect(presentSlideId()).toBe("detail-b");

    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    expect(presentSlideId()).toBe("detail-a");

    fireEvent.keyDown(window, { key: "PageDown" });
    expect(presentSlideId()).toBe("detail-b");

    fireEvent.keyDown(window, { key: "PageUp" });
    expect(presentSlideId()).toBe("detail-a");
  });

  it("swallows Home and End mid-run instead of jumping", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");

    fireEvent.keyDown(window, { key: "End" });
    expect(presentSlideId()).toBe("detail-a");

    fireEvent.keyDown(window, { key: "Home" });
    expect(presentSlideId()).toBe("detail-a");
  });

  it("pops out to the diagram on stepping forward past the last slide", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("diagram");
  });

  it("pops out to the diagram on stepping backward past the first slide", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    fireEvent.keyDown(window, { key: "ArrowLeft" });

    expect(presentSlideId()).toBe("diagram");
  });

  it("pops out on Escape at any point in the run, and X does not", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    // X exited too, once, from a misheard dictation of the contract — it must
    // now leave the corridor standing.
    fireEvent.keyDown(window, { key: "x" });
    expect(presentSlideId()).not.toBe("diagram");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(presentSlideId()).toBe("diagram");
  });

  it("returns to the exact stop a run started from", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    fireEvent.click(screen.getByRole("button", { name: "Next stop" }));
    expect(presentSlideId()).toBe("second");

    openRun("Open borrowed from second");
    fireEvent.keyDown(window, { key: "Escape" });

    expect(presentSlideId()).toBe("second");
  });

  it("leaves Escape and X inert outside a run", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "x" });

    expect(presentSlideId()).toBe("diagram");
  });

  it("keeps the text-entry exemption for a bound slide's own field mid-run", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");

    const field = screen.getByLabelText("Detail B field");
    fireEvent.keyDown(field, { key: "ArrowLeft" });
    fireEvent.keyDown(field, { key: "Escape" });

    expect(presentSlideId()).toBe("detail-b");
  });

  // P6 review defect 1: this host's `isSlideInteractiveTarget` used to gate
  // the whole keydown handler, including the drill-down branch, so a
  // focused button inside the presented slide swallowed every corridor key —
  // and with the route controls hidden mid-run, there was no way out at all.
  it("does not let a focused button swallow the corridor's walk key", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    const control = screen.getByRole("button", { name: "Detail A control" });
    control.focus();

    fireEvent.keyDown(control, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");
  });

  it("does not let a focused button swallow the corridor's Escape", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    // The step above unmounts detail-a's own control (only the currently
    // presented slide is mounted), so the walk and this exit are two
    // separate tests focusing a live control each time rather than one
    // sequence focusing an element that would already be detached.
    const control = screen.getByRole("button", { name: "Detail A control" });
    control.focus();

    fireEvent.keyDown(control, { key: "Escape" });
    expect(presentSlideId()).toBe("diagram");
  });

  // P6 review defect 3: the two hosts disagreed on ArrowUp/ArrowDown mid-run
  // (CanvasScene used to fall through to its ordinary vertical-neighbor-deck
  // navigation); this host's own switch already had no case for them, so
  // this pins that inertness rather than changing it.
  it("leaves ArrowUp and ArrowDown inert mid-run — a corridor has no vertical nav", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "ArrowDown" });

    expect(presentSlideId()).toBe("detail-a");
  });

  // P6 review defect 4: DiagramSlide forwards bound ids raw and unresolved,
  // so a ghost in the middle of an otherwise-valid run must be dropped, not
  // mistaken for "walked off the end" — the previous host code only ever
  // checked the run's first id.
  it("drops an unresolved id from the middle of a run instead of exiting there", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run with a gap");
    expect(presentSlideId()).toBe("detail-a");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");
  });

  // P6 review defect 7 (pinned, not fixed): `returnStopIndex` is captured
  // once at `beginDrilldownRun` and never recomputed as a run walks, so a
  // run started from INSIDE another run's slide returns all the way out to
  // the original diagram stop, not to that inner slide — unlike
  // `CanvasScene`, which recaptures `presentedSlideId ?? activeSlideId` on
  // every `beginDrilldownRun` call and would return to the inner slide. Not
  // reachable with any authored deck today (no drill-down target is itself
  // a bound diagram); this test exists so the asymmetry can't drift further
  // without a visible failure.
  it("returns to the original diagram stop from a run started inside another run's slide", () => {
    render(<PresentationApp deck={drilldownDeck} />);

    openRun("Open run");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(presentSlideId()).toBe("detail-b");

    openRun("Open nested from detail-b");
    expect(presentSlideId()).toBe("borrowed-orphan");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(presentSlideId()).toBe("diagram");
  });
});
