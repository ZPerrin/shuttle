# Single-File Deck Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run export <deck>` emits one self-contained `dist/decks/<deck>/index.html` that opens from `file://` and boots a presentation-only fullscreen stage flow — no workbench chrome, keyboard plus minimal fading controls.

**Architecture:** A deck build (`SHUTTLE_DECK` set) adds `vite-plugin-singlefile` to the Vite config and branches `main.tsx` (on the `__SHUTTLE_DECK__` define) into a new, small `PresentationApp` shell that reuses the existing `PresentationStage` renderer. The registry already merges `deck.layout.json` sidecars at build time, so the artifact bakes in persisted routes with no new plumbing. Spec: [docs/specs/2026-07-11-deck-export-design.md](../specs/2026-07-11-deck-export-design.md).

**Tech Stack:** React 19, Vite 8, Vitest 4 + Testing Library, `vite-plugin-singlefile` 2.3.3 (already installed in this worktree; a spike build confirmed it works under Vite 8 — one 300 kB inlined `index.html`).

**Working directory:** the `feature/deck-export` worktree root — `C:\Users\Zebulon\Software Projects\shuttle\.claude\worktrees\deck-export`. All commands run from there. Gate before every commit: `npx tsc -b && npm test`.

**Conventions that matter here:**
- Tests use Vitest globals (`describe/it/expect` are global), jsdom, Testing Library. Look at `src/App.test.tsx` and `src/renderers/PresentationStage.test.tsx` for idiom.
- The multi-scene test fixture is `src/decks/__fixtures__/workbenchDeck.tsx` (deck id `workbench`, title `Workbench`, scenes `origin, annotation, data, media, custom`, route in that order; the `data` scene contains a live `Swap data` button).
- Code comments only for constraints the code can't show; match existing density (sparse).

---

### Task 1: Build pipeline — always single-file, fail fast on unknown decks

**Files:**
- Modify: `src/build/exportConfig.ts`
- Modify: `src/build/exportConfig.test.ts`
- Modify: `vite.config.ts`
- Modify: `scripts/export-deck.mjs`
- Commit: `package.json`, `package-lock.json` (the `vite-plugin-singlefile` dev dependency is already installed, uncommitted)

- [ ] **Step 1: Extend the exportConfig test with `isDeckBuild`**

In `src/build/exportConfig.test.ts`, add to the existing assertions (keep every current expectation):

```ts
// inside "uses relative base and a deck-scoped outDir when a deck is set"
expect(options.isDeckBuild).toBe(true);

// inside "defaults to root base, dist outDir, and the demo default when unset"
expect(options.isDeckBuild).toBe(false);
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/build/exportConfig.test.ts`
Expected: FAIL — `isDeckBuild` is `undefined`.

- [ ] **Step 3: Implement `isDeckBuild`**

Replace `src/build/exportConfig.ts` with:

```ts
export type DeckBuildOptions = {
  base: string;
  outDir: string;
  isDeckBuild: boolean;
  define: { __DEFAULT_DECK__: string; __SHUTTLE_DECK__: string };
};

const FALLBACK_DECK = "demo";

export function deckBuildOptions(deckEnv: string | undefined): DeckBuildOptions {
  const deck = deckEnv && deckEnv.length > 0 ? deckEnv : undefined;

  return {
    base: deck ? "./" : "/",
    outDir: deck ? `dist/decks/${deck}` : "dist",
    isDeckBuild: Boolean(deck),
    define: {
      __DEFAULT_DECK__: JSON.stringify(deck ?? FALLBACK_DECK),
      __SHUTTLE_DECK__: JSON.stringify(deck ?? null),
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/build/exportConfig.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Gate deck builds on the single-file plugin**

In `vite.config.ts`, add the import and switch the plugin list (leave everything else untouched):

```ts
import { viteSingleFile } from "vite-plugin-singlefile";
```

```ts
const { base, define, outDir, isDeckBuild } = deckBuildOptions(process.env.SHUTTLE_DECK);
```

```ts
  plugins: [react(), deckLayoutDevPlugin(), ...(isDeckBuild ? [viteSingleFile()] : [])],
```

- [ ] **Step 6: Rewrite the export script — drop `--inline`, guard the deck id**

Replace `scripts/export-deck.mjs` with:

```js
#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const deck = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "demo";

