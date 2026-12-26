import { StrictMode, useEffect, useState, type ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CANVAS_SLIDE_SIZE } from "../canvas/deckLayout";
import { DomSlideRenderer } from "../renderers/DomSlideRenderer";
import { PresentationScene } from "../scenes/PresentationScene";
import type { SlideDefinition } from "./types";
import { useSlideLifecycle } from "./slideLifecycle";

type FixtureLog = {
  activeOwners: Set<string>;
  events: string[];
};

function InstrumentedSlide({
  instance,
  log,
}: {
  instance: string;
  log: FixtureLog;
}) {
  const lifecycle = useSlideLifecycle();
  const [localCount, setLocalCount] = useState(0);
  const owner = `${lifecycle.slideId}:${lifecycle.scene}:${instance}`;

  useEffect(() => {
    log.events.push(`observe:${owner}:${lifecycle.reason}`);

    if (!lifecycle.isActive) {
      return;
    }

    log.activeOwners.add(owner);
    log.events.push(`setup:${owner}`);

    return () => {
      log.activeOwners.delete(owner);
      log.events.push(`cleanup:${owner}`);
    };
  }, [lifecycle.isActive, lifecycle.reason, log, owner]);

  return (
    <button
      type="button"
      data-testid={`fixture-${lifecycle.slideId}-${lifecycle.scene}-${instance}`}
      data-active={lifecycle.isActive ? "true" : "false"}
      data-visible={lifecycle.isVisible === false ? "false" : "true"}
      data-resource-active={lifecycle.isResourceActive === false ? "false" : "true"}
      data-reason={lifecycle.reason}
      onClick={() => setLocalCount((current) => current + 1)}
    >
      {instance} local {localCount}
    </button>
  );
}

function slide(
  id: string,
  content: ReactNode,
  overrides: Partial<SlideDefinition> = {},
): SlideDefinition {
  return {
    id,
    x: 0,
    y: 0,
    width: CANVAS_SLIDE_SIZE.width,
    height: CANVAS_SLIDE_SIZE.height,
    content,
    ...overrides,
  };
}

function ownersByLogicalSlide(owners: Set<string>) {
  const counts = new Map<string, number>();

  for (const owner of owners) {
    const slideId = owner.split(":")[0];

    counts.set(slideId, (counts.get(slideId) ?? 0) + 1);
  }

  return counts;
}

describe("slide lifecycle default", () => {
  it("keeps direct unhosted slide content safely active as unmanaged presentation content", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };

    render(<InstrumentedSlide instance="direct" log={log} />);

    const fixture = screen.getByTestId("fixture-unmanaged-presentation-direct");

    expect(fixture).toHaveAttribute("data-active", "true");
    expect(fixture).toHaveAttribute("data-reason", "unmanaged");
    expect(log.activeOwners).toEqual(new Set(["unmanaged:presentation:direct"]));
  });
});

