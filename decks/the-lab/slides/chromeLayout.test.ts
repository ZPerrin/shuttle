import { describe, expect, it } from "vitest";
import {
  initialChromeLayout,
  moveItem,
  type ChromeLayoutState,
} from "./chromeLayout";

/** A small two-rail fixture: a bottom bank of three, a left strip of two. */
function fixture(): ChromeLayoutState {
  return {
    rails: [
      { id: "bottom-bank", edge: "bottom", mode: "bank", offset: null, itemIds: ["a", "b", "c"] },
      { id: "left-strip", edge: "left", mode: "strip", offset: 0.3, itemIds: ["x", "y"] },
    ],
  };
}

describe("the-lab chrome layout — initial state", () => {
  it("mints today's consolidated arrangement", () => {
    expect(initialChromeLayout()).toEqual({
      rails: [
        { id: "left-strip", edge: "left", mode: "strip", offset: 0.3, itemIds: ["settings", "arrange"] },
        { id: "bottom-bank", edge: "bottom", mode: "bank", offset: null, itemIds: ["command", "dock"] },
        // The cluster rides its own bottom rail, offset toward the right, so the
        // gap before it is real dockable space between two rails.
        { id: "bottom-cluster", edge: "bottom", mode: "bank", offset: 0.61, itemIds: ["cluster"] },
      ],
    });
  });

  it("returns a fresh state each call (no shared references)", () => {
    const a = initialChromeLayout();
    const b = initialChromeLayout();
    expect(a).not.toBe(b);
    expect(a.rails[0]).not.toBe(b.rails[0]);
  });
});

describe("the-lab chrome layout — moveItem join", () => {
  it("inserts at the target index in another rail and removes from the source", () => {
    const next = moveItem(fixture(), "a", { kind: "join", railId: "left-strip", index: 1 });
    expect(next.rails.find((r) => r.id === "bottom-bank")?.itemIds).toEqual(["b", "c"]);
    expect(next.rails.find((r) => r.id === "left-strip")?.itemIds).toEqual(["x", "a", "y"]);
  });

  it("flips the target rail to strip so the merged tabs ride along together", () => {
    // Joining into the bottom BANK converts it to a strip — merged tabs become
    // one connected ride-along set (open one, the neighbours slide).
    const next = moveItem(fixture(), "x", { kind: "join", railId: "bottom-bank", index: 3 });
    const target = next.rails.find((r) => r.id === "bottom-bank");
    expect(target?.mode).toBe("strip");
    expect(target?.itemIds).toEqual(["a", "b", "c", "x"]);
  });

  it("leaves an already-strip target rail in strip mode when joining", () => {
    const next = moveItem(fixture(), "a", { kind: "join", railId: "left-strip", index: 1 });
    expect(next.rails.find((r) => r.id === "left-strip")?.mode).toBe("strip");
  });

  it("inserts before the first item at index 0", () => {
    const next = moveItem(fixture(), "a", { kind: "join", railId: "left-strip", index: 0 });
    expect(next.rails.find((r) => r.id === "left-strip")?.itemIds).toEqual(["a", "x", "y"]);
  });

  it("appends after the last item at index = length", () => {
    const next = moveItem(fixture(), "a", { kind: "join", railId: "left-strip", index: 2 });
    expect(next.rails.find((r) => r.id === "left-strip")?.itemIds).toEqual(["x", "y", "a"]);
  });

  it("adjusts the index when re-joining the source rail past the old slot", () => {
    // Move "a" (index 0) to sit after "c" — index 3 in the pre-removal run. The
    // removal shifts b,c left, so the mover must land it last, not out of range.
    const next = moveItem(fixture(), "a", { kind: "join", railId: "bottom-bank", index: 3 });
    expect(next.rails.find((r) => r.id === "bottom-bank")?.itemIds).toEqual(["b", "c", "a"]);
  });

  it("re-orders within the source rail before the old slot without adjusting", () => {
    // Move "c" (index 2) to index 0 in the same rail — index is before the slot,
    // so no adjustment; result is c,a,b.
    const next = moveItem(fixture(), "c", { kind: "join", railId: "bottom-bank", index: 0 });
    expect(next.rails.find((r) => r.id === "bottom-bank")?.itemIds).toEqual(["c", "a", "b"]);
  });

  it("deletes a rail left empty by the move", () => {
    const layout: ChromeLayoutState = {
      rails: [
        { id: "solo", edge: "top", mode: "bank", offset: null, itemIds: ["only"] },
        { id: "bank", edge: "bottom", mode: "bank", offset: null, itemIds: ["a"] },
      ],
    };
    const next = moveItem(layout, "only", { kind: "join", railId: "bank", index: 1 });
    expect(next.rails.map((r) => r.id)).toEqual(["bank"]);
    expect(next.rails[0].itemIds).toEqual(["a", "only"]);
  });
});

describe("the-lab chrome layout — moveItem dock", () => {
  it("mints a fresh single-item rail on the target edge, inheriting the source mode", () => {
    const next = moveItem(fixture(), "x", { kind: "dock", edge: "right", offset: 0.5 });
    const docked = next.rails.find((r) => r.itemIds.length === 1 && r.itemIds[0] === "x");
    expect(docked).toMatchObject({ edge: "right", mode: "strip", offset: 0.5, itemIds: ["x"] });
    // Source strip keeps its remaining item.
    expect(next.rails.find((r) => r.id === "left-strip")?.itemIds).toEqual(["y"]);
  });

  it("inherits a bank source's mode when docking", () => {
    const next = moveItem(fixture(), "b", { kind: "dock", edge: "top", offset: 0.2 });
    const docked = next.rails.find((r) => r.itemIds.length === 1 && r.itemIds[0] === "b");
    expect(docked?.mode).toBe("bank");
  });

  it("deletes the source rail when docking its last item", () => {
    const layout: ChromeLayoutState = {
      rails: [{ id: "solo", edge: "bottom", mode: "bank", offset: null, itemIds: ["only"] }],
    };
    const next = moveItem(layout, "only", { kind: "dock", edge: "left", offset: 0.3 });
    expect(next.rails).toHaveLength(1);
    expect(next.rails[0].id).not.toBe("solo");
    expect(next.rails[0]).toMatchObject({ edge: "left", itemIds: ["only"] });
  });
});

describe("the-lab chrome layout — purity", () => {
  it("never mutates the input state", () => {
    const before = fixture();
    const snapshot = JSON.stringify(before);
    moveItem(before, "a", { kind: "join", railId: "left-strip", index: 0 });
    moveItem(before, "x", { kind: "dock", edge: "right", offset: 0.4 });
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it("returns the input unchanged when the item isn't found", () => {
    const before = fixture();
    expect(moveItem(before, "nope", { kind: "join", railId: "bottom-bank", index: 0 })).toBe(before);
  });
});