if (!existsSync(new URL(`../decks/${deck}/deck.meta.json`, import.meta.url))) {
  console.error(`No deck at decks/${deck}/ (missing deck.meta.json).`);
  process.exit(1);
}

console.log(`Exporting deck "${deck}"...`);

const result = spawnSync("vite", ["build"], {
  stdio: "inherit",
  env: { ...process.env, SHUTTLE_DECK: deck },
  shell: true,
});

if (result.status === 0) {
  console.log(`Done. Artifact written to dist/decks/${deck}/index.html`);
}

process.exit(result.status ?? 1);
```

- [ ] **Step 7: Verify the pipeline end to end**

Run: `npx tsc -b && npm test`
Expected: PASS (242+ tests).

Run: `node scripts/export-deck.mjs nope`
Expected: exit code 1, message `No deck at decks/nope/ (missing deck.meta.json).`, no Vite run.

Run: `node scripts/export-deck.mjs demo && ls dist/decks/demo`
Expected: build succeeds; the directory contains exactly `index.html` (no `assets/`).

Run: `rm -rf dist`

- [ ] **Step 8: Commit**

```bash
git add src/build/exportConfig.ts src/build/exportConfig.test.ts vite.config.ts scripts/export-deck.mjs package.json package-lock.json
git commit -m "feat(build): deck exports are always one self-contained HTML file"
```

---

### Task 2: PresentationApp — stops, first-stop boot, stage render

**Files:**
- Create: `src/present/PresentationApp.tsx`
- Create: `src/present/PresentationApp.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/present/PresentationApp.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { workbenchDeck } from "../decks/__fixtures__/workbenchDeck";
import { PresentationApp } from "./PresentationApp";

describe("PresentationApp", () => {
  it("boots into the fullscreen stage at the first route stop", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "origin");
  });

  it("renders no workbench surfaces", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.querySelector(".app-shell")).toBeNull();
    expect(document.querySelector(".canvas-plane")).toBeNull();
    expect(document.querySelector(".workbench-chrome")).toBeNull();
  });

  it("keeps author-supplied interactive content live", async () => {
    const { fireEvent, within } = await import("@testing-library/react");

    render(<PresentationApp deck={{ ...workbenchDeck, route: ["data"] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });
    const swap = within(stage).getByRole("button", { name: "Swap data" });
    const figure = swap.closest("figure");
    const before = figure?.getAttribute("data-viz-variant");

    fireEvent.click(swap);

    expect(figure?.getAttribute("data-viz-variant")).not.toBe(before);
  });

  it("filters route stops to scenes that exist", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: ["ghost", "media"] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "media");
  });

  it("falls back to authored scene order when the route is empty", () => {
    render(<PresentationApp deck={{ ...workbenchDeck, route: [] }} />);

    const stage = screen.getByRole("region", { name: "Presentation stage" });

    expect(stage).toHaveAttribute("data-scene-id", "origin");
  });

  it("titles the document after the deck", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(document.title).toBe("Workbench");
  });
});
```

(Hoist `fireEvent` and `within` into the top-level `@testing-library/react` import instead of the inline dynamic import — written inline above only to keep the diff explicit.)

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: FAIL — module `./PresentationApp` does not exist.

- [ ] **Step 3: Implement the shell core**

Create `src/present/PresentationApp.tsx`:

```tsx
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_DECK_ID, EXPORTED_DECK_ID, getDeck } from "../decks/registry";
import type { Deck } from "../decks/types";
import { PresentationStage } from "../renderers/PresentationStage";

/** Route stops that resolve to real scenes; an emptied route falls back to
 * authored order so a shared deck never renders blank. */
export function presentationStops(deck: Deck): string[] {
  const sceneIds = new Set(deck.scenes.map((scene) => scene.id));
  const routed = deck.route.filter((sceneId) => sceneIds.has(sceneId));

  return routed.length > 0 ? routed : deck.scenes.map((scene) => scene.id);
}

