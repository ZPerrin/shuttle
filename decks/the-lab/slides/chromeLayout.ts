import type { ChromeEdge, ChromeRailMode } from "./ChromeSystem";

/**
 * chromeLayout — the bench chrome as DATA (owned by ChromeLabSlide).
 *
 * A pane's chrome is a set of RAILS, each pinned to one edge in one mode, each
 * holding an ordered run of item ids. The item ids resolve against the slide's
 * ITEM REGISTRY (see ChromeLabSlide.tsx) at render time; this module knows only
 * the arrangement, never the content — so moving a tab between edges is a pure
 * data edit here, not a markup rewrite (the cohesion contract ChromeSystem
 * already promises: "a rail renders an ordered set").
 *
 * The movers are PURE: they never mutate their input, always return a fresh
 * state. The drag controller (a later unit) turns a resolved drop into one
 * moveItem call; this module is unit-tested on its own (chromeLayout.test.ts).
 */

export type ChromeRailSpec = {
  id: string;
  edge: ChromeEdge;
  mode: ChromeRailMode; // "bank" | "strip"
  /** 0..1 fraction along the edge (left→right, top→bottom); null = the edge's
   *  current default position (bottom bank flush inline, side strip top 30%). */
  offset: number | null;
  itemIds: string[];
};

export type ChromeLayoutState = { rails: ChromeRailSpec[] };

/** The bench's starting arrangement — both panes, matching today's consolidated
 *  variant exactly: a left-edge STRIP (settings mark + arrange, ride-along) at
 *  30% down, a bottom BANK (command + dock, flush inline at the left), and the
 *  display cluster on its OWN bottom rail floated toward the right.
 *
 *  The cluster gets its own rail so the space between it and the command/dock
 *  bank is REAL dockable gap between two rails — the drag UI can hint a detached
 *  drop there — instead of a `margin-left:auto` float inside a single rail (which
 *  made the whole rail's union span the edge and swallowed every bottom drop).
 *  Its offset lands the tab where the old float did: right edge ~1rem inside the
 *  pane. Derived for the bench's measured pane layout width of 431px (canonical
 *  960x540 slide, two panes) — the 136px-wide cluster tab sits 1rem (16px) from
 *  the right, so its left edge wants x≈279; a bottom bank rail insets its content
 *  1rem from the offset, so offset = (279 − 16) / 431 ≈ 0.61. */
export function initialChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        offset: 0.3,
        itemIds: ["settings", "arrange"],
      },
      {
        id: "bottom-bank",
        edge: "bottom",
        mode: "bank",
        offset: null,
        itemIds: ["command", "dock"],
      },
      {
        id: "bottom-cluster",
        edge: "bottom",
        mode: "bank",
        offset: 0.61,
        itemIds: ["cluster"],
      },
    ],
  };
}

/** Where a moved item lands: onto an existing rail at an index (`join`), or as a
 *  fresh detached rail on an edge at a fraction (`dock`). */
export type MoveTarget =
  | { kind: "join"; railId: string; index: number }
  | { kind: "dock"; edge: ChromeEdge; offset: number };

/** A stable id for the single-item rail a `dock` mints. The item lives in exactly
 *  one rail, so keying on it keeps the id unique and the mover deterministic. */
function dockRailId(edge: ChromeEdge, itemId: string): string {
  return `dock-${edge}-${itemId}`;
}

/**
 * Pure mover — returns a NEW state, never mutates. Removes the item from its
 * source rail; a rail left empty is dropped. `join` inserts at the target index
 * (adjusting it when source === target and the removal shifts the run left) AND
 * flips the target rail to "strip" mode — merged tabs become one connected
 * ride-along set (open one, the neighbours slide along). `dock` mints a fresh
 * single-item rail on the edge at the offset, inheriting the SOURCE rail's mode.
 * An item that isn't found is a no-op (the input is returned).
 */
export function moveItem(
  layout: ChromeLayoutState,
  itemId: string,
  target: MoveTarget,
): ChromeLayoutState {
  // Locate the source rail and the item's index within it.
  let srcRailId: string | null = null;
  let srcIndex = -1;
  let srcMode: ChromeRailMode = "bank";
  for (const rail of layout.rails) {
    const i = rail.itemIds.indexOf(itemId);
    if (i >= 0) {
      srcRailId = rail.id;
      srcIndex = i;
      srcMode = rail.mode;
      break;
    }
  }
  if (srcRailId === null) {
    return layout;
  }

  // Pull the item from its source rail (every rail is copied fresh).
  const pruned = layout.rails.map((rail) =>
    rail.id === srcRailId
      ? { ...rail, itemIds: rail.itemIds.filter((id) => id !== itemId) }
      : { ...rail, itemIds: rail.itemIds.slice() },
  );

  if (target.kind === "join") {
    // When re-joining the source rail, the removal already shifted every item
    // after the old slot down by one — so a target index past that slot must
    // step back to still mean the same gap.
    let index = target.index;
    if (target.railId === srcRailId && srcIndex < target.index) {
      index -= 1;
    }
    const joined = pruned.map((rail) => {
      if (rail.id !== target.railId) {
        return rail;
      }
      const next = rail.itemIds.slice();
      next.splice(Math.max(0, Math.min(index, next.length)), 0, itemId);
      // Merging tabs makes them one ride-along set — force the target to strip.
      const strip: ChromeRailMode = "strip";
      return { ...rail, mode: strip, itemIds: next };
    });
    return { rails: joined.filter((rail) => rail.itemIds.length > 0) };
  }

  // dock — a fresh single-item rail on the target edge, source's mode inherited.
  const kept = pruned.filter((rail) => rail.itemIds.length > 0);
  const docked: ChromeRailSpec = {
    id: dockRailId(target.edge, itemId),
    edge: target.edge,
    mode: srcMode,
    offset: target.offset,
    itemIds: [itemId],
  };
  return { rails: [...kept, docked] };
}
