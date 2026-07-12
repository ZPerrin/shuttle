---
kind: plan
status: living
updated: 2026-07-11
---
# Deck Write-Back Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deck edits made in the app (route reorder, orphaning, splice-back, `[`/`]`, stop removal, frame append) persist into `decks/<id>/deck.layout.json` via the File System Access API, and the loader merges that sidecar back over the authored deck — per `docs/specs/2026-07-11-deck-write-back-design.md`.

**Architecture:** A pure module `src/workbench/deckLayout.ts` owns sidecar serialization (`serializeDeckLayout`) and merge (`applyDeckLayout`). `src/persistence/deckWriteBack.ts` owns all FSA contact: directory handle, connect validation, per-deck debounced + chained writes, and an `off/on/error` status store. `src/decks/registry.ts` gains a third eager glob for sidecars and merges them at build. `App` fans its existing route-commit handlers into a dedupe-guarded `syncDeckLayouts`, owns the "Connect decks folder" palette command, and surfaces status through a `Persist` chip in `WorkbenchChrome`. Two load-path fixes make orphans round-trip: `composeGlobalStage` stops re-appending unrouted scenes, and `App` seeds `routeFrameIds` only from routed scenes.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library (jsdom, mocked FSA handles, fake timers), Vite eager globs.

**Gate:** `npx tsc -b && npx vitest run` before every commit (201 green at plan start; it only goes up).

**Execution notes (orchestrator):** Wave 1 = Tasks 1, 2, 3 (file-disjoint — fan out). Wave 2 = Tasks 4, 5 (file-disjoint; the Task 5 agent continues into Task 6, which depends on it and shares context). Task 7 is serial after everything (App.tsx/App.test.tsx are the integration seam). Task 8 is orchestrator-owned. The orchestrator owns the full gate, staging, and commits.

**Known spec nuance (do not "fix" during implementation):** `server.watch.ignored` (Task 8) means sidecar edits are invisible to the dev server until it restarts — not just until a browser reload, as the spec suggests. Accepted for v1: the sidecar always equals the state the app just committed, so in-session staleness is unobservable. Surface in the final report.

---

### Task 1: `deckLayout` pure module — serialize + merge

**Files:**
- Create: `src/workbench/deckLayout.ts`
- Test: `src/workbench/deckLayout.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/workbench/deckLayout.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import type { Deck } from "../decks/types";
import type { CameraFrame } from "./canvasModel";
import { applyDeckLayout, DECK_LAYOUT_VERSION, serializeDeckLayout } from "./deckLayout";

function makeDeck(id: string, sceneIds: string[]): Deck {
  return {
    id,
    title: id,
    scenes: sceneIds.map((sceneId, index) => ({
      id: sceneId,
      kind: "custom",
      x: index * 1000,
      y: 0,
      width: 960,
      height: 540,
      title: sceneId,
    })),
    cameraTargets: sceneIds.map((sceneId, index) => ({
      id: sceneId,
      x: index * 1000 + 480,
      y: 270,
      scale: 1,
    })),
    route: [...sceneIds],
  };
}

function frameFor(sceneId: string, suffix = "001"): CameraFrame {
  return {
    id: `${sceneId}-frame-${suffix}`,
    sceneId,
    label: `${sceneId} frame ${suffix}`,
    target: { id: `${sceneId}-frame-${suffix}`, x: 0, y: 0, scale: 1 },
  };
}

describe("serializeDeckLayout", () => {
  it("maps the frame route to scene ids in stop order", () => {
    const deck = makeDeck("demo", ["a", "b", "c"]);
    const frames = ["a", "b", "c"].map((id) => frameFor(id));

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["c-frame-001", "a-frame-001", "b-frame-001"],
      }),
    ).toEqual({ version: DECK_LAYOUT_VERSION, route: ["c", "a", "b"] });
  });

  it("filters a composed route down to the deck's own scenes", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("x"), frameFor("b")];

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["x-frame-001", "b-frame-001", "a-frame-001"],
      }).route,
    ).toEqual(["b", "a"]);
  });

  it("collapses a scene with several route stops to its first stop", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("a", "002"), frameFor("b")];

    expect(
      serializeDeckLayout({
        deck,
        frames,
        routeFrameIds: ["a-frame-001", "b-frame-001", "a-frame-002"],
      }).route,
    ).toEqual(["a", "b"]);
  });

  it("keeps framed scenes that left the route out of the sidecar route", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const frames = [frameFor("a"), frameFor("b")];

    expect(
      serializeDeckLayout({ deck, frames, routeFrameIds: ["b-frame-001"] }).route,
    ).toEqual(["b"]);
  });

  it("persists an emptied route as an explicit empty override", () => {
    const deck = makeDeck("demo", ["a"]);

    expect(
      serializeDeckLayout({ deck, frames: [frameFor("a")], routeFrameIds: [] }),
    ).toEqual({ version: DECK_LAYOUT_VERSION, route: [] });
  });
});

describe("applyDeckLayout", () => {
  it("replaces the authored route", () => {
    const deck = makeDeck("demo", ["a", "b", "c"]);

    expect(applyDeckLayout(deck, { version: 1, route: ["c", "a"] }).route).toEqual(["c", "a"]);
  });

  it("drops stale scene ids from the sidecar route", () => {
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 1, route: ["b", "ghost", "a"] }).route).toEqual([
      "b",
      "a",
    ]);
  });

  it("applies per-scene position overrides from hand-authored sidecars", () => {
    const deck = makeDeck("demo", ["a", "b"]);
    const merged = applyDeckLayout(deck, {
      version: 1,
      route: ["a", "b"],
      scenes: { b: { x: 4800, y: 320 } },
    });

    expect(merged.scenes.find((scene) => scene.id === "b")).toMatchObject({ x: 4800, y: 320 });
    expect(merged.scenes.find((scene) => scene.id === "a")).toMatchObject({ x: 0, y: 0 });
  });

  it("ignores malformed position overrides", () => {
    const deck = makeDeck("demo", ["a"]);
    const merged = applyDeckLayout(deck, {
      version: 1,
      route: ["a"],
      scenes: { a: { x: "left", y: 320 } },
    });

    expect(merged.scenes[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("keeps the authored route when the sidecar omits one", () => {
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 1 }).route).toEqual(["a", "b"]);
  });

  it("warns and loads as authored for an unknown version", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a", "b"]);

    expect(applyDeckLayout(deck, { version: 2, route: ["b"] })).toEqual(deck);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("warns and loads as authored for a non-object sidecar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const deck = makeDeck("demo", ["a"]);

    expect(applyDeckLayout(deck, ["not", "a", "sidecar"])).toEqual(deck);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/workbench/deckLayout.test.ts`