export function PresentationApp({ deck: injectedDeck }: { deck?: Deck } = {}) {
  const deck = useMemo(
    () => injectedDeck ?? getDeck(EXPORTED_DECK_ID ?? DEFAULT_DECK_ID) ?? getDeck(DEFAULT_DECK_ID)!,
    [injectedDeck],
  );
  const stops = useMemo(() => presentationStops(deck), [deck]);
  const scenesById = useMemo(
    () => new Map(deck.scenes.map((scene) => [scene.id, scene])),
    [deck],
  );
  const [stopIndex, setStopIndex] = useState(0);

  useEffect(() => {
    document.title = deck.title;
  }, [deck.title]);

  const scene = scenesById.get(stops[stopIndex]);

  return (
    <main className="presentation-shell" aria-label="Presentation">
      <PresentationStage scene={scene} />
    </main>
  );
}
```

(`setStopIndex` is unused until Task 3 — that is expected; keep it.)

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: PASS (6 tests). If TypeScript complains about the unused `setStopIndex` under `npx tsc -b`, silence it by destructuring only what exists so far: `const [stopIndex] = useState(0);` and add the setter in Task 3.

- [ ] **Step 5: Gate and commit**

Run: `npx tsc -b && npm test`
Expected: PASS.

```bash
git add src/present/PresentationApp.tsx src/present/PresentationApp.test.tsx
git commit -m "feat(present): presentation shell boots the stage at the first route stop"
```

---

### Task 3: Keyboard navigation — clamped, editable-target aware

**Files:**
- Modify: `src/present/PresentationApp.tsx`
- Modify: `src/present/PresentationApp.test.tsx`

- [ ] **Step 1: Write the failing tests**

Add to `src/present/PresentationApp.test.tsx` (add `fireEvent` to the Testing Library import if not already there):

```tsx
function stageSceneId(): string | null {
  return screen
    .getByRole("region", { name: "Presentation stage" })
    .getAttribute("data-scene-id");
}

describe("PresentationApp keyboard navigation", () => {
  it("advances with ArrowRight, Space, and PageDown", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(stageSceneId()).toBe("annotation");

    fireEvent.keyDown(window, { key: " " });
    expect(stageSceneId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageDown" });
    expect(stageSceneId()).toBe("media");
  });

  it("rewinds with ArrowLeft, Shift+Space, and PageUp", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "End" });
    expect(stageSceneId()).toBe("custom");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(stageSceneId()).toBe("media");

    fireEvent.keyDown(window, { key: " ", shiftKey: true });
    expect(stageSceneId()).toBe("data");

    fireEvent.keyDown(window, { key: "PageUp" });
    expect(stageSceneId()).toBe("annotation");

    fireEvent.keyDown(window, { key: "Home" });
    expect(stageSceneId()).toBe("origin");
  });

  it("clamps at both ends instead of wrapping", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(stageSceneId()).toBe("origin");

    fireEvent.keyDown(window, { key: "End" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(stageSceneId()).toBe("custom");
  });

  it("ignores keys originating in editable elements", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "ArrowRight" });

    expect(stageSceneId()).toBe("origin");
    input.remove();
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: the four new tests FAIL (stage stays on `origin`).

- [ ] **Step 3: Implement navigation**

In `src/present/PresentationApp.tsx`, add `useCallback` to the React import, restore the `setStopIndex` setter, and add below the state:

```tsx
const goToStop = useCallback(
  (index: number) => {
    setStopIndex(Math.min(Math.max(index, 0), stops.length - 1));
  },
  [stops.length],
);

useEffect(() => {
  function isEditableTarget(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable)
    );
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (isEditableTarget(event.target)) {
      return;
    }

    switch (event.key) {
      case "ArrowRight":
      case "PageDown":
        setStopIndex((current) => Math.min(current + 1, stops.length - 1));
        break;
      case " ":
        setStopIndex((current) =>
          event.shiftKey ? Math.max(current - 1, 0) : Math.min(current + 1, stops.length - 1),
        );
        break;
      case "ArrowLeft":
      case "PageUp":
        setStopIndex((current) => Math.max(current - 1, 0));
        break;
      case "Home":
        setStopIndex(0);
        break;
      case "End":
        setStopIndex(stops.length - 1);
        break;
      default:
        return;
    }

    event.preventDefault();
  }

  window.addEventListener("keydown", handleKeyDown);

  return () => window.removeEventListener("keydown", handleKeyDown);
}, [stops.length]);
```

