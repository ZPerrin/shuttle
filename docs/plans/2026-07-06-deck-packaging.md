---
kind: plan
status: hardened
updated: 2026-07-07
---
# Deck Packaging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn "a deck" into a first-class, filesystem-encapsulated folder that the app discovers via a glob loader, replacing the single hard-imported prototype, and add a static export that produces a self-contained shareable bundle — with no backend.

**Architecture:** Each deck is a top-level `decks/<id>/` folder holding an authored `deck.meta.json` sidecar (descriptive metadata + catalog record) and an `index.ts` (deck content: scenes, camera targets, route). A `src/decks/registry.ts` loader globs both, validates, and merges them into `Deck` objects. `App` resolves the active deck from a `?deck=` URL param (default `demo`) and is deck-injectable for tests. A `SHUTTLE_DECK` env var drives a `vite build` export with relative `base` and a `__DEFAULT_DECK__` define.

**Tech Stack:** React 19, TypeScript, Vite 8, Vitest 4. `import.meta.glob` for discovery. No new runtime dependencies (single-file export adds one optional build-time devDependency).

**Spec:** [docs/specs/2026-07-06-deck-packaging-design.md](../specs/2026-07-06-deck-packaging-design.md)

**Conventions to follow:** relative imports (no path aliases in this repo); Vitest globals (`describe/it/expect` are ambient, but existing tests import them from `vitest` — do the same); two-space indentation; double-quoted strings.

---

## Task 1: Deck types, build-config helper, and TS wiring

**Files:**
- Create: `src/decks/types.ts`
- Create: `src/globals.d.ts`
- Create: `src/build/exportConfig.ts`
- Test: `src/build/exportConfig.test.ts`
- Modify: `tsconfig.json` (add `"decks"` to `include`)

- [ ] **Step 1: Add the deck types**

Create `src/decks/types.ts`:

```ts
import type { CameraTarget } from "../canvas/viewport";
import type { SceneDefinition } from "../scenes/types";

export type DeckMeta = {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
};

export type DeckContent = {
  scenes: SceneDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};

export type Deck = DeckMeta & DeckContent;
```

- [ ] **Step 2: Declare the build-time deck global**

Create `src/globals.d.ts`:

```ts
// Injected by Vite `define` (see vite.config.ts). Undefined outside a build/dev
// context, so always read it through a `typeof` guard.
declare const __DEFAULT_DECK__: string | undefined;
```

- [ ] **Step 3: Include the top-level `decks/` folder in the TS project**

In `tsconfig.json`, change the `include` array from:

```json
  "include": ["src", "vitest.setup.ts"],
```

to:

```json
  "include": ["src", "decks", "vitest.setup.ts"],
```

- [ ] **Step 4: Write the failing test for the export-config helper**

Create `src/build/exportConfig.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { deckBuildOptions } from "./exportConfig";

describe("deckBuildOptions", () => {
  it("uses relative base and a deck-scoped outDir when a deck is set", () => {
    const options = deckBuildOptions("demo");

    expect(options.base).toBe("./");
    expect(options.outDir).toBe("dist/decks/demo");
    expect(options.define.__DEFAULT_DECK__).toBe('"demo"');
  });

  it("defaults to root base, dist outDir, and the demo default when unset", () => {
    const options = deckBuildOptions(undefined);

    expect(options.base).toBe("/");
    expect(options.outDir).toBe("dist");
    expect(options.define.__DEFAULT_DECK__).toBe('"demo"');
  });

  it("treats an empty string as unset", () => {
    expect(deckBuildOptions("").base).toBe("/");
  });
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `npx vitest run src/build/exportConfig.test.ts`
Expected: FAIL — `Cannot find module './exportConfig'`.

- [ ] **Step 6: Implement the helper**

Create `src/build/exportConfig.ts`:

```ts
export type DeckBuildOptions = {
  base: string;
  outDir: string;
  define: { __DEFAULT_DECK__: string };
};

const FALLBACK_DECK = "demo";

