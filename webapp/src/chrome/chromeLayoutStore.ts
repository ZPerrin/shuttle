import type { ChromeLayoutState, ChromeRailSpec } from "./chromeLayout";

/**
 * chromeLayoutStore — the dragged arrangement persists across reloads
 * (operator decision 2026-07-21), same localStorage posture as shuttle.theme /
 * shuttle.motion. Loading DEGRADES, never crashes: a payload that fails any
 * structural check — or names an item the app no longer knows — returns null
 * and the caller boots the default arrangement (the address contract's
 * stale-state philosophy).
 */

const STORAGE_KEY = "shuttle.chromeLayout";

const EDGES = new Set(["top", "bottom", "left", "right"]);
const MODES = new Set(["bank", "strip"]);

function isValidRail(value: unknown, knownIds: ReadonlySet<string>): value is ChromeRailSpec {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const rail = value as Record<string, unknown>;
  if (typeof rail.id !== "string" || rail.id.length === 0) {
    return false;
  }
  if (typeof rail.edge !== "string" || !EDGES.has(rail.edge)) {
    return false;
  }
  if (typeof rail.mode !== "string" || !MODES.has(rail.mode)) {
    return false;
  }
  const offsetOk =
    rail.offset === null ||
    (typeof rail.offset === "number" && Number.isFinite(rail.offset) && rail.offset >= 0 && rail.offset <= 1);
  if (!offsetOk) {
    return false;
  }
  if (!Array.isArray(rail.itemIds) || rail.itemIds.length === 0) {
    return false;
  }
  return rail.itemIds.every((id) => typeof id === "string" && knownIds.has(id));
}

/** Parse and validate a stored layout; null means "boot the default". */
export function loadChromeLayout(knownIds: readonly string[]): ChromeLayoutState | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || !Array.isArray((parsed as { rails?: unknown }).rails)) {
    return null;
  }

  const known = new Set(knownIds);
  const rails = (parsed as { rails: unknown[] }).rails;
  if (!rails.every((rail) => isValidRail(rail, known))) {
    return null;
  }

  // One home per item: an id appearing on two rails is a corrupt state.
  const seen = new Set<string>();
  for (const rail of rails as ChromeRailSpec[]) {
    for (const id of rail.itemIds) {
      if (seen.has(id)) {
        return null;
      }
      seen.add(id);
    }
  }

  // Rail ids must be unique too — moveItem addresses rails by id.
  const railIds = new Set((rails as ChromeRailSpec[]).map((rail) => rail.id));
  if (railIds.size !== rails.length) {
    return null;
  }

  // AppChrome's registry never mints a "bank" rail anymore (join always
  // forces "strip", dock only ever inherits a strip source) — normalize any
  // stale "bank" mode from an older stored layout to "strip" on read.
  return {
    rails: (rails as ChromeRailSpec[]).map((rail) =>
      rail.mode === "bank" ? { ...rail, mode: "strip" } : rail,
    ),
  };
}

export function saveChromeLayout(layout: ChromeLayoutState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Storage unavailable (private mode, quota) — the session still works.
  }
}

export function clearChromeLayout(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