(`goToStop` is consumed by the controls in Task 4; if `npx tsc -b` flags it unused meanwhile, add it in Task 4 instead.)

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: PASS (10 tests).

- [ ] **Step 5: Gate and commit**

Run: `npx tsc -b && npm test`
Expected: PASS.

```bash
git add src/present/PresentationApp.tsx src/present/PresentationApp.test.tsx
git commit -m "feat(present): clamped keyboard navigation with an editable-target guard"
```

---

### Task 4: Fading controls — prev/next, progress readout, idle fade

**Files:**
- Modify: `src/present/PresentationApp.tsx`
- Modify: `src/present/PresentationApp.test.tsx`
- Modify: `src/styles/global.css`
- Modify: `src/styles/globalCss.test.ts`

- [ ] **Step 1: Write the failing component tests**

Add to `src/present/PresentationApp.test.tsx` (import `act` from `@testing-library/react` and `afterEach`, `vi` from `vitest`):

```tsx
describe("PresentationApp controls", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("pages with the controls and reports progress", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(screen.getByText("1 / 5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next stop" }));
    expect(stageSceneId()).toBe("annotation");
    expect(screen.getByText("2 / 5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous stop" }));
    expect(stageSceneId()).toBe("origin");
  });

  it("disables the controls at their ends", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    expect(screen.getByRole("button", { name: "Previous stop" })).toBeDisabled();

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByRole("button", { name: "Next stop" })).toBeDisabled();
  });

  it("fades the controls after idle and wakes them on pointer movement", () => {
    vi.useFakeTimers();
    render(<PresentationApp deck={workbenchDeck} />);
    const shell = screen.getByRole("main");

    expect(shell).toHaveAttribute("data-idle", "false");

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(shell).toHaveAttribute("data-idle", "true");

    fireEvent.pointerMove(window);
    expect(shell).toHaveAttribute("data-idle", "false");
  });
});
```

- [ ] **Step 2: Write the failing stylesheet contract test**