export function deckBuildOptions(deckEnv: string | undefined): DeckBuildOptions {
  const deck = deckEnv && deckEnv.length > 0 ? deckEnv : undefined;

  return {
    base: deck ? "./" : "/",
    outDir: deck ? `dist/decks/${deck}` : "dist",
    define: { __DEFAULT_DECK__: JSON.stringify(deck ?? FALLBACK_DECK) },
  };
}
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `npx vitest run src/build/exportConfig.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 8: Commit**

```bash
git add src/decks/types.ts src/globals.d.ts src/build/exportConfig.ts src/build/exportConfig.test.ts tsconfig.json
git commit -m "feat: add deck types and export-config helper"
```

---

## Task 2: The `demo` skeleton deck

**Files:**
- Create: `decks/demo/deck.meta.json`
- Create: `decks/demo/index.ts`

The `demo` deck ships with the repo and is expanded into five scenes by the showcase
slice. For now it holds one `title` scene so the app is loadable.

- [ ] **Step 1: Author the metadata sidecar**

Create `decks/demo/deck.meta.json`:

```json
{
  "id": "demo",
  "title": "The slide is a program",
  "description": "What a browser-native presentation buys you over static slides.",
  "tags": ["showcase"]
}
```

- [ ] **Step 2: Author the deck content**

Create `decks/demo/index.ts`. Note the relative reach into `../../src` — deck source
depends on the app, which is expected (editing scenes needs the project):

```ts
import type { DeckContent } from "../../src/decks/types";
import { CANVAS_SLIDE_SIZE } from "../../src/workbench/canvasModel";

const content: DeckContent = {
  scenes: [
    {
      id: "demo-thesis",
      kind: "title",
      x: 0,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "The slide is a program",
      eyebrow: "Shuttle",
      body: "A browser-native presentation buys you what a static slide can't.",
      content: "The showcase slice expands this deck into five scenes.",
    },
  ],
  cameraTargets: [{ id: "demo-thesis", x: 480, y: 270, scale: 1 }],
  route: ["demo-thesis"],
};

export default content;
```

- [ ] **Step 3: Verify it type-checks**

Run: `npx tsc -b`
Expected: no errors. (No test yet — Task 3's registry test exercises this deck.)

- [ ] **Step 4: Commit**

```bash
git add decks/demo/deck.meta.json decks/demo/index.ts
git commit -m "feat: add demo deck skeleton"
```

---

## Task 3: Deck registry / loader

**Files:**
- Create: `src/decks/registry.ts`
- Test: `src/decks/registry.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/decks/registry.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { DEFAULT_DECK_ID, deckCatalog, getDeck, resolveActiveDeckId } from "./registry";