describe("real host mount matrix", () => {
  it("keeps canvas ownership while exposing an offscreen resource pause", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const offscreen = slide("offscreen", <InstrumentedSlide instance="offscreen" log={log} />);

    render(
      <DomSlideRenderer
        slides={[offscreen]}
        deckLayoutMode="free"
        isSceneActive
        visibilityBySlideId={new Map([["offscreen", false]])}
      />,
    );

    const fixture = screen.getByTestId("fixture-offscreen-canvas-offscreen");

    expect(fixture).toHaveAttribute("data-active", "true");
    expect(fixture).toHaveAttribute("data-visible", "false");
    expect(fixture).toHaveAttribute("data-resource-active", "false");
    expect(fixture).toHaveAttribute("data-reason", "canvas-offscreen");
  });
  it("preserves collapsed lead/non-lead culling and lets a dragged card become the mounted lead", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const slides = [
      slide("lead", <InstrumentedSlide instance="lead" log={log} />, {
        deckId: "deck",
      }),
      slide("buried", <InstrumentedSlide instance="buried" log={log} />, {
        deckId: "deck",
        x: 40,
        y: 20,
      }),
    ];
    const { rerender } = render(
      <DomSlideRenderer slides={slides} deckLayoutMode="stack" isSceneActive />,
    );

    expect(screen.getByTestId("fixture-lead-canvas-lead")).toHaveAttribute(
      "data-reason",
      "canvas-foreground",
    );
    expect(screen.queryByTestId("fixture-buried-canvas-buried")).not.toBeInTheDocument();

    rerender(
      <DomSlideRenderer
        slides={slides}
        deckLayoutMode="stack"
        draggingSlideId="buried"
        isSceneActive
      />,
    );

    expect(screen.queryByTestId("fixture-lead-canvas-lead")).not.toBeInTheDocument();
    expect(screen.getByTestId("fixture-buried-canvas-buried")).toBeInTheDocument();
  });

  it("does not let a geometrically visible buried stack card own resources", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const slides = [
      slide("lead", <InstrumentedSlide instance="lead" log={log} />, { deckId: "deck" }),
      slide("buried", <InstrumentedSlide instance="buried" log={log} />, {
        deckId: "deck",
        x: 28,
        y: 22,
      }),
    ];

    render(
      <DomSlideRenderer
        slides={slides}
        deckLayoutMode="stack"
        isSceneActive
        visibilityBySlideId={new Map([["lead", true], ["buried", true]])}
      />,
    );

    expect(screen.getByTestId("fixture-lead-canvas-lead")).toHaveAttribute(
      "data-resource-active",
      "true",
    );
    expect(screen.queryByTestId("fixture-buried-canvas-buried")).not.toBeInTheDocument();
  });

  it("keeps every free and unstacked slide mounted under explicit canvas ownership", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const freeSlides = [
      slide("free-a", <InstrumentedSlide instance="free-a" log={log} />),
      slide("free-b", <InstrumentedSlide instance="free-b" log={log} />, { x: 1000 }),
    ];
    const deckSlides = freeSlides.map((candidate) => ({
      ...candidate,
      id: candidate.id.replace("free", "deck"),
      deckId: "deck",
    }));
    const { rerender } = render(
      <DomSlideRenderer slides={freeSlides} deckLayoutMode="free" isSceneActive />,
    );

    expect(screen.getAllByTestId(/fixture-free-.+-canvas/)).toHaveLength(2);

    rerender(
      <DomSlideRenderer
        slides={deckSlides}
        deckLayoutMode="stack"
        expandedDeckId="deck"
        isSceneActive
      />,
    );

    expect(screen.getAllByTestId(/fixture-deck-.+-canvas/)).toHaveLength(2);
  });
});

describe("camera-frame re-renders", () => {
  it("does not re-render lifecycle consumers while their lifecycle is unchanged", () => {
    let renders = 0;
    function CountingSlide() {
      useSlideLifecycle();
      renders += 1;
      return null;
    }
    const slides: SlideDefinition[] = [
      { id: "counting", x: 0, y: 0, ...CANVAS_SLIDE_SIZE, content: <CountingSlide /> },
    ];
    const { rerender } = render(<DomSlideRenderer slides={slides} isSceneActive />);
    const settled = renders;

    rerender(<DomSlideRenderer slides={slides} isSceneActive />);
    expect(renders).toBe(settled);

    rerender(<DomSlideRenderer slides={slides} isSceneActive={false} />);
    expect(renders).toBeGreaterThan(settled);
  });
});