Add to `src/styles/globalCss.test.ts` (uses the file's existing `blockFor` helper and `css` string):

```ts
it("fades the presentation controls when the shell goes idle", () => {
  const idleBlock = blockFor('.presentation-shell[data-idle="true"] .presentation-controls {');

  expect(idleBlock).toContain("opacity: 0;");
  expect(idleBlock).toContain("pointer-events: none;");

  const controlsBlock = blockFor(".presentation-controls {");

  expect(controlsBlock).toContain("transition: opacity");
});
```

- [ ] **Step 3: Run to verify failure**

Run: `npx vitest run src/present/PresentationApp.test.tsx src/styles/globalCss.test.ts`
Expected: the four new tests FAIL.

- [ ] **Step 4: Implement the controls and idle state**

In `src/present/PresentationApp.tsx`, add `useRef` to the React import and a module constant:

```tsx
const CONTROLS_IDLE_MS = 2500;
```

Add state and the idle effect after the keyboard effect:

```tsx
const [isIdle, setIdle] = useState(false);
// React 19's useRef requires an explicit initial value.
const idleTimerRef = useRef<number | undefined>(undefined);

useEffect(() => {
  function wake() {
    setIdle(false);
    window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => setIdle(true), CONTROLS_IDLE_MS);
  }

  wake();
  window.addEventListener("pointermove", wake);

  return () => {
    window.removeEventListener("pointermove", wake);
    window.clearTimeout(idleTimerRef.current);
  };
}, []);
```

Replace the returned JSX with:

```tsx
return (
  <main className="presentation-shell" aria-label="Presentation" data-idle={isIdle ? "true" : "false"}>
    <PresentationStage scene={scene} />
    <nav className="presentation-controls" aria-label="Presentation controls">
      <button
        type="button"
        aria-label="Previous stop"
        disabled={stopIndex === 0}
        onClick={() => goToStop(stopIndex - 1)}
      >
        ‹
      </button>
      <p className="presentation-progress">
        {stopIndex + 1} / {stops.length}
      </p>
      <button
        type="button"
        aria-label="Next stop"
        disabled={stopIndex === stops.length - 1}
        onClick={() => goToStop(stopIndex + 1)}
      >
        ›
      </button>
    </nav>
  </main>
);
```

- [ ] **Step 5: Add the stylesheet block**

In `src/styles/global.css`, directly after the `.presentation-stage`-related rules (the block ending with `.presentation-stage .data-viz-metric dd`), add:

```css
.presentation-controls {
  position: fixed;
  bottom: var(--shuttle-space-4);
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  display: flex;
  align-items: center;
  gap: var(--shuttle-space-3);
  padding: var(--shuttle-space-2) var(--shuttle-space-4);
  border: 1px solid rgba(21, 23, 31, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 36px rgba(21, 23, 31, 0.12);
  transition: opacity 240ms ease;
}

.presentation-shell[data-idle="true"] .presentation-controls {
  opacity: 0;
  pointer-events: none;
}

.presentation-controls button {
  padding: 0 var(--shuttle-space-3);
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--shuttle-color-ink);
  font-size: 1.4rem;
  line-height: 1.6;
  cursor: pointer;
}

.presentation-controls button:disabled {
  opacity: 0.3;
  cursor: default;
}

.presentation-controls button:hover:not(:disabled),
.presentation-controls button:focus-visible {
  outline: 2px solid rgba(41, 98, 255, 0.35);
  outline-offset: 2px;
}

.presentation-progress {
  margin: 0;
  color: var(--shuttle-color-ink);
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}
```

- [ ] **Step 6: Run to verify pass**

Run: `npx vitest run src/present/PresentationApp.test.tsx src/styles/globalCss.test.ts`
Expected: PASS (13 + stylesheet tests).

- [ ] **Step 7: Gate and commit**

Run: `npx tsc -b && npm test`
Expected: PASS.

```bash
git add src/present/PresentationApp.tsx src/present/PresentationApp.test.tsx src/styles/global.css src/styles/globalCss.test.ts
git commit -m "feat(present): fading prev/next controls with a progress readout"
```

---

### Task 5: Hash resume — position survives refresh

**Files:**
- Modify: `src/present/PresentationApp.tsx`
- Modify: `src/present/PresentationApp.test.tsx`

- [ ] **Step 1: Write the failing tests**

Add to `src/present/PresentationApp.test.tsx`:

```tsx
describe("PresentationApp hash resume", () => {
  afterEach(() => {
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("restores the stop named by the location hash", () => {
    window.location.hash = "#stop-data";

    render(<PresentationApp deck={workbenchDeck} />);

    expect(stageSceneId()).toBe("data");
    expect(screen.getByText("3 / 5")).toBeInTheDocument();
  });

  it("boots at the first stop for an unrecognized hash", () => {
    window.location.hash = "#stop-ghost";

    render(<PresentationApp deck={workbenchDeck} />);

    expect(stageSceneId()).toBe("origin");
  });

  it("writes the current stop into the hash as navigation happens", () => {
    render(<PresentationApp deck={workbenchDeck} />);

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(window.location.hash).toBe("#stop-annotation");
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: the three new tests FAIL.

- [ ] **Step 3: Implement hash restore and sync**

In `src/present/PresentationApp.tsx`, add a module-level helper next to `presentationStops`:

```tsx
function stopIndexFromHash(hash: string, stops: string[]): number {
  const match = hash.match(/^#stop-(.+)$/);
  const index = match ? stops.indexOf(decodeURIComponent(match[1])) : -1;

  return index >= 0 ? index : 0;
}
```

Change the state initializer:

```tsx
const [stopIndex, setStopIndex] = useState(() => stopIndexFromHash(window.location.hash, stops));
```

Add a sync effect after the title effect:

```tsx
useEffect(() => {
  const sceneId = stops[stopIndex];

  if (!sceneId) {
    return;
  }

  try {
    window.history.replaceState(null, "", `#stop-${encodeURIComponent(sceneId)}`);
  } catch {
    // Same guard as the workbench URL sync: skip a write if the browser's
    // history rate limit ever trips; the next stop change resyncs.
  }
}, [stopIndex, stops]);
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/present/PresentationApp.test.tsx`
Expected: PASS (16 tests).

- [ ] **Step 5: Gate and commit**

Run: `npx tsc -b && npm test`
Expected: PASS.

```bash
git add src/present/PresentationApp.tsx src/present/PresentationApp.test.tsx
git commit -m "feat(present): the current stop rides the location hash across refreshes"
```

---

### Task 6: Boot branch — deck builds render the shell, workbench tree-shakes out

**Files:**
- Modify: `src/main.tsx`

- [ ] **Step 1: Branch the entry on the build-time define**

Replace `src/main.tsx` with:

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { PresentationApp } from "./present/PresentationApp";
import "./styles/global.css";

// __SHUTTLE_DECK__ is a build-time literal, so this branch constant-folds:
// a deck artifact ships only the presentation shell, the workbench build
// only the workbench.
const isDeckArtifact = typeof __SHUTTLE_DECK__ === "string" && __SHUTTLE_DECK__.length > 0;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isDeckArtifact ? <PresentationApp /> : <App />}</React.StrictMode>,
);
```

(`__SHUTTLE_DECK__` is already declared in `src/globals.d.ts`; check, and add `declare const __SHUTTLE_DECK__: string | null;` only if missing.)

- [ ] **Step 2: Verify both builds**

Run: `npx tsc -b && npm test`
Expected: PASS.

Run: `node scripts/export-deck.mjs demo`
Expected: builds `dist/decks/demo/index.html`.

Run (Git Bash): `grep -c "Shuttle workbench" dist/decks/demo/index.html; grep -c "presentation-shell" dist/decks/demo/index.html`
Expected: `0` for the workbench aria-label (tree-shaken away), `>= 1` for the shell. **If the workbench string survives**, constant folding failed — switch the entry to explicit code-splitting and re-verify:

```tsx
const mount = async () => {
  const isDeckArtifact = typeof __SHUTTLE_DECK__ === "string" && __SHUTTLE_DECK__.length > 0;
  const { App } = isDeckArtifact
    ? { App: (await import("./present/PresentationApp")).PresentationApp }
    : await import("./App");

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
};

void mount();
```

Run: `npm run build && grep -c "Shuttle workbench" dist/index.html || grep -c "Shuttle workbench" dist/assets/*.js`
Expected: the workbench build still contains the workbench (count >= 1).

Run: `rm -rf dist`

- [ ] **Step 3: Commit**

```bash
git add src/main.tsx
git commit -m "feat(build): deck artifacts boot the presentation shell, not the workbench"
```

---

### Task 7: End-to-end verification and docs

**Files:**
- Modify: `docs/roadmap.md`

- [ ] **Step 1: Full gate**

Run: `npx tsc -b && npm test`
Expected: PASS, no skips.

- [ ] **Step 2: Export and inspect the artifact**

Run: `node scripts/export-deck.mjs demo && ls dist/decks/demo`
Expected: exactly `index.html`.

Run (Git Bash): `du -h dist/decks/demo/index.html`
Expected: roughly 300 kB (the spike measured 300.38 kB).

- [ ] **Step 3: Update the roadmap**

In `docs/roadmap.md`, replace the single-file export bullet (the one beginning `- Single-file \`--inline\` export alongside the static bundle.` and its `- Survey:` sub-bullet) with:

```markdown
- Deck exports are single-file and presentation-only as of the deck-export
  slice: `npm run export <deck>` emits one `dist/decks/<deck>/index.html`
  that opens from `file://` and boots the fullscreen stage flow at the first
  route stop (`--inline` is gone — single-file is the only flavor). Open
  question deferred: video assets in artifacts.
```

Keep the bullet where it sits in `## Now`; the loom editorial pass owns section moves.

- [ ] **Step 4: Commit**

```bash
git add docs/roadmap.md
git commit -m "docs: roadmap reflects the single-file presentation-only export"
```

- [ ] **Step 5: Browser evidence (main session, not a subagent)**

Per AGENTS.md, visual completion needs browser evidence. From the main session: open `file:///C:/Users/Zebulon/Software%20Projects/shuttle/.claude/worktrees/deck-export/dist/decks/demo/index.html` in the browser pane and verify:

1. Boots chrome-free at the first route stop (per the committed `decks/demo/deck.layout.json` sidecar, if present, else authored order).
2. ArrowRight/ArrowLeft page through; the readout tracks `n / 5`.
3. The controls fade after ~2.5 s idle and wake on pointer movement.
4. An interactive scene (Compounding model or Token playground) responds to input.
5. Refresh mid-deck returns to the same stop (hash resume).
6. Screenshot the first stop and one mid-deck stop as evidence.