describe("deck registry", () => {
  it("defaults to the demo deck", () => {
    expect(DEFAULT_DECK_ID).toBe("demo");
  });

  it("discovers the demo deck from its metadata sidecar", () => {
    const ids = deckCatalog.map((meta) => meta.id);

    expect(ids).toContain("demo");
    const demo = deckCatalog.find((meta) => meta.id === "demo");
    expect(demo?.title).toBeTruthy();
  });

  it("merges metadata with content into a full deck", () => {
    const demo = getDeck("demo");

    expect(demo).toBeDefined();
    expect(demo?.title).toBeTruthy();
    expect(demo!.scenes.length).toBeGreaterThan(0);
  });

  it("gives each deck one camera target and route entry per scene with unique ids", () => {
    for (const meta of deckCatalog) {
      const deck = getDeck(meta.id)!;
      const sceneIds = deck.scenes.map((scene) => scene.id);

      expect(deck.cameraTargets).toHaveLength(deck.scenes.length);
      expect(deck.route).toEqual(sceneIds);
      expect(new Set(sceneIds).size).toBe(sceneIds.length);
    }
  });

  it("resolves the active deck from a ?deck= param and falls back to the default", () => {
    expect(resolveActiveDeckId("?deck=demo")).toBe("demo");
    expect(resolveActiveDeckId("?deck=does-not-exist")).toBe(DEFAULT_DECK_ID);
    expect(resolveActiveDeckId("")).toBe(DEFAULT_DECK_ID);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/decks/registry.test.ts`
Expected: FAIL — `Cannot find module './registry'`.

- [ ] **Step 3: Implement the loader**

Create `src/decks/registry.ts`. Uses relative glob patterns (robust across Vite/Vitest)
and a non-anchored regex so it works regardless of how the bundler formats glob keys:

```ts
import type { Deck, DeckContent, DeckMeta } from "./types";

const FALLBACK_DECK_ID = "demo";

export const DEFAULT_DECK_ID: string =
  typeof __DEFAULT_DECK__ === "string" && __DEFAULT_DECK__.length > 0
    ? __DEFAULT_DECK__
    : FALLBACK_DECK_ID;

const metaModules = import.meta.glob<{ default: DeckMeta }>(
  "../../decks/*/deck.meta.json",
  { eager: true },
);
const contentModules = import.meta.glob<{ default: DeckContent }>(
  "../../decks/*/index.ts",
  { eager: true },
);

function folderFromPath(path: string): string {
  const match = path.match(/\/decks\/([^/]+)\//);

  if (!match) {
    throw new Error(`Cannot derive a deck folder from path: ${path}`);
  }

  return match[1];
}

function buildDecks(): Record<string, Deck> {
  const decks: Record<string, Deck> = {};

  for (const [path, module] of Object.entries(metaModules)) {
    const folder = folderFromPath(path);
    const meta = module.default;

    if (!meta || typeof meta.id !== "string" || meta.id.length === 0) {
      throw new Error(`Deck at ${path} is missing a string "id"`);
    }
    if (meta.id !== folder) {
      throw new Error(`Deck id "${meta.id}" does not match its folder "${folder}"`);
    }
    if (decks[meta.id]) {
      throw new Error(`Duplicate deck id "${meta.id}"`);
    }

    const contentEntry = Object.entries(contentModules).find(
      ([contentPath]) => folderFromPath(contentPath) === folder,
    );

    if (!contentEntry) {
      throw new Error(`Deck "${meta.id}" is missing an index.ts`);
    }

    decks[meta.id] = { ...meta, ...contentEntry[1].default };
  }

  return decks;
}

const decks = buildDecks();

export const deckCatalog: DeckMeta[] = Object.values(decks).map(
  ({ scenes: _scenes, cameraTargets: _cameraTargets, route: _route, ...meta }) => meta,
);

export function getDeck(id: string): Deck | undefined {
  return decks[id];
}

export function resolveActiveDeckId(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const requested = params.get("deck");

  if (requested && decks[requested]) {
    return requested;
  }

  return decks[DEFAULT_DECK_ID] ? DEFAULT_DECK_ID : Object.keys(decks)[0];
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/decks/registry.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/decks/registry.ts src/decks/registry.test.ts
git commit -m "feat: add deck registry loader"
```

---

## Task 4: Wire the export config into Vite

**Files:**
- Modify: `vite.config.ts`
- Modify: `tsconfig.node.json`

> Note: `vite.config.ts` is governed by the composite `tsconfig.node.json` project,
> whose `include` is `["vite.config.ts"]`. Importing `src/build/exportConfig.ts` from
> `vite.config.ts` makes `tsc -b` fail with TS6307 unless that file is added to the node
> project's scope. Step 1a below adds it.

- [ ] **Step 1a: Bring the helper into the node tsconfig project**

In `tsconfig.node.json`, change the `include` from `["vite.config.ts"]` to
`["vite.config.ts", "src/build/exportConfig.ts"]`.

- [ ] **Step 1: Apply the deck build options**

Replace the entire contents of `vite.config.ts` with:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { deckBuildOptions } from "./src/build/exportConfig";

const { base, define, outDir } = deckBuildOptions(process.env.SHUTTLE_DECK);

export default defineConfig({
  plugins: [react()],
  base,
  define,
  build: { outDir },
  test: {
    environment: "jsdom",
    globals: true,
    css: true,
    setupFiles: "./vitest.setup.ts",
    passWithNoTests: true,
  },
});
```

- [ ] **Step 2: Verify dev/test behavior is unchanged**

Run: `npx vitest run src/build/exportConfig.test.ts src/decks/registry.test.ts`
Expected: PASS. (No `SHUTTLE_DECK` set, so `base` is `/` and the default is `demo`.)

- [ ] **Step 3: Verify a scoped export build produces a self-contained bundle**

Run: `SHUTTLE_DECK=demo npx vite build`
Expected: build succeeds; output written to `dist/decks/demo/` containing `index.html`
and an `assets/` folder. Open `dist/decks/demo/index.html`'s source and confirm asset
URLs are relative (`./assets/...`), not absolute (`/assets/...`).

- [ ] **Step 4: Clean the build artifact and confirm it is ignored**

Run: `git status --short`
Expected: `dist/` is not listed (it is already git-ignored). If it IS listed, add
`dist/` to `.gitignore` and stage that change.
Then run: `rm -rf dist`

- [ ] **Step 5: Commit**

```bash
git add vite.config.ts .gitignore
git commit -m "feat: wire deck export config into vite"
```

---

## Task 5: Export command

**Files:**
- Create: `scripts/export-deck.mjs`
- Modify: `package.json` (add `export` script)

- [ ] **Step 1: Write the export script**

Create `scripts/export-deck.mjs`:

```js
#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const inline = args.includes("--inline");
const deck = args.find((arg) => !arg.startsWith("--")) ?? "demo";

const env = { ...process.env, SHUTTLE_DECK: deck };
if (inline) {
  env.SHUTTLE_INLINE = "1";
}

console.log(`Exporting deck "${deck}"${inline ? " (single-file)" : ""}...`);

const result = spawnSync("vite", ["build"], { stdio: "inherit", env, shell: true });

if (result.status === 0) {
  console.log(`Done. Bundle written to dist/decks/${deck}/`);
}

process.exit(result.status ?? 1);
```

- [ ] **Step 2: Add the npm script**

In `package.json`, add an `export` entry to `scripts` (after `preview`):

```json
    "preview": "vite preview --host=127.0.0.1",
    "export": "node scripts/export-deck.mjs",
```

- [ ] **Step 3: Verify the command exports the demo deck**

Run: `npm run export -- demo`
Expected: prints `Exporting deck "demo"...`, build succeeds, `dist/decks/demo/index.html`
exists.
Then run: `rm -rf dist`

- [ ] **Step 4: Commit**

```bash
git add scripts/export-deck.mjs package.json
git commit -m "feat: add npm run export command"
```

---

## Task 6: Rewire the app onto the deck registry

This is the integration seam. It swaps `App` from the hard-imported `workbenchStory` to
the registry-resolved active deck, makes `App` deck-injectable for tests, preserves the
old workbench content as a test fixture, deletes the prototype deck, and realigns the two
coupled tests. It ends with the whole suite green.

**Files:**
- Create: `src/decks/__fixtures__/workbenchDeck.ts`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`
- Modify: `src/renderers/PresentationStage.test.tsx`
- Modify: `src/renderers/DomSceneRenderer.test.tsx` (also imports `workbenchStory` — same fixture-swap treatment)
- Delete: `src/story/workbenchStory.ts`
- Delete: `src/story/workbenchStory.test.ts`

- [ ] **Step 1: Preserve the workbench content as a test fixture**

Create `src/decks/__fixtures__/workbenchDeck.ts` by copying the scene/cameraTarget/route
data from the current `src/story/workbenchStory.ts` into a `Deck`. Read
`src/story/workbenchStory.ts` and transcribe its `scenes` and `cameraTargets` arrays
verbatim, then wrap them:

```ts
import type { Deck } from "../types";
import { CANVAS_SLIDE_SIZE } from "../../workbench/canvasModel";

// Snapshot of the original prototype deck, kept as a stable multi-scene fixture so app
// and stage tests do not depend on the shipped demo deck's evolving content.
export const workbenchDeck: Deck = {
  id: "workbench",
  title: "Workbench",
  scenes: [
    // …copy every scene object from the old workbenchStory.ts scenes array…
  ],
  cameraTargets: [
    // …copy every camera target from the old workbenchStory.ts cameraTargets array…
  ],
  route: [
    "origin",
    "annotation",
    "data",
    "media",
    "custom",
  ],
};
```

Verify the fixture has 5 scenes with ids `origin`, `annotation`, `data`, `media`,
`custom`, matching the old story.

- [ ] **Step 2: Run tsc to confirm the fixture type-checks**

Run: `npx tsc -b`
Expected: no errors.

- [ ] **Step 3: Make `App` deck-driven and deck-injectable**

In `src/App.tsx`:

(a) Replace the story import on line 11:

```ts
import { workbenchStory } from "./story/workbenchStory";
```

with:

```ts
import { DEFAULT_DECK_ID, getDeck, resolveActiveDeckId } from "./decks/registry";
import type { Deck } from "./decks/types";
```

(b) Convert the module-scope `initialFrames` constant (lines ~145-158) into a
deck-parameterized helper. Replace:

```ts
const initialFrames: CameraFrame[] = workbenchStory.cameraTargets.map((target) => {
  const scene = workbenchStory.scenes.find((candidate) => candidate.id === target.id);
  const frameId = `${target.id}-frame-001`;

  return {
    id: frameId,
    sceneId: target.id,
    label: scene ? frameLabelForScene(scene) : `${target.id} frame 001`,
    target: {
      ...target,
      id: frameId,
    },
  };
});
```

with:

```ts
function framesForDeck(deck: Deck): CameraFrame[] {
  return deck.cameraTargets.map((target) => {
    const scene = deck.scenes.find((candidate) => candidate.id === target.id);
    const frameId = `${target.id}-frame-001`;

    return {
      id: frameId,
      sceneId: target.id,
      label: scene ? frameLabelForScene(scene) : `${target.id} frame 001`,
      target: {
        ...target,
        id: frameId,
      },
    };
  });
}
```

(c) Change the component signature and resolve the active deck. Replace:

```ts
export function App() {
  const { viewport, actions, setViewportImmediately } = useViewportController();
  const [scenes, setScenes] = useState(workbenchStory.scenes);
  const [cameraTargets, setCameraTargets] = useState(workbenchStory.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => initialFrames.map((frame) => frame.id));
```

with:

```ts
export function App({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const { viewport, actions, setViewportImmediately } = useViewportController();
  const activeDeck = useMemo(
    () =>
      injectedDeck ??
      getDeck(resolveActiveDeckId(window.location.search)) ??
      getDeck(DEFAULT_DECK_ID)!,
    [injectedDeck],
  );
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
  const [scenes, setScenes] = useState(activeDeck.scenes);
  const [cameraTargets, setCameraTargets] = useState(activeDeck.cameraTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => initialFrames.map((frame) => frame.id));
```

(d) Fix the two remaining `workbenchStory` references on the `activeSceneId` seed
(line ~170) and the reset handler (line ~628). Replace `workbenchStory.scenes[0].id`
with `activeDeck.scenes[0].id` in both places. (`useMemo` is already imported on line 1;
confirm it is.) Search the file for `workbenchStory` and confirm zero references remain.

(e) Add the deck to the URL serializer. In the effect near line 799, after
`params.set("presentation", PRESENTATION_ID);`, add:

```ts
    params.set("deck", activeDeck.id);
```

Add `activeDeck` to that effect's dependency array (the array starting near line 815).

- [ ] **Step 4: Point the stage test at the fixture**

In `src/renderers/PresentationStage.test.tsx`, replace the import:

```ts
import { workbenchStory } from "../story/workbenchStory";
```

with:

```ts
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";
```

Then replace every `workbenchStory` reference in that file with `workbenchDeck`
(the `.scenes` shape is identical).

- [ ] **Step 5: Point the app test at the fixture**

In `src/App.test.tsx`:
- Add `import { workbenchDeck } from "./decks/__fixtures__/workbenchDeck";` near the top.
- Change every `render(<App />)` to `render(<App deck={workbenchDeck} />)`.
- The URL serializer now emits an extra `&deck=workbench` param. For any assertion that
  matches the serialized `window.location.search` (search the test for `presentation=self-demo`
  or `toContain(`/`expect(window.location` around URL output), add `deck=workbench` to the
  expected value. Input URLs the test navigates TO do not need the param (missing `deck`
  falls back to the injected deck).

- [ ] **Step 6: Delete the prototype deck**

Run:

```bash
git rm src/story/workbenchStory.ts src/story/workbenchStory.test.ts
```

(If `src/story/` is now empty, that is fine — leave the empty dir or let git drop it.)

- [ ] **Step 7: Run the full suite and typecheck**

Run: `npx tsc -b && npx vitest run`
Expected: PASS. If any App.test URL assertion fails, reconcile it by adding the
`deck=workbench` param as described in Step 5 (do not weaken other assertions). If a test
navigated to a deck-less URL and now resolves the wrong deck, pass the fixture explicitly
via the `deck` prop.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: load the active deck from the registry

Replace the hard-imported workbenchStory with a registry-resolved,
URL-selected active deck (default demo). App is deck-injectable; the old
workbench content is preserved as a test fixture. Delete the prototype deck."
```

---

## Task 7: Manual verification in the browser

**Files:** none (verification only).

- [ ] **Step 1: Start the dev server and load the default deck**

Run: `npm run dev`
Open the served URL. Expected: the app loads the `demo` deck — a single title scene "The
slide is a program". The URL gains `&deck=demo`.

- [ ] **Step 2: Load the fixture deck by URL is not applicable**

The `workbench` deck is a test-only fixture and is NOT discovered by the loader (it lives
under `src/decks/__fixtures__`, not `decks/`). Confirm `?deck=workbench` falls back to
`demo` (unknown deck → default). This is expected.

- [ ] **Step 3: Confirm the exported bundle runs standalone**

Run: `npm run export -- demo && npx vite preview --outDir dist/decks/demo`
Open the preview URL. Expected: the demo deck renders identically, booting straight into
`demo` with no `?deck=` param needed (the `__DEFAULT_DECK__` define baked it in).
Then run: `rm -rf dist`

- [ ] **Step 4: Note the result**

No commit. Record any rendering issues as follow-ups.

---

## Task 8 (optional): Single-file export

Adds a self-contained one-file HTML export for frictionless "double-click to open"
sharing. Skippable — the folder export already works on any static host. Do this only if
the `vite-plugin-singlefile` install succeeds.

**Files:**
- Modify: `package.json` (devDependency)
- Modify: `vite.config.ts`

- [ ] **Step 1: Install the plugin**

Run: `npm install -D vite-plugin-singlefile`
Expected: installs without error. If it fails (offline), STOP — skip this task.

- [ ] **Step 2: Conditionally apply the plugin**

In `vite.config.ts`, make the config an async factory so the plugin can be imported only
when needed. Replace:

```ts
export default defineConfig({
  plugins: [react()],
  base,
  define,
  build: { outDir },
  test: {
```

with:

```ts
export default defineConfig(async () => {
  const plugins = [react()];

  if (process.env.SHUTTLE_INLINE) {
    const { viteSingleFile } = await import("vite-plugin-singlefile");
    plugins.push(viteSingleFile());
  }

  return {
    plugins,
    base,
    define,
    build: { outDir },
    test: {
```

and close the returned object / factory correctly (add the extra `}` and `)` for the
factory at the end of the file).

- [ ] **Step 3: Verify tests still pass under the async config**

Run: `npx vitest run`
Expected: PASS (unchanged).

- [ ] **Step 4: Verify the single-file export**

Run: `npm run export -- demo --inline`
Expected: `dist/decks/demo/index.html` is produced with JS/CSS inlined (no separate
`assets/` chunk, or an empty one). Open the file directly in a browser (`file://`) and
confirm the demo deck renders.
Then run: `rm -rf dist`

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vite.config.ts
git commit -m "feat: add single-file deck export (--inline)"
```

---

## Self-Review Notes

- **Spec coverage:** convention (Task 2) · sidecar + types (Tasks 1-2) · loader with catalog + URL resolution (Task 3) · no-server reads (glob, Task 3) · App wiring + default `demo` (Task 6) · prototype-deck removal + test realignment (Task 6) · static export with `base: './'` + `__DEFAULT_DECK__` (Tasks 4-5) · single-file upgrade (Task 8) · self-describing bundle carries `deck.meta.json` (Task 4 build copies deck assets; JSON is imported into the bundle) · testing: catalog/shape/resolution (Task 3), export config (Task 1). Scene-kind pruning is explicitly deferred per the spec.
- **Type consistency:** `Deck`/`DeckMeta`/`DeckContent` defined in Task 1 are used identically in Tasks 3 and 6. `deckBuildOptions` (Task 1) is consumed in Task 4. `framesForDeck` replaces the removed `initialFrames` const and is used in Task 6.
- **Never-broken guarantee:** Tasks 1-5 are additive (dev/test keep using `workbenchStory`). Task 6 performs the swap and the coupled-test realignment in one commit that ends green.