Expected: FAIL — cannot resolve `./deckLayout`.

- [ ] **Step 3: Implement the module**

Create `src/workbench/deckLayout.ts`:

```ts
import type { Deck } from "../decks/types";
import type { SceneDefinition } from "../scenes/types";
import type { CameraFrame } from "./canvasModel";

export const DECK_LAYOUT_VERSION = 1;

export type DeckLayoutSidecar = {
  version: typeof DECK_LAYOUT_VERSION;
  route: string[];
  /** Reserved for a future deck-local authoring view; read-side only in v1. */
  scenes?: Record<string, { x: number; y: number }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Project the app's frame route into one deck's sidecar vocabulary: scene
 * ids in stop order, filtered to the deck's own scenes so a composed
 * global-stage route persists per deck. A scene with several route stops
 * collapses to its first stop (the sidecar has no frame concept).
 */
export function serializeDeckLayout({
  deck,
  frames,
  routeFrameIds,
}: {
  deck: Deck;
  frames: CameraFrame[];
  routeFrameIds: string[];
}): DeckLayoutSidecar {
  const sceneIdByFrameId = new Map(frames.map((frame) => [frame.id, frame.sceneId]));
  const deckSceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const route: string[] = [];

  for (const frameId of routeFrameIds) {
    const sceneId = sceneIdByFrameId.get(frameId);

    if (sceneId && deckSceneIds.has(sceneId) && !route.includes(sceneId)) {
      route.push(sceneId);
    }
  }

  return { version: DECK_LAYOUT_VERSION, route };
}

/**
 * Merge a UI-owned sidecar over an authored deck. An unknown version or a
 * non-object sidecar warns and leaves the deck as authored; stale scene ids
 * drop silently; a missing route keeps the authored route.
 */
export function applyDeckLayout(deck: Deck, sidecar: unknown): Deck {
  if (!isRecord(sidecar) || sidecar.version !== DECK_LAYOUT_VERSION) {
    console.warn(
      `[shuttle] ignoring deck.layout.json for "${deck.id}": expected version ${DECK_LAYOUT_VERSION}`,
    );
    return deck;
  }

  const sceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const route = Array.isArray(sidecar.route)
    ? sidecar.route.filter(
        (sceneId): sceneId is string => typeof sceneId === "string" && sceneIds.has(sceneId),
      )
    : deck.route;
  const overrides = isRecord(sidecar.scenes) ? sidecar.scenes : {};
  const scenes = deck.scenes.map((scene): SceneDefinition => {
    const override = overrides[scene.id];

    return isRecord(override) && typeof override.x === "number" && typeof override.y === "number"
      ? { ...scene, x: override.x, y: override.y }
      : scene;
  });

  return { ...deck, route, scenes };
}
```

