import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RouteRibbon } from "./RouteRibbon";
import type { RouteWaypoint } from "./routePath";

const waypoints: RouteWaypoint[] = [
  { frameId: "a-frame-001", label: "a frame 001", x: 480, y: 596 },
  { frameId: "b-frame-001", label: "b frame 001", x: 1680, y: 716 },
  { frameId: "c-frame-001", label: "c frame 001", x: 2880, y: 596 },
];

describe("RouteRibbon", () => {
  it("renders nothing for an empty route", () => {
    const { container } = render(<RouteRibbon waypoints={[]} activeIndex={0} scale={1} />);

    expect(container.querySelector(".route-ribbon")).toBeNull();
  });

  it("renders a numbered, statused marker per stop and a smooth path", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={1} scale={1} />);

    const markers = screen.getAllByRole("button");
    expect(markers).toHaveLength(3);
    expect(markers[0]).toHaveAccessibleName("Route stop 1: a frame 001");
    expect(markers[0]).toHaveAttribute("data-route-stop-status", "visited");
    expect(markers[1]).toHaveAttribute("data-route-stop-status", "current");
    expect(markers[1]).toHaveAttribute("aria-current", "step");
    expect(markers[2]).toHaveAttribute("data-route-stop-status", "upcoming");
    expect(markers[0]).toHaveTextContent("1");
    expect(markers[2]).toHaveTextContent("3");

    const path = document.querySelector(".route-ribbon-path");
    expect(path?.getAttribute("d")).toMatch(/^M /);
    expect(path?.getAttribute("d")).toContain("C ");
  });

  it("skips the path but keeps the marker for a single-stop route", () => {
    render(<RouteRibbon waypoints={[waypoints[0]]} activeIndex={0} scale={1} />);

    expect(document.querySelector(".route-ribbon-path")).toBeNull();
    expect(screen.getByRole("button")).toHaveAccessibleName("Route stop 1: a frame 001");
  });

  it("counter-scales stroke and marker size against the camera zoom", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={0} scale={0.5} />);

    const circle = document.querySelector(".route-ribbon-marker circle");
    expect(circle?.getAttribute("r")).toBe("28");
    expect(document.querySelector(".route-ribbon-path")?.getAttribute("stroke-width")).toBe("5");
  });

  it("caps marker growth at far zoom-out so markers stay dots, not blobs", () => {
    render(<RouteRibbon waypoints={waypoints} activeIndex={0} scale={0.1} />);

    expect(document.querySelector(".route-ribbon-marker circle")?.getAttribute("r")).toBe("44");
  });

  it("reports marker activation by frame id for click and keyboard", () => {
    const onWaypointClick = vi.fn();
    render(
      <RouteRibbon
        waypoints={waypoints}
        activeIndex={0}
        scale={1}
        onWaypointClick={onWaypointClick}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Route stop 2: b frame 001" }));
    expect(onWaypointClick).toHaveBeenCalledWith("b-frame-001");

    fireEvent.keyDown(screen.getByRole("button", { name: "Route stop 3: c frame 001" }), {
      key: "Enter",
    });
    expect(onWaypointClick).toHaveBeenCalledWith("c-frame-001");
  });
});