describe("canvas and presentation ownership", () => {
  it("retains covered canvas state, transfers disposable ownership, keys navigation, and leaks nothing", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const slides = [
      slide("a", <InstrumentedSlide instance="logical-a" log={log} />),
      slide("b", <InstrumentedSlide instance="logical-b" log={log} />, { x: 1000 }),
    ];
    const { rerender, unmount } = render(
      <>
        <DomSlideRenderer slides={slides} deckLayoutMode="free" isSceneActive />
        <PresentationScene slide={undefined} isActive />
      </>,
    );

    fireEvent.click(screen.getByTestId("fixture-a-canvas-logical-a"));
    expect(screen.getByTestId("fixture-a-canvas-logical-a")).toHaveTextContent("local 1");

    rerender(
      <>
        <DomSlideRenderer slides={slides} deckLayoutMode="free" isSceneActive={false} />
        <PresentationScene slide={slides[0]} isActive />
      </>,
    );

    expect(screen.getByTestId("fixture-a-canvas-logical-a")).toHaveTextContent("local 1");
    expect(screen.getByTestId("fixture-a-canvas-logical-a")).toHaveAttribute(
      "data-reason",
      "canvas-covered",
    );
    expect(log.activeOwners).toEqual(new Set(["a:presentation:logical-a"]));
    expect(Array.from(ownersByLogicalSlide(log.activeOwners).values()).every((count) => count <= 1))
      .toBe(true);

    const navStart = log.events.length;

    rerender(
      <>
        <DomSlideRenderer slides={slides} deckLayoutMode="free" isSceneActive={false} />
        <PresentationScene slide={slides[1]} isActive />
      </>,
    );

    const navigationEvents = log.events.slice(navStart);
    expect(navigationEvents.indexOf("cleanup:a:presentation:logical-a")).toBeLessThan(
      navigationEvents.indexOf("setup:b:presentation:logical-b"),
    );
    expect(screen.queryByTestId("fixture-a-presentation-logical-a")).not.toBeInTheDocument();
    expect(screen.getByTestId("fixture-b-presentation-logical-b")).toBeInTheDocument();
    expect(log.activeOwners).toEqual(new Set(["b:presentation:logical-b"]));

    rerender(
      <>
        <DomSlideRenderer slides={slides} deckLayoutMode="free" isSceneActive />
        <PresentationScene slide={undefined} isActive />
      </>,
    );

    expect(log.activeOwners).toEqual(
      new Set(["a:canvas:logical-a", "b:canvas:logical-b"]),
    );
    expect(Array.from(ownersByLogicalSlide(log.activeOwners).values()).every((count) => count <= 1))
      .toBe(true);

    unmount();
    expect(log.activeOwners.size).toBe(0);
  });

  it("is StrictMode-safe at settled commits and on unmount", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const onlySlide = slide(
      "strict",
      <InstrumentedSlide instance="strict-owner" log={log} />,
    );
    const { unmount } = render(
      <StrictMode>
        <DomSlideRenderer slides={[onlySlide]} deckLayoutMode="free" isSceneActive />
      </StrictMode>,
    );

    expect(log.activeOwners).toEqual(new Set(["strict:canvas:strict-owner"]));

    unmount();
    expect(log.activeOwners.size).toBe(0);
    expect(log.events.filter((event) => event === "setup:strict:canvas:strict-owner")).toHaveLength(
      2,
    );
    expect(
      log.events.filter((event) => event === "cleanup:strict:canvas:strict-owner"),
    ).toHaveLength(2);
  });

  it("recovers disconnected outgoing content focus to the persistent presentation root", () => {
    const log: FixtureLog = { activeOwners: new Set(), events: [] };
    const slides = [
      slide("a", <InstrumentedSlide instance="a" log={log} />),
      slide("b", <InstrumentedSlide instance="b" log={log} />),
    ];
    const { rerender } = render(<PresentationScene slide={slides[0]} isActive />);
    const outgoing = screen.getByTestId("fixture-a-presentation-a");

    outgoing.focus();
    expect(outgoing).toHaveFocus();

    rerender(<PresentationScene slide={slides[1]} isActive />);

    expect(screen.getByRole("region", { name: "Presentation scene" })).toHaveFocus();
  });
});