Note: the spec sketches `serializeDeckLayout({ deck, scenes, routeFrameIds, frames })`; the `scenes` parameter is omitted here because v1 serialization is route-only and scene positions are never written (the spec's own "write-side" table). Do not add unused parameters.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/workbench/deckLayout.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Gate + commit (orchestrator)**

Run: `npx tsc -b && npx vitest run`
Commit: `feat(workbench): pure deck.layout.json serialize and merge`

---

### Task 2: `Persist` chip in WorkbenchChrome

**Files:**
- Modify: `src/app/WorkbenchChrome.tsx`
- Test: `src/app/WorkbenchChrome.test.tsx`

The chip is presentational only; the union type is declared inline so chrome does not import the persistence module.

- [ ] **Step 1: Write the failing tests**

Append to the `describe("WorkbenchChrome")` block in `src/app/WorkbenchChrome.test.tsx`:

```tsx
  it("shows write-back state in the persist chip", () => {
    render(
      <WorkbenchChrome
        isVisible
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
        persistStatus="error"
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persisterror");
  });

  it("defaults the persist chip to off", () => {
    render(
      <WorkbenchChrome
        isVisible
        presentationId="self-demo"
        activeSceneId="origin"
        routeIndex={0}
        routeTotal={0}
        scaleBand="map"
        viewport={{ x: 0, y: 0, scale: 1 }}
      />,
    );

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Persistoff");
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/app/WorkbenchChrome.test.tsx`
Expected: FAIL — no "Persist" text rendered (and a TS error on the unknown prop).

- [ ] **Step 3: Implement**

In `src/app/WorkbenchChrome.tsx`, add to `WorkbenchChromeProps`:

```ts
  persistStatus?: "off" | "on" | "error";
```

Add `persistStatus = "off",` to the destructured props, and render a new stat after the `Band` stat (the last `<div className="workbench-stat">` in the `<dl>`):

```tsx
        <div className="workbench-stat">
          <dt>Persist</dt>
          <dd>{persistStatus}</dd>
        </div>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/app/WorkbenchChrome.test.tsx`
Expected: PASS.

- [ ] **Step 5: Gate + commit (orchestrator)**

Commit: `feat(app): persist chip in the workbench readout`

---

### Task 3: Orphan-faithful load path

Deck route membership (which the sidecar will own) must survive a load. Today two places re-route unrouted scenes: `composeGlobalStage` appends every scene missing from a deck route, and `App` seeds `routeFrameIds` from all frames. Both defeat persisted orphans.

**Files:**
- Modify: `src/decks/globalStage.ts:52-56`
- Modify: `src/App.tsx:325`
- Test: `src/decks/globalStage.test.ts`, `src/App.test.tsx`

- [ ] **Step 1: Write the failing tests**

Append to `describe("composeGlobalStage")` in `src/decks/globalStage.test.ts`:

```ts
  it("keeps scenes a deck routes out as orphans instead of re-appending them", () => {
    const demo = getDeck("demo")!;
    const instrument = getDeck("instrument")!;
    const stage = composeGlobalStage([{ ...demo, route: demo.route.slice(1) }, instrument]);

    expect(stage.route).toEqual([...demo.route.slice(1), ...instrument.route]);
    expect(stage.scenes.map((scene) => scene.id)).toContain(demo.route[0]);
  });
```

Append inside the top-level `describe` in `src/App.test.tsx` (uses the existing injected-deck pattern):

```tsx
  it("loads scenes missing from the deck route as framed orphans off the chain", () => {
    render(<App deck={{ ...workbenchDeck, route: ["origin", "annotation", "data", "media"] }} />);

    expect(screen.getByTestId("canvas-state-readout")).toHaveTextContent("Route1/4");
    expect(document.querySelector('[data-edge-from="custom"]')).toBeNull();
    expect(document.querySelector('[data-edge-to="custom"]')).toBeNull();
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/decks/globalStage.test.ts src/App.test.tsx`
Expected: the two new tests FAIL (`Route1/5`; a `custom` edge exists; stage route re-appends the orphan). All existing tests still pass.

- [ ] **Step 3: Implement**

In `src/decks/globalStage.ts`, replace the composed `route` value (currently the filter plus an append of unrouted scene ids):

```ts
    // Route membership is deck-authored (and sidecar-merged upstream):
    // scenes a deck leaves off its route stay orphans on the composed stage
    // instead of being re-appended as trailing stops.
    route: route.filter((sceneId) => scenesById.has(sceneId)),
```

In `src/App.tsx`, replace the `routeFrameIds` initializer:

```ts
  const [routeFrameIds, setRouteFrameIds] = useState(() => {
    const routedSceneIds = new Set(activeDeck.route);

    return initialFrames
      .filter((frame) => routedSceneIds.has(frame.sceneId))
      .map((frame) => frame.id);
  });
```

(`framesForDeck` still frames every camera target, so orphans stay framed — off the chain but splice-able.)

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS. If any existing test asserted trailing unrouted stops, stop and report — that is a behavior conflict to surface, not silently rewrite.

- [ ] **Step 5: Gate + commit (orchestrator)**

Commit: `fix(decks): route membership survives load; orphans stay off the chain`

---

### Task 4: Registry merges `deck.layout.json` sidecars

**Files:**
- Modify: `src/decks/registry.ts`
- Test: `src/decks/registry.test.ts`

Depends on Task 1 (`applyDeckLayout`).

- [ ] **Step 1: Write the failing tests**

In `src/decks/registry.test.ts`, extend the imports and add a fixture builder plus a new describe block:

```ts
import { describe, expect, it, vi } from "vitest";
import {
  buildDecks,
  DEFAULT_DECK_ID,
  deckCatalog,
  getDeck,
  resolveActiveDeckId,
} from "./registry";
```

```ts
function fixtureModules(layout?: unknown) {
  const scenes = ["a", "b", "c"].map((id, index) => ({
    id,
    kind: "custom" as const,
    x: index * 1000,
    y: 0,
    width: 960,
    height: 540,
    title: id.toUpperCase(),
  }));

  return {
    metas: {
      "../../decks/fixture/deck.meta.json": { default: { id: "fixture", title: "Fixture" } },
    },
    contents: {
      "../../decks/fixture/index.ts": {
        default: {
          scenes,
          cameraTargets: scenes.map((scene) => ({
            id: scene.id,
            x: scene.x + 480,
            y: 270,
            scale: 1,
          })),
          route: ["a", "b", "c"],
        },
      },
    },
    layouts:
      layout === undefined
        ? {}
        : { "../../decks/fixture/deck.layout.json": { default: layout } },
  };
}

describe("deck.layout.json sidecar merge", () => {
  it("reorders and orphans a deck's scenes from its sidecar", () => {
    const { metas, contents, layouts } = fixtureModules({
      version: 1,
      route: ["c", "a"],
      scenes: { b: { x: 4800, y: 320 } },
    });
    const fixture = buildDecks(metas, contents, layouts).fixture;

    expect(fixture.route).toEqual(["c", "a"]);
    expect(fixture.scenes.find((scene) => scene.id === "b")).toMatchObject({ x: 4800, y: 320 });
  });

  it("drops sidecar route ids for scenes the deck no longer has", () => {
    const { metas, contents, layouts } = fixtureModules({ version: 1, route: ["c", "ghost", "a"] });

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["c", "a"]);
  });

  it("falls back to the authored deck for a malformed sidecar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { metas, contents, layouts } = fixtureModules({ version: 99, route: ["c"] });

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["a", "b", "c"]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("builds decks untouched when no sidecar exists", () => {
    const { metas, contents, layouts } = fixtureModules();

    expect(buildDecks(metas, contents, layouts).fixture.route).toEqual(["a", "b", "c"]);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/decks/registry.test.ts`
Expected: FAIL — `buildDecks` is not exported.

- [ ] **Step 3: Implement**

In `src/decks/registry.ts`:

Add the sidecar glob beside the two existing globs:

```ts
const layoutModules = import.meta.glob<{ default: unknown }>(
  "../../decks/*/deck.layout.json",
  { eager: true },
);
```

Import the merge:

```ts
import { applyDeckLayout } from "../workbench/deckLayout";
```

Export `buildDecks` with the module maps as parameters (body otherwise unchanged), merging the sidecar last:

```ts
type ModuleMap<T> = Record<string, { default: T }>;

export function buildDecks(
  metas: ModuleMap<DeckMeta>,
  contents: ModuleMap<DeckContent>,
  layouts: ModuleMap<unknown> = {},
): Record<string, Deck> {
  const decks: Record<string, Deck> = {};

  for (const [path, module] of Object.entries(metas)) {
    // ...existing folder/meta/content validation, with `contents` in place of
    // `contentModules`...

    const layoutEntry = Object.entries(layouts).find(
      ([layoutPath]) => folderFromPath(layoutPath) === folder,
    );
    const authored: Deck = { ...meta, ...contentEntry[1].default };

    decks[meta.id] = layoutEntry ? applyDeckLayout(authored, layoutEntry[1].default) : authored;
  }

  return decks;
}

const decks = buildDecks(metaModules, contentModules, layoutModules);
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/decks/registry.test.ts`
Expected: PASS. The pre-existing assertion `deck.route === sceneIds` still holds because the repo ships no sidecar files.

- [ ] **Step 5: Gate + commit (orchestrator)**

Commit: `feat(decks): registry merges deck.layout.json sidecars at build`

---

### Task 5: `deckWriteBack` FSA module

**Files:**
- Create: `src/persistence/deckWriteBack.ts`
- Modify: `src/globals.d.ts` (Window.showDirectoryPicker declaration)
- Test: `src/persistence/deckWriteBack.test.ts`

Depends on Task 1 (the `DeckLayoutSidecar` type). No React, no deck knowledge beyond ids.

- [ ] **Step 1: Declare the FSA entry point**

Append to `src/globals.d.ts`:

```ts
// File System Access API entry point (Chromium only; absent in Firefox and
// Safari). The handle types themselves come from lib.dom.
interface Window {
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
}
```

Contingency: if `npx tsc -b` reports that `FileSystemDirectoryHandle.getDirectoryHandle`, `getFileHandle`, or `FileSystemFileHandle.createWritable` are missing from the project's TS lib, declare minimal structural interfaces for exactly the used members in `src/persistence/deckWriteBack.ts` instead of loosening tsconfig.

- [ ] **Step 2: Write the failing tests**

Create `src/persistence/deckWriteBack.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectDecksFolder,
  DECK_WRITE_DEBOUNCE_MS,
  getWriteBackStatus,
  isWriteBackConnected,
  isWriteBackSupported,
  persistDeckLayout,
  resetWriteBackForTests,
  subscribeWriteBackStatus,
} from "./deckWriteBack";

type FakeDirectory = ReturnType<typeof createFakeDecksDirectory>;

function createFakeDecksDirectory(initial: Record<string, Record<string, string>>) {
  const files: Record<string, Record<string, string>> = structuredClone(initial);
  const writes: Array<{ path: string; content: string }> = [];
  let failNextWrite = false;

  const handle = {
    getDirectoryHandle: async (name: string) => {
      if (!files[name]) {
        throw new DOMException(`${name} not found`, "NotFoundError");
      }

      return {
        getFileHandle: async (fileName: string, options?: { create?: boolean }) => {
          if (files[name][fileName] === undefined && !options?.create) {
            throw new DOMException(`${fileName} not found`, "NotFoundError");
          }

          return {
            createWritable: async () => {
              if (failNextWrite) {
                failNextWrite = false;
                throw new DOMException("permission revoked", "NotAllowedError");
              }

              let buffer = "";

              return {
                write: async (data: string) => {
                  buffer += data;
                },
                close: async () => {
                  files[name][fileName] = buffer;
                  writes.push({ path: `${name}/${fileName}`, content: buffer });
                },
              };
            },
          };
        },
      };
    },
  } as unknown as FileSystemDirectoryHandle;

  return {
    handle,
    files,
    writes,
    failNextWrite: () => {
      failNextWrite = true;
    },
  };
}

async function connect(directory: FakeDirectory, deckIds = ["demo"]) {
  window.showDirectoryPicker = vi.fn(async () => directory.handle);

  return connectDecksFolder(deckIds);
}

describe("deckWriteBack", () => {
  beforeEach(() => {
    resetWriteBackForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.showDirectoryPicker;
    vi.restoreAllMocks();
  });

  it("is unsupported without a directory picker and connect resolves false", async () => {
    expect(isWriteBackSupported()).toBe(false);
    await expect(connectDecksFolder(["demo"])).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
  });

  it("connects a directory that contains a registered deck folder", async () => {
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });

    await expect(connect(directory)).resolves.toBe(true);
    expect(isWriteBackConnected()).toBe(true);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("rejects a directory that holds none of the registered decks", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ unrelated: {} });

    await expect(connect(directory)).resolves.toBe(false);
    expect(isWriteBackConnected()).toBe(false);
    expect(getWriteBackStatus()).toBe("off");
    expect(warn).toHaveBeenCalled();
  });

  it("treats a dismissed picker as no connection", async () => {
    window.showDirectoryPicker = vi.fn(async () => {
      throw new DOMException("dismissed", "AbortError");
    });

    await expect(connectDecksFolder(["demo"])).resolves.toBe(false);
  });

  it("ignores persist calls until a folder is connected", async () => {
    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(getWriteBackStatus()).toBe("off");
  });

  it("debounces a burst into one pretty-printed write of the latest layout", async () => {
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    persistDeckLayout("demo", { version: 1, route: ["a", "b"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS / 2);
    persistDeckLayout("demo", { version: 1, route: ["b", "a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(1);
    expect(directory.writes[0].path).toBe("demo/deck.layout.json");
    expect(directory.writes[0].content).toBe(
      `${JSON.stringify({ version: 1, route: ["b", "a"] }, null, 2)}\n`,
    );
  });

  it("marks a failed write as an error and retries it on the next commit", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    directory.failNextWrite();
    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(getWriteBackStatus()).toBe("error");
    expect(directory.writes).toHaveLength(0);
    expect(warn).toHaveBeenCalled();

    persistDeckLayout("demo", { version: 1, route: ["a"] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(1);
    expect(getWriteBackStatus()).toBe("on");
  });

  it("warns and skips decks whose folder is missing without scaffolding it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });
    await connect(directory);

    persistDeckLayout("ghost", { version: 1, route: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(directory.writes).toHaveLength(0);
    expect(directory.files.ghost).toBeUndefined();
    expect(getWriteBackStatus()).toBe("on");
    expect(warn).toHaveBeenCalled();
  });

  it("notifies status subscribers on transitions", async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeWriteBackStatus(() => seen.push(getWriteBackStatus()));
    const directory = createFakeDecksDirectory({ demo: { "deck.meta.json": "{}" } });

    await connect(directory);
    directory.failNextWrite();
    persistDeckLayout("demo", { version: 1, route: [] });
    await vi.advanceTimersByTimeAsync(DECK_WRITE_DEBOUNCE_MS * 2);

    expect(seen).toEqual(["on", "error"]);
    unsubscribe();
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/persistence/deckWriteBack.test.ts`
Expected: FAIL — cannot resolve `./deckWriteBack`.

- [ ] **Step 4: Implement the module**

Create `src/persistence/deckWriteBack.ts`:

```ts
import type { DeckLayoutSidecar } from "../workbench/deckLayout";

export type WriteBackStatus = "off" | "on" | "error";

export const DECK_WRITE_DEBOUNCE_MS = 500;

let directoryHandle: FileSystemDirectoryHandle | null = null;
let status: WriteBackStatus = "off";
const statusListeners = new Set<() => void>();
const pendingLayouts = new Map<string, DeckLayoutSidecar>();
const writeTimers = new Map<string, number>();
// Writes chain onto one promise so debounced flushes never interleave.
let writeChain: Promise<void> = Promise.resolve();

function setStatus(next: WriteBackStatus): void {
  if (status === next) {
    return;
  }

  status = next;
  for (const listener of statusListeners) {
    listener();
  }
}

export function isWriteBackSupported(): boolean {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

export function isWriteBackConnected(): boolean {
  return directoryHandle !== null;
}

export function getWriteBackStatus(): WriteBackStatus {
  return status;
}

export function subscribeWriteBackStatus(listener: () => void): () => void {
  statusListeners.add(listener);

  return () => {
    statusListeners.delete(listener);
  };
}

async function containsDeckFolder(
  handle: FileSystemDirectoryHandle,
  deckIds: string[],
): Promise<boolean> {
  for (const deckId of deckIds) {
    try {
      const deckDirectory = await handle.getDirectoryHandle(deckId);

      await deckDirectory.getFileHandle("deck.meta.json");
      return true;
    } catch {
      // Keep probing; any one registered deck folder validates the pick.
    }
  }

  return false;
}

/**
 * Ask the user for the decks folder. Resolves true when a directory holding
 * at least one registered deck folder was connected; the handle lives in
 * memory for the session only.
 */
export async function connectDecksFolder(deckIds: string[]): Promise<boolean> {
  if (!isWriteBackSupported()) {
    return false;
  }

  let handle: FileSystemDirectoryHandle;

  try {
    handle = await window.showDirectoryPicker!({ mode: "readwrite" });
  } catch {
    return false;
  }

  if (!(await containsDeckFolder(handle, deckIds))) {
    console.warn(
      "[shuttle] the picked folder holds none of the registered decks; connection rejected",
    );
    return false;
  }

  directoryHandle = handle;
  setStatus("on");
  return true;
}

/**
 * Queue a debounced write of decks/<id>/deck.layout.json. A no-op until a
 * folder is connected. A failed write keeps its layout pending; any later
 * flush retries it.
 */
export function persistDeckLayout(deckId: string, layout: DeckLayoutSidecar): void {
  if (!directoryHandle) {
    return;
  }

  pendingLayouts.set(deckId, layout);
  const timer = writeTimers.get(deckId);

  if (timer !== undefined) {
    window.clearTimeout(timer);
  }

  writeTimers.set(
    deckId,
    window.setTimeout(() => {
      writeTimers.delete(deckId);
      flushPendingLayouts();
    }, DECK_WRITE_DEBOUNCE_MS),
  );
}

function flushPendingLayouts(): void {
  writeChain = writeChain.then(async () => {
    if (!directoryHandle) {
      return;
    }

    for (const [deckId, layout] of [...pendingLayouts]) {
      if (writeTimers.has(deckId)) {
        // Still debouncing its own burst; its timer will flush it.
        continue;
      }

      let deckDirectory: FileSystemDirectoryHandle;

      try {
        deckDirectory = await directoryHandle.getDirectoryHandle(deckId);
      } catch {
        // The app never scaffolds deck folders.
        console.warn(
          `[shuttle] no "${deckId}" folder in the connected decks directory; skipping write-back`,
        );
        pendingLayouts.delete(deckId);
        continue;
      }

      try {
        const file = await deckDirectory.getFileHandle("deck.layout.json", { create: true });
        const writable = await file.createWritable();

        await writable.write(`${JSON.stringify(layout, null, 2)}\n`);
        await writable.close();
        pendingLayouts.delete(deckId);
        setStatus("on");
      } catch (error) {
        console.warn(`[shuttle] failed to write deck.layout.json for "${deckId}"`, error);
        setStatus("error");
      }
    }
  });
}

/** Test-only: drop the connection, pending writes, timers, and listeners. */
export function resetWriteBackForTests(): void {
  directoryHandle = null;
  status = "off";
  statusListeners.clear();
  pendingLayouts.clear();
  for (const timer of writeTimers.values()) {
    window.clearTimeout(timer);
  }
  writeTimers.clear();
  writeChain = Promise.resolve();
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/persistence/deckWriteBack.test.ts`
Expected: PASS (9 tests).

- [ ] **Step 6: Gate + commit (orchestrator)**

Commit: `feat(persistence): FSA deck write-back with debounced, retrying writes`

---

### Task 6: `persist.connect` palette command with feature detection

**Files:**
- Modify: `src/app/commands.ts`
- Modify: `src/app/CommandPalette.tsx`
- Test: `src/app/commands.test.ts`, `src/app/CommandPalette.test.tsx`

Depends on Task 5 (`isWriteBackSupported`). No keyboard shortcut; palette-only.

- [ ] **Step 1: Write the failing tests**

In `src/app/commands.test.ts`, update the two exact-catalog assertions to end with the new entry:

- append `"persist.connect"` to the id-order array,
- append `{ id: "persist.connect", label: "Connect decks folder" },` to the full-catalog array.

Then add (import `availableCommands` beside the existing imports, plus `afterEach` and `vi` from vitest):

```ts
describe("availableCommands", () => {
  afterEach(() => {
    delete window.showDirectoryPicker;
  });

  it("omits folder connection where the File System Access API is missing", () => {
    expect(availableCommands().map((command) => command.id)).not.toContain("persist.connect");
  });

  it("lists folder connection where the File System Access API exists", () => {
    window.showDirectoryPicker = vi.fn();

    expect(availableCommands().map((command) => command.id)).toContain("persist.connect");
  });
});
```

In `src/app/CommandPalette.test.tsx`, add:

```tsx
  it("hides folder connection where the File System Access API is missing", () => {
    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(
      screen.queryByRole("option", { name: /Connect decks folder/i }),
    ).not.toBeInTheDocument();
  });

  it("lists folder connection when the File System Access API exists", () => {
    window.showDirectoryPicker = vi.fn();

    render(<CommandPalette isOpen onCommand={() => {}} />);

    expect(screen.getByRole("option", { name: /Connect decks folder/i })).toBeInTheDocument();

    delete window.showDirectoryPicker;
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/app/commands.test.ts src/app/CommandPalette.test.tsx`
Expected: FAIL — no `persist.connect` id, no `availableCommands` export.

- [ ] **Step 3: Implement**

In `src/app/commands.ts`:

```ts
import { isWriteBackSupported } from "../persistence/deckWriteBack";
```

- Add `| "persist.connect"` to `CommandId`.
- Append `{ id: "persist.connect", label: "Connect decks folder" },` to `commandCatalog`.
- Export:

```ts
/**
 * The catalog as this session can actually run it: folder connection only
 * registers where the File System Access API exists (Chromium).
 */
export function availableCommands(): CommandDefinition[] {
  if (isWriteBackSupported()) {
    return commandCatalog;
  }

  return commandCatalog.filter((command) => command.id !== "persist.connect");
}
```

In `src/app/CommandPalette.tsx`, swap the catalog source inside the `matches` memo:

```ts
  const matches = useMemo(() => {
    const catalog = availableCommands();
    const needle = query.trim().toLowerCase();

    if (!needle) {
      return catalog;
    }

    return catalog.filter(
      (command) =>
        command.label.toLowerCase().includes(needle) ||
        command.shortcut?.toLowerCase() === needle,
    );
  }, [query]);
```

(and change the import to `import { availableCommands, type CommandId } from "./commands";`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/app/commands.test.ts src/app/CommandPalette.test.tsx`
Expected: PASS.

- [ ] **Step 5: Gate + commit (orchestrator)**

Commit: `feat(app): Connect decks folder palette command behind FSA detection`

---

### Task 7: App wiring — commit fan-out, connect, status chip

**Files:**
- Modify: `src/App.tsx`
- Test: `src/App.test.tsx`

Depends on Tasks 1, 2, 3, 5, 6. This is the integration seam: every route commit fans into a dedupe-guarded `syncDeckLayouts`; the connect command seeds a baseline so only genuinely edited decks write.

- [ ] **Step 1: Write the failing tests**

At the top of `src/App.test.tsx` (after the existing imports), mock the persistence module:

```tsx
const writeBackMocks = vi.hoisted(() => ({
  isWriteBackSupported: vi.fn((): boolean => false),
  isWriteBackConnected: vi.fn((): boolean => false),
  connectDecksFolder: vi.fn(async (): Promise<boolean> => false),
  persistDeckLayout: vi.fn(),
  getWriteBackStatus: vi.fn((): "off" | "on" | "error" => "off"),
  subscribeWriteBackStatus: vi.fn(() => () => {}),
}));

vi.mock("./persistence/deckWriteBack", () => writeBackMocks);
```

Note: the file's `afterEach(() => vi.restoreAllMocks())` does not reset `vi.fn` mocks created here, so clear them in the existing `beforeEach`:

```tsx
    writeBackMocks.isWriteBackSupported.mockReturnValue(false);
    writeBackMocks.isWriteBackConnected.mockReturnValue(false);
    writeBackMocks.connectDecksFolder.mockResolvedValue(false);
    writeBackMocks.getWriteBackStatus.mockReturnValue("off");
    writeBackMocks.persistDeckLayout.mockClear();
    writeBackMocks.connectDecksFolder.mockClear();
```

New tests (also add `act` to the `@testing-library/react` import):

```tsx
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/App.test.tsx`
Expected: the four new tests FAIL (no persistence import in App yet); every pre-existing test still passes with the mock in place.

- [ ] **Step 3: Implement**

In `src/App.tsx`:

**Imports** — add `useSyncExternalStore` to the React import, and:

```ts
import {
  connectDecksFolder,
  getWriteBackStatus,
  isWriteBackConnected,
  persistDeckLayout,
  subscribeWriteBackStatus,
} from "./persistence/deckWriteBack";
import { serializeDeckLayout } from "./workbench/deckLayout";
```

**State and sync helper** — after the `previousOverviewScaleRef` declaration:

```ts
  const persistStatus = useSyncExternalStore(subscribeWriteBackStatus, getWriteBackStatus);
  // deckId -> serialized layout at connect time or last handed to the writer,
  // so an unedited deck never gains a sidecar.
  const lastQueuedLayoutsRef = useRef(new Map<string, string>());
  const persistableDecks = useMemo(
    () => (activeDeck.id === GLOBAL_STAGE_ID ? registeredDecks : [activeDeck]),
    [activeDeck, registeredDecks],
  );

  /**
   * The single write-back fan-out: every route commit hands its next route
   * here; each deck whose sidecar projection changed goes to the debounced
   * writer. Frames never change scene identity, so current frames are safe
   * for every commit shape.
   */
  const syncDeckLayouts = useCallback(
    (nextRouteFrameIds: string[]) => {
      if (!isWriteBackConnected()) {
        return;
      }

      for (const deck of persistableDecks) {
        const layout = serializeDeckLayout({
          deck,
          frames,
          routeFrameIds: nextRouteFrameIds,
        });
        const serialized = JSON.stringify(layout);

        if (lastQueuedLayoutsRef.current.get(deck.id) === serialized) {
          continue;
        }

        lastQueuedLayoutsRef.current.set(deck.id, serialized);
        persistDeckLayout(deck.id, layout);
      }
    },
    [frames, persistableDecks],
  );

  const connectPersistence = useCallback(() => {
    void connectDecksFolder(persistableDecks.map((deck) => deck.id)).then((connected) => {
      if (!connected) {
        return;
      }

      // Baseline: what is already on the canvas is not an edit.
      lastQueuedLayoutsRef.current = new Map(
        persistableDecks.map((deck) => [
          deck.id,
          JSON.stringify(serializeDeckLayout({ deck, frames, routeFrameIds })),
        ]),
      );
    });
  }, [frames, persistableDecks, routeFrameIds]);
```

**Handler fan-out** — each route commit calls `syncDeckLayouts` with the next route and adds it to its dependency array:

1. `appendCurrentFrameToRoute` — rewrite from the updater form (side effects do not belong in a state updater):

```ts
  const appendCurrentFrameToRoute = useCallback(() => {
    if (!activeFrameId) {
      return;
    }

    const next = appendFrameToRoute(routeFrameIds, activeFrameId);

    if (next === routeFrameIds) {
      return;
    }

    setRouteFrameIds(next);
    setActiveRouteIndex(next.indexOf(activeFrameId));
    syncDeckLayouts(next);
  }, [activeFrameId, routeFrameIds, syncDeckLayouts]);
```

2. `applyRouteFrameOrder` — after `setRouteFrameIds(nextRouteFrameIds);` add:

```ts
      syncDeckLayouts(nextRouteFrameIds);
```

3. `applyDeckOrder` — in the `sourceDeckId` branch, after `setRouteFrameIds(nextRoute);` add `syncDeckLayouts(nextRoute);` (the fallback branch already flows through `applyRouteFrameOrder`). Add `syncDeckLayouts` to the deps.

4. `removeRouteStop` — rewrite from the updater form (its StrictMode comment described updater-safety that no longer applies):

```ts
  const removeRouteStop = useCallback(
    (frameId: string) => {
      const removedIndex = routeFrameIds.indexOf(frameId);
      const next = removeFrameFromRoute(routeFrameIds, frameId);

      if (next === routeFrameIds) {
        return;
      }

      setRouteFrameIds(next);
      const nextActive = routeIndexAfterRemoval(removedIndex, activeRouteIndex, next.length);

      setActiveRouteIndex(nextActive);

      if (removedIndex === activeRouteIndex) {
        // Hand the active frame to the survivor so the readout, the graph
        // highlight, and route.append.current agree on the current frame;
        // an emptied route leaves the scene as an unframed subject.
        const survivingFrame = framesById.get(next[nextActive] ?? "");

        setActiveFrameId(survivingFrame?.id);

        if (survivingFrame) {
          setActiveSceneId(survivingFrame.sceneId);
        }
      }

      syncDeckLayouts(next);
    },
    [activeRouteIndex, framesById, routeFrameIds, syncDeckLayouts],
  );
```

5. `orphanScene` — after `setRouteFrameIds(nextRoute);` add `syncDeckLayouts(nextRoute);`; add to deps.

6. `insertScene` — after `setRouteFrameIds(nextRoute);` add `syncDeckLayouts(nextRoute);`; add to deps.

**Command dispatch** — in `dispatchCommand`, add before the closing brace of the switch:

```ts
        case "persist.connect":
          connectPersistence();
          return;
```

and add `connectPersistence` to the `dispatchCommand` deps.

**Chip** — pass to `WorkbenchChrome`:

```tsx
        persistStatus={persistStatus}
```

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run src/App.test.tsx`, then `npx vitest run`
Expected: PASS, including all pre-existing App tests.

- [ ] **Step 5: Gate + commit (orchestrator)**

Commit: `feat(app): route commits write back to connected deck folders`

---

### Task 8: Dev-server watch guard + final gate (orchestrator)

**Files:**
- Modify: `vite.config.ts`

- [ ] **Step 1: Ignore sidecar writes in the dev watcher**

In `vite.config.ts`, add to the `defineConfig` object:

```ts
  server: {
    // The app's own sidecar writes must not trigger a dev reload
    // mid-session; sidecar changes apply on the next dev-server pass.
    watch: { ignored: ["**/deck.layout.json"] },
  },
```

- [ ] **Step 2: Full gate**

Run: `npx tsc -b && npx vitest run`
Expected: PASS, with the suite grown by roughly 30 tests over the plan-start count.

- [ ] **Step 3: Manual browser evidence (Chromium, dev server)**

Write-back needs a real FSA directory picker, which jsdom cannot exercise. From the dev server: confirm the palette lists "Connect decks folder", connect the repo's `decks/` folder, press `]`, and verify `decks/demo/deck.layout.json` appears with the reordered route and the chip reads `on`; delete the sidecar and reload to confirm reversion. Prefer DOM/console assertions over screenshots (live-canvas screenshots time out in this app).

- [ ] **Step 4: Commit**

Commit: `feat: deck write-back via sidecar layout and FSA`
(or fold into the last task commit if the vite change rode along earlier).

---

## Phase 2 — dev-endpoint transport (supersedes FSA)

Operator direction after using Phase 1: the dev server is the workbench and
owns the disk; the FSA picker/connect ceremony is the wrong fit. Replace the
transport, delete FSA. Everything pure survives (deckLayout, registry merge,
App fan-out shape). Spec updated in place.

**Execution notes (orchestrator):** Tasks A and B are file-disjoint — fan
out. Task C is the integration seam (App/commands/palette) — orchestrator
implements it directly. One focused review on the plugin's request handling,
then live verification writes to the real worktree `decks/` via the endpoint
(no OPFS stand-in needed anymore).

### Task A: dev plugin — endpoint, validation, module refresh

**Files:**
- Create: `src/build/deckLayoutDevPlugin.ts`
- Test: `src/build/deckLayoutDevPlugin.test.ts` (node env)
- Modify: `vite.config.ts` (register plugin)

Shape: a pure `resolveDeckLayoutWrite(decksRoot, deckId, layout)` returning
either `{ file, json }` or `{ error: { status, reason } }` — deck id must
match `^[a-z0-9][a-z0-9-]*$` and `decks/<id>/deck.meta.json` must exist
(404 otherwise; never scaffold); layout must be `{ version: 1, route:
string[] }`-shaped (400 otherwise). `deckLayoutDevPlugin(): Plugin` with
`apply: "serve"` registers middleware at `/__shuttle/deck-layout`: GET →
`{ "enabled": true }`, POST → parse JSON body, resolve, `writeFile`, then
quietly invalidate the sidecar module and `src/decks/registry.ts` in
`server.moduleGraph` (via `normalizePath`, no HMR broadcast), respond 204.
Tests (with `// @vitest-environment node`) cover the pure resolver against a
temp decks root: traversal ids rejected, unknown deck 404, bad shape 400,
valid write emits pretty JSON + trailing newline.

### Task B: deckWriteBack — fetch transport, same queue semantics

**Files:**
- Modify: `src/persistence/deckWriteBack.ts`, `src/persistence/deckWriteBack.test.ts`
- Modify: `src/globals.d.ts` (drop the `showDirectoryPicker` declaration)

Replace FSA internals: `initWriteBack(): Promise<boolean>` probes
`GET /__shuttle/deck-layout` (ok → status `on`), `isWriteBackConnected()`
reflects the probe, and the flush POSTs `{ deckId, layout }`. Keep
unchanged: `DECK_WRITE_DEBOUNCE_MS`, per-deck debounce timers, the single
write chain, the guarded pending-delete (in-flight race), retry-on-next-
commit, status listeners, `resetWriteBackForTests`. A 404 warns and drops
the layout (guarded); other non-ok/network failures mark `error` and keep
pending. Delete `connectDecksFolder` and `isWriteBackSupported`. Tests
rewrite the FSA fakes as a `fetch` mock recording bodies; every Phase 1
behavior test carries over (probe off/on, no-op until enabled, debounce
burst → one POST of the latest layout, failure → error → retry, in-flight
race keeps the newer layout, 404 skip, status subscription).

### Task C: seam — auto-connect App, delete the connect command (orchestrator)

**Files:**
- Modify: `src/App.tsx`, `src/App.test.tsx`
- Modify: `src/app/commands.ts`, `src/app/commands.test.ts`,
  `src/app/CommandPalette.tsx`, `src/app/CommandPalette.test.tsx`

App: drop `connectPersistence` and the `persist.connect` dispatch case; add
a mount effect calling `initWriteBack()` that, on success, seeds
`lastQueuedLayoutsRef` from the initial state (StrictMode-idempotent,
cancelled on unmount). Commands: remove the `persist.connect` id, catalog
entry, and `availableCommands`; palette returns to `commandCatalog`; revert
the Phase 1 test additions. App tests: mock `initWriteBack` +
`isWriteBackConnected`; "auto-connects on boot and persists only the edited
deck" replaces the palette-connect test; not-connected and chip tests stay.

### Task D: gate, review, live evidence (orchestrator)

Full gate; focused adversarial pass on the plugin's request handling (path
safety, body limits, error paths); live run on the worktree dev server —
boot (chip `on` with no ceremony), drag-reorder, confirm the real
`decks/demo/deck.layout.json` on disk, refresh shows the persisted order
without a server restart, delete the sidecar + restart reverts.

## Self-review notes

- **Spec coverage:** sidecar schema + version guard (T1), merge semantics at registry build (T4), per-deck route projection with multi-frame collapse and orphan membership (T1), connect validation + rejection (T5), debounced serialized writes + retry-on-next-commit + missing-folder skip (T5), feature detection (T6), commit-path fan-out for all five named handlers plus `applyDeckOrder`'s direct-commit branch (T7), empty-route persistence (T1 test), Persist chip (T2, T7), dev-watch guard (T8), orphan round-trip on load (T3 — implied by "deleting the sidecar reverts the deck" + route membership defining orphans).
- **Deviations from spec, on purpose:** `serializeDeckLayout` drops the unused `scenes` parameter; `App` seeds a baseline at connect so unedited decks never gain sidecars ("mark their deck dirty" realized as content-diff against the connect state); Task 3's load-path fixes are additions the spec implies but does not spell out.
- **Type consistency check:** `DeckLayoutSidecar` produced by `serializeDeckLayout` (T1) is what `persistDeckLayout` accepts (T5) and what `applyDeckLayout` consumes as `unknown` (T1/T4). `WriteBackStatus` union matches the chrome prop literal union (T2) and the App mock (T7). `availableCommands` (T6) is what both `CommandPalette` and its tests use.
