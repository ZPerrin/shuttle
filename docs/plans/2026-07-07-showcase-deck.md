---
kind: plan
status: hardened
updated: 2026-07-07
---
# Showcase Deck Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand `decks/demo/` from its one-scene skeleton into the five showcase scenes of [the showcase deck spec](../specs/2026-07-06-showcase-deck-design.md) — a deck that argues the browser substrate by dramatizing one irreducible advantage per scene (live compute, explorable data, embedded tool, native motion) behind a live thesis title.

**Architecture:** Each scene is a `custom`-kind `SceneDefinition` whose `content` is a self-contained interactive React component under `decks/demo/scenes/`. No changes to `SceneKind`, the scene registry, or the renderers: the existing `CustomScene` → `SceneBody` path renders `scene.content` inside `div.scene-content` in both the canvas preview and the fullscreen stage. `decks/demo/index.ts` wires the five components as scene `content` via `createElement` (the deck loader globs `decks/*/index.ts`, so this file must stay `.ts`, not `.tsx`).

**Tech Stack:** React 18 + TypeScript, Vite, Vitest + jsdom + `@testing-library/react`. Dependency-free visuals only — SVG, Canvas 2D, CSS custom properties, Web Animations API. No new runtime dependencies.

---

## Parallelism strategy (read this first)

The point of this plan's shape is to let **all five scene tasks (Phase B) run as concurrent subagents**. That is only safe because Phase A freezes every shared surface first.

**Shared (serial) surfaces — all written in Phase A, frozen thereafter:**
- `decks/demo/index.ts` — imports all five components and defines `scenes`/`cameraTargets`/`route`. Phase B never edits it.
- `vitest.setup.ts` — gains a `matchMedia` mock (jsdom has none; reduced-motion tests need it).
- `decks/demo/scenes/prefersReducedMotion.ts` — one shared reduced-motion hook consumed by the thesis and field scenes (DRY; avoids two agents inventing it).
- `src/decks/demo.test.ts` — deck-shape test.
- `src/styles/global.css` — a single shared `.scene-custom` base rule (optional, minimal). Individual scene styling does **not** go here.

**Isolated (parallel) surfaces — one scene owns each, no cross-talk:**
- Each scene B-task touches only `decks/demo/scenes/<Name>.tsx`, `decks/demo/scenes/<name>.css`, and `decks/demo/scenes/<Name>.test.tsx` (plus, for the model scene, a pure `compounding.ts` + test). Co-located per-scene CSS files (imported by the component) are a deliberate refinement of the spec's "add to `global.css`" line, made to remove the last shared-file contention. Global design **tokens** stay in `global.css`; each scene only writes its own `.demo-<scene>-*` rules.

**Execution guidance for the orchestrator:** After Phase A is committed and green, dispatch B1–B5. Per `.loom/warp.md`, a Sonnet-class agent handles 2–3 of these well, so a sensible batching is two waves (e.g. B1+B3+B4 mechanical, then B2+B5 which carry the most logic) — or all five at once if capacity allows. Each B-task is independently committable. Phase C is a single serial convergence pass.

**Gate every task on `npm run build` (which is `tsc -b && vite build`) OR at minimum `npx tsc -b && npx vitest run` together — never vitest alone.** This repo's TS project references let a change pass vitest while `tsc -b` fails.

---

## File structure

```
decks/demo/
  deck.meta.json                       # exists, correct — do not change
  index.ts                             # A4: full 5-scene wiring (createElement)
  scenes/
    prefersReducedMotion.ts            # A2: shared hook
    prefersReducedMotion.test.ts       # A2
    ThesisTitle.tsx / .css / .test.tsx # B1  (frame — pointer-reactive title)
    CompoundingModel.tsx / .css / .test.tsx  # B2 (live compute)
    compounding.ts / compounding.test.ts     # B2 pure model
    ExplorableData.tsx / .css / .test.tsx    # B3 (explorable data)
    TokenPlayground.tsx / .css / .test.tsx   # B4 (embedded tool)
    GenerativeField.tsx / .css / .test.tsx   # B5 (native motion)
src/decks/demo.test.ts                 # A3: deck-shape test
vitest.setup.ts                        # A1: matchMedia mock
src/styles/global.css                  # A5: one .scene-custom base rule
```

Shared contract every scene component honors (frozen by Phase A):
- **Named export** matching the filename: `export function CompoundingModel()`, etc. No props.
- Wrap the interactive root and call `event.stopPropagation()` on **both** `onPointerDown` and `onClick` so canvas pan/zoom never steals the gesture (the repo idiom from `data-viz-swap` / `annotation-scenario-button`).
- Any animation respects `usePrefersReducedMotion()` with a static fallback.
- Own only `.demo-<scene>-*` CSS classes; import your own `./<name>.css`.

---

## Phase A — Preamble (serial, one head)

### Task A1: matchMedia mock in the test setup

**Files:**
- Modify: `vitest.setup.ts`

- [ ] **Step 1: Add a jsdom `matchMedia` mock**

jsdom does not implement `window.matchMedia`; any component that calls it (thesis, field) throws in tests without this. Default `matches: false` (motion allowed); reduced-motion tests override per-test with `vi.spyOn`.

```ts
import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })) as unknown as typeof window.matchMedia;
}
```

- [ ] **Step 2: Verify existing tests still pass**

Run: `npx vitest run`
Expected: PASS (no behavioral change to existing suites).

- [ ] **Step 3: Commit**

```bash
git add vitest.setup.ts
git commit -m "test: mock matchMedia in jsdom setup for reduced-motion scenes"
```

### Task A2: shared reduced-motion hook

**Files:**
- Create: `decks/demo/scenes/prefersReducedMotion.ts`
- Test: `decks/demo/scenes/prefersReducedMotion.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePrefersReducedMotion } from "./prefersReducedMotion";

function mockMatchMedia(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      }) as unknown as MediaQueryList,
  );
}

describe("usePrefersReducedMotion", () => {
  it("returns false when the user has not asked to reduce motion", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
  });

  it("returns true when reduce is requested", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run decks/demo/scenes/prefersReducedMotion.test.ts`
Expected: FAIL — cannot find module `./prefersReducedMotion`.

- [ ] **Step 3: Write the hook**

```ts
import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function readInitial(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(QUERY).matches;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(readInitial);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(QUERY);
    const onChange = () => setReduced(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run decks/demo/scenes/prefersReducedMotion.test.ts`
Expected: PASS (both cases).

- [ ] **Step 5: Commit**

```bash
git add decks/demo/scenes/prefersReducedMotion.ts decks/demo/scenes/prefersReducedMotion.test.ts
git commit -m "feat: add shared prefers-reduced-motion hook for demo scenes"
```

### Task A3: deck-shape test for `demo`

**Files:**
- Create: `src/decks/demo.test.ts`

This asserts the spec's deck-shape requirement explicitly (the generic `registry.test.ts` covers all decks, but this pins `demo`'s exact scene list and is the TDD anchor for A4). It imports the deck content directly.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import demo from "../../decks/demo";
import { CANVAS_SLIDE_SIZE } from "../workbench/canvasModel";

const EXPECTED_IDS = [
  "demo-thesis",
  "demo-model",
  "demo-data",
  "demo-tokens",
  "demo-field",
];

describe("demo deck content", () => {
  it("has the five showcase scenes in order", () => {
    expect(demo.scenes.map((scene) => scene.id)).toEqual(EXPECTED_IDS);
  });

  it("uses custom-kind scenes sized to the canvas slide", () => {
    for (const scene of demo.scenes) {
      expect(scene.kind).toBe("custom");
      expect(scene.width).toBe(CANVAS_SLIDE_SIZE.width);
      expect(scene.height).toBe(CANVAS_SLIDE_SIZE.height);
      expect(scene.content).toBeTruthy();
    }
  });

  it("has one camera target and one route entry per scene, ids unique", () => {
    expect(demo.cameraTargets.map((target) => target.id)).toEqual(EXPECTED_IDS);
    expect(demo.route).toEqual(EXPECTED_IDS);
    expect(new Set(demo.scenes.map((scene) => scene.id)).size).toBe(
      demo.scenes.length,
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/decks/demo.test.ts`
Expected: FAIL — the skeleton deck has only `demo-thesis`, so the id-list and camera-target assertions fail.

- [ ] **Step 3: (no implementation here)** — A4 makes it pass. Do not commit A3 alone; commit together with A4.

### Task A4: wire `decks/demo/index.ts` to all five scenes (via stubs)

**Files:**
- Modify: `decks/demo/index.ts`
- Create (stubs): `decks/demo/scenes/ThesisTitle.tsx`, `CompoundingModel.tsx`, `ExplorableData.tsx`, `TokenPlayground.tsx`, `GenerativeField.tsx`

The stubs exist so `index.ts` compiles and the deck loads with five placeholder scenes; Phase B replaces each stub's body. This is what "sorting the preamble" means — after A4 the deck shape is real and frozen.

- [ ] **Step 1: Create the five stub components**

Each file (adjust the export name per file):

`decks/demo/scenes/ThesisTitle.tsx`
```tsx
export function ThesisTitle() {
  return <div className="demo-thesis" data-testid="demo-thesis" />;
}
```
`decks/demo/scenes/CompoundingModel.tsx`
```tsx
export function CompoundingModel() {
  return <div className="demo-model" data-testid="demo-model" />;
}
```
`decks/demo/scenes/ExplorableData.tsx`
```tsx
export function ExplorableData() {
  return <div className="demo-data" data-testid="demo-data" />;
}
```
`decks/demo/scenes/TokenPlayground.tsx`
```tsx
export function TokenPlayground() {
  return <div className="demo-tokens" data-testid="demo-tokens" />;
}
```
`decks/demo/scenes/GenerativeField.tsx`
```tsx
export function GenerativeField() {
  return <div className="demo-field" data-testid="demo-field" />;
}
```

- [ ] **Step 2: Replace `decks/demo/index.ts` entirely**

```ts
import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SceneDefinition } from "../../src/scenes/types";
import { CANVAS_SLIDE_SIZE } from "../../src/workbench/canvasModel";
import { CompoundingModel } from "./scenes/CompoundingModel";
import { ExplorableData } from "./scenes/ExplorableData";
import { GenerativeField } from "./scenes/GenerativeField";
import { ThesisTitle } from "./scenes/ThesisTitle";
import { TokenPlayground } from "./scenes/TokenPlayground";

const GAP = 240;
const STRIDE = CANVAS_SLIDE_SIZE.width + GAP;

const definitions = [
  {
    id: "demo-thesis",
    title: "A slide is a picture. A web page is a program.",
    eyebrow: "The slide is a program",
    content: createElement(ThesisTitle),
  },
  {
    id: "demo-model",
    title: "Compounding",
    eyebrow: "Live compute",
    content: createElement(CompoundingModel),
  },
  {
    id: "demo-data",
    title: "Explorable data",
    eyebrow: "Ask in the room",
    content: createElement(ExplorableData),
  },
  {
    id: "demo-tokens",
    title: "Token playground",
    eyebrow: "Real software, embedded",
    content: createElement(TokenPlayground),
  },
  {
    id: "demo-field",
    title: "Field",
    eyebrow: "Motion is native",
    content: createElement(GenerativeField),
  },
];

const scenes: SceneDefinition[] = definitions.map((definition, index) => ({
  id: definition.id,
  kind: "custom",
  x: index * STRIDE,
  y: 0,
  width: CANVAS_SLIDE_SIZE.width,
  height: CANVAS_SLIDE_SIZE.height,
  title: definition.title,
  eyebrow: definition.eyebrow,
  content: definition.content,
}));

const content: DeckContent = {
  scenes,
  cameraTargets: scenes.map((scene) => ({
    id: scene.id,
    x: scene.x + CANVAS_SLIDE_SIZE.width / 2,
    y: scene.y + CANVAS_SLIDE_SIZE.height / 2,
    scale: 1,
  })),
  route: scenes.map((scene) => scene.id),
};

export default content;
```

- [ ] **Step 3: Run the deck-shape + registry tests**

Run: `npx vitest run src/decks/demo.test.ts src/decks/registry.test.ts`
Expected: PASS — five scenes, five camera targets, matching route, unique ids.

- [ ] **Step 4: Full typecheck**

Run: `npx tsc -b`
Expected: exits 0. If it fails with TS6307 (a file not listed in its project), confirm `decks/**` is included by the tsconfig project that owns the app sources; add it there in this step (see `.loom/warp.md` experiment on project references).

- [ ] **Step 5: Commit A3 + A4 together**

```bash
git add src/decks/demo.test.ts decks/demo/index.ts decks/demo/scenes/*.tsx
git commit -m "feat: wire demo deck to five showcase scene stubs"
```

### Task A5: shared custom-scene base style (optional, minimal)

**Files:**
- Modify: `src/styles/global.css`

- [ ] **Step 1: Add one base rule** so custom scene content fills the slide consistently. Append near the existing `.scene-*` block:

```css
.scene-custom .scene-content {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}

.scene-custom .scene-content > * {
  flex: 1 1 auto;
  min-width: 0;
}
```

- [ ] **Step 2: Verify build**

Run: `npx tsc -b && npx vitest run`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/styles/global.css
git commit -m "style: add base layout for custom demo scene content"
```

**End of Phase A — preamble frozen. Dispatch Phase B in parallel.**

---

## Phase B — Scenes (parallel; each task is independent and self-contained)

Every B-task: replace the stub component body, add its co-located CSS, add its test. Import your own CSS at the top of the component. Use the shared `stopPropagation` idiom. Gate on `npx tsc -b && npx vitest run <your test file>` before committing.

Reusable idiom for every interactive scene root:
```tsx
const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
// ... <div ... onPointerDown={stop} onClick={stop}>
```

### Task B1: ThesisTitle — a cover that's alive (frame)

A pointer-reactive typographic flourish. The scene's real heading is the `<h2>` that `SceneBody` renders from `scene.title`; this component attaches to the surrounding `[data-scene-id="demo-thesis"]` host (present in both the canvas `<article>` and the stage `<section>`) and sets CSS custom properties that the heading leans toward. Under reduced motion it attaches nothing and sets nothing.

**Files:**
- Modify: `decks/demo/scenes/ThesisTitle.tsx`
- Create: `decks/demo/scenes/ThesisTitle.css`
- Test: `decks/demo/scenes/ThesisTitle.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThesisTitle } from "./ThesisTitle";

function setReducedMotion(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      }) as unknown as MediaQueryList,
  );
}

function renderInHost() {
  const utils = render(
    <div data-scene-id="demo-thesis">
      <div className="scene">
        <ThesisTitle />
      </div>
    </div>,
  );
  return utils.container.querySelector<HTMLElement>('[data-scene-id="demo-thesis"]')!;
}

afterEach(() => vi.restoreAllMocks());

describe("ThesisTitle", () => {
  it("leans toward the pointer by setting CSS custom properties on the host", () => {
    setReducedMotion(false);
    const host = renderInHost();
    fireEvent.pointerMove(host, { clientX: 100, clientY: 40 });
    expect(host.style.getPropertyValue("--demo-thesis-lean-x")).not.toBe("");
  });

  it("sets no lean under reduced motion", () => {
    setReducedMotion(true);
    const host = renderInHost();
    fireEvent.pointerMove(host, { clientX: 100, clientY: 40 });
    expect(host.style.getPropertyValue("--demo-thesis-lean-x")).toBe("");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run decks/demo/scenes/ThesisTitle.test.tsx`
Expected: FAIL — stub sets no custom properties.

- [ ] **Step 3: Implement the component**

```tsx
import { useEffect, useRef } from "react";
import "./ThesisTitle.css";
import { usePrefersReducedMotion } from "./prefersReducedMotion";

export function ThesisTitle() {
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = rootRef.current?.closest<HTMLElement>(
      '[data-scene-id="demo-thesis"]',
    );
    if (!host || reduced) {
      return;
    }
    const onMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const width = rect.width || 1;
      const height = rect.height || 1;
      const leanX = (event.clientX - rect.left) / width - 0.5;
      const leanY = (event.clientY - rect.top) / height - 0.5;
      host.style.setProperty("--demo-thesis-lean-x", leanX.toFixed(3));
      host.style.setProperty("--demo-thesis-lean-y", leanY.toFixed(3));
    };
    host.addEventListener("pointermove", onMove);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.style.removeProperty("--demo-thesis-lean-x");
      host.style.removeProperty("--demo-thesis-lean-y");
    };
  }, [reduced]);

  return (
    <div className="demo-thesis" ref={rootRef} aria-hidden="true">
      <span className="demo-thesis-orb" />
      <span className="demo-thesis-grid" />
    </div>
  );
}
```

- [ ] **Step 4: Add the CSS**

`decks/demo/scenes/ThesisTitle.css`
```css
.demo-thesis {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.demo-thesis-orb {
  position: absolute;
  inset: -20%;
  background: radial-gradient(
    40% 40% at
      calc(50% + var(--demo-thesis-lean-x, 0) * 30%)
      calc(50% + var(--demo-thesis-lean-y, 0) * 30%),
    color-mix(in srgb, var(--shuttle-color-accent) 35%, transparent),
    transparent 70%
  );
  transition: background var(--shuttle-motion-smooth);
}

.demo-thesis-grid {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(var(--shuttle-color-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--shuttle-color-grid) 1px, transparent 1px);
  background-size: 32px 32px;
  transform: translate(
    calc(var(--demo-thesis-lean-x, 0) * -12px),
    calc(var(--demo-thesis-lean-y, 0) * -12px)
  );
  transition: transform var(--shuttle-motion-smooth);
}

/* Make SceneBody's heading the pointer-reactive hero for this scene only. */
[data-scene-id="demo-thesis"] .scene > h2 {
  position: relative;
  z-index: 1;
  font-size: var(--shuttle-type-display-size);
  line-height: 1.02;
  transform: translate(
    calc(var(--demo-thesis-lean-x, 0) * 10px),
    calc(var(--demo-thesis-lean-y, 0) * 10px)
  );
  transition: transform var(--shuttle-motion-smooth);
}

@media (prefers-reduced-motion: reduce) {
  .demo-thesis-orb,
  .demo-thesis-grid,
  [data-scene-id="demo-thesis"] .scene > h2 {
    transition: none;
    transform: none;
  }
}
```

- [ ] **Step 5: Verify**

Run: `npx tsc -b && npx vitest run decks/demo/scenes/ThesisTitle.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add decks/demo/scenes/ThesisTitle.tsx decks/demo/scenes/ThesisTitle.css decks/demo/scenes/ThesisTitle.test.tsx
git commit -m "feat: pointer-reactive thesis title scene"
```

### Task B2: CompoundingModel — a slide that computes live (live compute)

A pure model plus a controlled component: three sliders (starting value, monthly rate, horizon) drive an SVG line chart and a big `aria-live` headline that recompute on every input event. The pure function is deterministic and separately unit-tested.

**Files:**
- Create: `decks/demo/scenes/compounding.ts`
- Test: `decks/demo/scenes/compounding.test.ts`
- Modify: `decks/demo/scenes/CompoundingModel.tsx`
- Create: `decks/demo/scenes/CompoundingModel.css`
- Test: `decks/demo/scenes/CompoundingModel.test.tsx`

- [ ] **Step 1: Write the failing pure-model test**

```ts
import { describe, expect, it } from "vitest";
import { computeCompounding } from "./compounding";

describe("computeCompounding", () => {
  it("returns months + 1 points beginning at the starting value", () => {
    const series = computeCompounding({
      startingValue: 100,
      monthlyRate: 0,
      months: 3,
    });
    expect(series).toEqual([100, 100, 100, 100]);
  });

  it("doubles every month at a 100% monthly rate", () => {
    const series = computeCompounding({
      startingValue: 100,
      monthlyRate: 100,
      months: 3,
    });
    expect(series).toEqual([100, 200, 400, 800]);
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npx vitest run decks/demo/scenes/compounding.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the pure model**

`decks/demo/scenes/compounding.ts`
```ts
export type CompoundingInput = {
  startingValue: number;
  monthlyRate: number; // percent per month, e.g. 5 means 5%
  months: number;
};

export function computeCompounding({
  startingValue,
  monthlyRate,
  months,
}: CompoundingInput): number[] {
  const factor = 1 + monthlyRate / 100;
  const series: number[] = [];
  let value = startingValue;
  for (let month = 0; month <= months; month += 1) {
    series.push(value);
    value *= factor;
  }
  return series;
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npx vitest run decks/demo/scenes/compounding.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing component test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CompoundingModel } from "./CompoundingModel";

describe("CompoundingModel", () => {
  it("recomputes the headline when the monthly rate changes", () => {
    render(<CompoundingModel />);
    const before = screen.getByRole("status").textContent;
    fireEvent.change(screen.getByLabelText("Monthly rate"), {
      target: { value: "20" },
    });
    expect(screen.getByRole("status").textContent).not.toEqual(before);
  });
});
```

- [ ] **Step 6: Run it to confirm it fails**

Run: `npx vitest run decks/demo/scenes/CompoundingModel.test.tsx`
Expected: FAIL — stub has no controls or status output.

- [ ] **Step 7: Implement the component**

```tsx
import { useMemo, useState } from "react";
import "./CompoundingModel.css";
import { computeCompounding } from "./compounding";

const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const CHART_WIDTH = 560;
const CHART_HEIGHT = 220;

export function CompoundingModel() {
  const [startingValue, setStartingValue] = useState(1000);
  const [monthlyRate, setMonthlyRate] = useState(5);
  const [months, setMonths] = useState(24);

  const series = useMemo(
    () => computeCompounding({ startingValue, monthlyRate, months }),
    [startingValue, monthlyRate, months],
  );
  const final = series[series.length - 1];
  const max = Math.max(...series);
  const min = Math.min(...series);
  const span = max - min || 1;
  const points = series
    .map((value, index) => {
      const x = (index / (series.length - 1 || 1)) * CHART_WIDTH;
      const y = CHART_HEIGHT - ((value - min) / span) * CHART_HEIGHT;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="demo-model" onPointerDown={stop} onClick={stop}>
      <output className="demo-model-headline" aria-live="polite">
        {currency.format(final)}
      </output>
      <svg
        className="demo-model-chart"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label="Projected compounding growth curve"
      >
        <polyline className="demo-model-line" fill="none" points={points} />
      </svg>
      <div className="demo-model-controls">
        <label className="demo-model-control">
          Starting value
          <input
            type="range"
            min={100}
            max={10000}
            step={100}
            value={startingValue}
            onChange={(event) => setStartingValue(Number(event.currentTarget.value))}
          />
          <span>{currency.format(startingValue)}</span>
        </label>
        <label className="demo-model-control">
          Monthly rate
          <input
            type="range"
            min={0}
            max={20}
            step={0.5}
            value={monthlyRate}
            onChange={(event) => setMonthlyRate(Number(event.currentTarget.value))}
          />
          <span>{monthlyRate}% / mo</span>
        </label>
        <label className="demo-model-control">
          Horizon
          <input
            type="range"
            min={1}
            max={60}
            step={1}
            value={months}
            onChange={(event) => setMonths(Number(event.currentTarget.value))}
          />
          <span>{months} mo</span>
        </label>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Add the CSS**

`decks/demo/scenes/CompoundingModel.css`
```css
.demo-model {
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: var(--shuttle-space-4);
  width: 100%;
}

.demo-model-headline {
  font-family: var(--shuttle-type-mono-family);
  font-size: clamp(2rem, 6vw, var(--shuttle-type-display-size));
  color: var(--shuttle-color-accent);
}

.demo-model-chart {
  width: 100%;
  height: auto;
  background: var(--shuttle-color-panel-alt);
  border-radius: var(--shuttle-radius-panel);
}

.demo-model-line {
  stroke: var(--shuttle-color-accent);
  stroke-width: 3;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.demo-model-controls {
  display: grid;
  gap: var(--shuttle-space-3);
}

.demo-model-control {
  display: grid;
  grid-template-columns: 8rem 1fr auto;
  align-items: center;
  gap: var(--shuttle-space-3);
  font-size: var(--shuttle-type-body-size);
  color: var(--shuttle-color-muted);
}

.demo-model-control span {
  font-family: var(--shuttle-type-mono-family);
  color: var(--shuttle-color-ink);
  justify-self: end;
}
```

- [ ] **Step 9: Verify**

Run: `npx tsc -b && npx vitest run decks/demo/scenes/compounding.test.ts decks/demo/scenes/CompoundingModel.test.tsx`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add decks/demo/scenes/compounding.ts decks/demo/scenes/compounding.test.ts decks/demo/scenes/CompoundingModel.tsx decks/demo/scenes/CompoundingModel.css decks/demo/scenes/CompoundingModel.test.tsx
git commit -m "feat: live compounding model scene"
```

### Task B3: ExplorableData — answer the question in the room (explorable data)

A fixed 3-cohort dataset. Legend buttons toggle each cohort's line on/off (`aria-pressed`); hovering the chart moves a readout to the nearest point (`aria-live`); a framing switch flips weekly ↔ cumulative with a CSS transition.

**Files:**
- Modify: `decks/demo/scenes/ExplorableData.tsx`
- Create: `decks/demo/scenes/ExplorableData.css`
- Test: `decks/demo/scenes/ExplorableData.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExplorableData } from "./ExplorableData";

describe("ExplorableData", () => {
  it("toggles a cohort off and on via its legend button", () => {
    render(<ExplorableData />);
    const northToggle = screen.getByRole("button", { name: /north/i });
    expect(northToggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("demo-data-line-north")).toBeInTheDocument();

    fireEvent.click(northToggle);
    expect(northToggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("demo-data-line-north")).not.toBeInTheDocument();
  });

  it("updates the readout when the chart is hovered", () => {
    render(<ExplorableData />);
    const readout = screen.getByRole("status");
    const before = readout.textContent;
    fireEvent.pointerMove(screen.getByTestId("demo-data-chart"), {
      clientX: 10,
      clientY: 10,
    });
    expect(screen.getByRole("status").textContent).not.toEqual(before);
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npx vitest run decks/demo/scenes/ExplorableData.test.tsx`
Expected: FAIL — stub renders nothing interactive.

- [ ] **Step 3: Implement the component**

```tsx
import { useMemo, useState } from "react";
import "./ExplorableData.css";

const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

type Cohort = { id: string; label: string; weekly: number[] };

const COHORTS: Cohort[] = [
  { id: "north", label: "North", weekly: [12, 18, 22, 30, 41, 55] },
  { id: "south", label: "South", weekly: [8, 11, 19, 26, 30, 38] },
  { id: "delta", label: "Delta", weekly: [5, 9, 14, 16, 24, 33] },
];

const WEEKS = COHORTS[0].weekly.length;
const CHART_WIDTH = 560;
const CHART_HEIGHT = 220;

function cumulative(values: number[]): number[] {
  let sum = 0;
  return values.map((value) => (sum += value));
}

type Framing = "weekly" | "cumulative";

export function ExplorableData() {
  const [visible, setVisible] = useState<Record<string, boolean>>({
    north: true,
    south: true,
    delta: true,
  });
  const [framing, setFraming] = useState<Framing>("weekly");
  const [hover, setHover] = useState(WEEKS - 1);

  const framed = useMemo(
    () =>
      COHORTS.map((cohort) => ({
        ...cohort,
        values: framing === "weekly" ? cohort.weekly : cumulative(cohort.weekly),
      })),
    [framing],
  );

  const shown = framed.filter((cohort) => visible[cohort.id]);
  const max =
    Math.max(1, ...shown.flatMap((cohort) => cohort.values)) || 1;

  const toX = (index: number) => (index / (WEEKS - 1)) * CHART_WIDTH;
  const toY = (value: number) => CHART_HEIGHT - (value / max) * CHART_HEIGHT;

  const onHover = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.width ? (event.clientX - rect.left) / rect.width : 0;
    const index = Math.min(WEEKS - 1, Math.max(0, Math.round(ratio * (WEEKS - 1))));
    setHover(index);
  };

  return (
    <div className="demo-data" onPointerDown={stop} onClick={stop}>
      <div className="demo-data-legend">
        {framed.map((cohort) => (
          <button
            key={cohort.id}
            type="button"
            className="demo-data-toggle"
            aria-pressed={visible[cohort.id]}
            onClick={() =>
              setVisible((prev) => ({ ...prev, [cohort.id]: !prev[cohort.id] }))
            }
          >
            <span className={`demo-data-swatch demo-data-swatch-${cohort.id}`} />
            {cohort.label}
          </button>
        ))}
        <button
          type="button"
          className="demo-data-framing"
          onClick={() =>
            setFraming((prev) => (prev === "weekly" ? "cumulative" : "weekly"))
          }
        >
          View: {framing}
        </button>
      </div>

      <svg
        className="demo-data-chart"
        data-testid="demo-data-chart"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label="Cohort growth by week"
        onPointerMove={onHover}
      >
        {shown.map((cohort) => (
          <polyline
            key={cohort.id}
            data-testid={`demo-data-line-${cohort.id}`}
            className={`demo-data-line demo-data-line-${cohort.id}`}
            fill="none"
            points={cohort.values
              .map((value, index) => `${toX(index)},${toY(value)}`)
              .join(" ")}
          />
        ))}
        <line
          className="demo-data-cursor"
          x1={toX(hover)}
          y1={0}
          x2={toX(hover)}
          y2={CHART_HEIGHT}
        />
      </svg>

      <output className="demo-data-readout" role="status" aria-live="polite">
        Week {hover + 1} ·{" "}
        {shown
          .map((cohort) => `${cohort.label} ${cohort.values[hover]}`)
          .join(" · ") || "no cohorts shown"}
      </output>
    </div>
  );
}
```

- [ ] **Step 4: Add the CSS**

`decks/demo/scenes/ExplorableData.css`
```css
.demo-data {
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: var(--shuttle-space-3);
  width: 100%;
}

.demo-data-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--shuttle-space-2);
}

.demo-data-toggle,
.demo-data-framing {
  display: inline-flex;
  align-items: center;
  gap: var(--shuttle-space-2);
  padding: var(--shuttle-space-1) var(--shuttle-space-3);
  border: 1px solid var(--shuttle-color-grid);
  border-radius: var(--shuttle-radius-chip);
  background: var(--shuttle-color-panel);
  color: var(--shuttle-color-ink);
  font-size: var(--shuttle-type-body-size);
  cursor: pointer;
}

.demo-data-toggle[aria-pressed="false"] {
  opacity: 0.4;
}

.demo-data-swatch {
  width: 0.75rem;
  height: 0.75rem;
  border-radius: var(--shuttle-radius-chip);
}

.demo-data-swatch-north,
.demo-data-line-north {
  color: var(--shuttle-color-accent);
}
.demo-data-swatch-south,
.demo-data-line-south {
  color: var(--shuttle-color-accent-warm);
}
.demo-data-swatch-delta,
.demo-data-line-delta {
  color: var(--shuttle-color-muted);
}
.demo-data-swatch {
  background: currentColor;
}

.demo-data-chart {
  width: 100%;
  height: auto;
  background: var(--shuttle-color-panel-alt);
  border-radius: var(--shuttle-radius-panel);
}

.demo-data-line {
  stroke: currentColor;
  stroke-width: 3;
  stroke-linejoin: round;
  stroke-linecap: round;
  transition: opacity var(--shuttle-motion-smooth);
}

.demo-data-cursor {
  stroke: var(--shuttle-color-ink);
  stroke-dasharray: 4 4;
  opacity: 0.4;
}

.demo-data-readout {
  font-family: var(--shuttle-type-mono-family);
  color: var(--shuttle-color-ink);
}

@media (prefers-reduced-motion: reduce) {
  .demo-data-line {
    transition: none;
  }
}
```

- [ ] **Step 5: Verify**

Run: `npx tsc -b && npx vitest run decks/demo/scenes/ExplorableData.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add decks/demo/scenes/ExplorableData.tsx decks/demo/scenes/ExplorableData.css decks/demo/scenes/ExplorableData.test.tsx
git commit -m "feat: explorable cohort data scene"
```

### Task B4: TokenPlayground — a scene that hosts real software (embedded tool)

Three sliders (hue, corner radius, spacing) feed CSS custom properties scoped to a preview subtree; a miniature UI restyles live. On-brand: this is the token discipline Shuttle already uses.

**Files:**
- Modify: `decks/demo/scenes/TokenPlayground.tsx`
- Create: `decks/demo/scenes/TokenPlayground.css`
- Test: `decks/demo/scenes/TokenPlayground.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TokenPlayground } from "./TokenPlayground";

describe("TokenPlayground", () => {
  it("writes the hue slider value to the preview subtree custom property", () => {
    render(<TokenPlayground />);
    const preview = screen.getByTestId("demo-tokens-preview");
    fireEvent.change(screen.getByLabelText("Hue"), { target: { value: "120" } });
    expect(preview.style.getPropertyValue("--demo-token-hue")).toBe("120");
  });

  it("writes the radius slider value to the preview subtree custom property", () => {
    render(<TokenPlayground />);
    const preview = screen.getByTestId("demo-tokens-preview");
    fireEvent.change(screen.getByLabelText("Corner radius"), {
      target: { value: "24" },
    });
    expect(preview.style.getPropertyValue("--demo-token-radius")).toBe("24px");
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npx vitest run decks/demo/scenes/TokenPlayground.test.tsx`
Expected: FAIL — stub has no preview or controls.

- [ ] **Step 3: Implement the component**

```tsx
import { useState, type CSSProperties } from "react";
import "./TokenPlayground.css";

const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

export function TokenPlayground() {
  const [hue, setHue] = useState(220);
  const [radius, setRadius] = useState(16);
  const [space, setSpace] = useState(12);

  const previewStyle = {
    "--demo-token-hue": String(hue),
    "--demo-token-radius": `${radius}px`,
    "--demo-token-space": `${space}px`,
  } as CSSProperties;

  return (
    <div className="demo-tokens" onPointerDown={stop} onClick={stop}>
      <div
        className="demo-tokens-preview"
        data-testid="demo-tokens-preview"
        style={previewStyle}
      >
        <article className="demo-tokens-card">
          <h3>Live tokens</h3>
          <p>Every control rewrites a CSS custom property.</p>
          <div className="demo-tokens-actions">
            <button type="button" className="demo-tokens-primary">
              Primary
            </button>
            <button type="button" className="demo-tokens-ghost">
              Ghost
            </button>
            <span className="demo-tokens-chip">chip</span>
          </div>
        </article>
      </div>

      <div className="demo-tokens-controls">
        <label className="demo-tokens-control">
          Hue
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={hue}
            onChange={(event) => setHue(Number(event.currentTarget.value))}
          />
          <span>{hue}°</span>
        </label>
        <label className="demo-tokens-control">
          Corner radius
          <input
            type="range"
            min={0}
            max={32}
            step={1}
            value={radius}
            onChange={(event) => setRadius(Number(event.currentTarget.value))}
          />
          <span>{radius}px</span>
        </label>
        <label className="demo-tokens-control">
          Spacing
          <input
            type="range"
            min={4}
            max={28}
            step={1}
            value={space}
            onChange={(event) => setSpace(Number(event.currentTarget.value))}
          />
          <span>{space}px</span>
        </label>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Add the CSS**

`decks/demo/scenes/TokenPlayground.css`
```css
.demo-tokens {
  display: grid;
  grid-template-columns: 1fr minmax(12rem, 18rem);
  gap: var(--shuttle-space-6);
  width: 100%;
  align-items: center;
}

.demo-tokens-preview {
  --demo-token-accent: hsl(var(--demo-token-hue, 220) 90% 55%);
  display: grid;
  place-items: center;
  padding: var(--demo-token-space, 12px);
  background: var(--shuttle-color-panel-alt);
  border-radius: var(--shuttle-radius-panel);
}

.demo-tokens-card {
  display: grid;
  gap: var(--demo-token-space, 12px);
  padding: calc(var(--demo-token-space, 12px) * 1.5);
  background: var(--shuttle-color-panel);
  border-radius: var(--demo-token-radius, 16px);
  box-shadow: var(--shuttle-elevation-panel);
}

.demo-tokens-actions {
  display: flex;
  gap: var(--demo-token-space, 12px);
  align-items: center;
}

.demo-tokens-primary,
.demo-tokens-ghost,
.demo-tokens-chip {
  border-radius: var(--demo-token-radius, 16px);
  padding: var(--shuttle-space-2) var(--shuttle-space-4);
  font-size: var(--shuttle-type-body-size);
  border: 1px solid var(--demo-token-accent);
}

.demo-tokens-primary {
  background: var(--demo-token-accent);
  color: var(--shuttle-color-panel);
}

.demo-tokens-ghost {
  background: transparent;
  color: var(--demo-token-accent);
}

.demo-tokens-chip {
  border-radius: var(--shuttle-radius-chip);
  color: var(--demo-token-accent);
}

.demo-tokens-controls {
  display: grid;
  gap: var(--shuttle-space-3);
}

.demo-tokens-control {
  display: grid;
  grid-template-columns: 7rem 1fr auto;
  align-items: center;
  gap: var(--shuttle-space-3);
  color: var(--shuttle-color-muted);
}

.demo-tokens-control span {
  font-family: var(--shuttle-type-mono-family);
  color: var(--shuttle-color-ink);
  justify-self: end;
}
```

- [ ] **Step 5: Verify**

Run: `npx tsc -b && npx vitest run decks/demo/scenes/TokenPlayground.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add decks/demo/scenes/TokenPlayground.tsx decks/demo/scenes/TokenPlayground.css decks/demo/scenes/TokenPlayground.test.tsx
git commit -m "feat: live token playground scene"
```

### Task B5: GenerativeField — motion as a native material (native motion)

A `<canvas>` particle field on a `requestAnimationFrame` loop that eases toward the pointer. Under `prefers-reduced-motion: reduce` the loop never starts and a single static frame is drawn. The RAF is cancelled on unmount.

**Files:**
- Modify: `decks/demo/scenes/GenerativeField.tsx`
- Create: `decks/demo/scenes/GenerativeField.css`
- Test: `decks/demo/scenes/GenerativeField.test.tsx`

- [ ] **Step 1: Write the failing test**

jsdom does not run a real RAF; stub the globals so we can assert scheduling and teardown without pixels.

```tsx
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GenerativeField } from "./GenerativeField";

function setReducedMotion(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("GenerativeField", () => {
  it("does not start the RAF loop under reduced motion", () => {
    setReducedMotion(true);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    render(<GenerativeField />);
    expect(raf).not.toHaveBeenCalled();
  });

  it("cancels the RAF loop on unmount", () => {
    setReducedMotion(false);
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = render(<GenerativeField />);
    unmount();
    expect(cancel).toHaveBeenCalledWith(42);
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npx vitest run decks/demo/scenes/GenerativeField.test.tsx`
Expected: FAIL — stub schedules no animation frame.

- [ ] **Step 3: Implement the component**

```tsx
import { useEffect, useRef } from "react";
import "./GenerativeField.css";
import { usePrefersReducedMotion } from "./prefersReducedMotion";

const COUNT = 90;

type Particle = { x: number; y: number; vx: number; vy: number };

export function GenerativeField() {
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      return;
    }

    const width = (canvas.width = canvas.clientWidth || 960);
    const height = (canvas.height = canvas.clientHeight || 540);

    const particles: Particle[] = Array.from({ length: COUNT }, (_, index) => ({
      x: ((index * 97) % width),
      y: ((index * 61) % height),
      vx: 0,
      vy: 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const target = { x: pointerRef.current.x * width, y: pointerRef.current.y * height };
      ctx.fillStyle = "rgba(41, 98, 255, 0.7)";
      for (const p of particles) {
        p.vx += (target.x - p.x) * 0.0008;
        p.vy += (target.y - p.y) * 0.0008;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.x += p.vx;
        p.y += p.vy;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reduced) {
      draw();
      return;
    }

    let frame = requestAnimationFrame(function loop() {
      draw();
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduced]);

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    pointerRef.current = {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };

  return (
    <div
      className="demo-field"
      onPointerMove={onPointerMove}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <canvas ref={canvasRef} className="demo-field-canvas" aria-hidden="true" />
    </div>
  );
}
```

- [ ] **Step 4: Add the CSS**

`decks/demo/scenes/GenerativeField.css`
```css
.demo-field {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 16rem;
  border-radius: var(--shuttle-radius-panel);
  overflow: hidden;
  background: radial-gradient(
    120% 120% at 50% 0%,
    var(--shuttle-color-panel-alt),
    var(--shuttle-color-canvas)
  );
}

.demo-field-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
```

- [ ] **Step 5: Verify**

Run: `npx tsc -b && npx vitest run decks/demo/scenes/GenerativeField.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add decks/demo/scenes/GenerativeField.tsx decks/demo/scenes/GenerativeField.css decks/demo/scenes/GenerativeField.test.tsx
git commit -m "feat: generative pointer-reactive field scene"
```

---

## Phase C — Convergence (serial, one head)

### Task C1: integrate, verify in the browser, and finish

**Files:** none new — this is verification and any small cross-scene fixups discovered live.

- [ ] **Step 1: Full green build**

Run: `npm run build && npx vitest run`
Expected: `tsc -b` and `vite build` both succeed; every suite passes. Fix any TS project-reference gap here (add `decks/**` to the owning tsconfig `include` if `tsc -b` reports TS6307), then re-run.

- [ ] **Step 2: Launch the pinned preview**

Use the harness preview on **port 5188** (`.claude/launch.json` → `shuttle-dev`). Open the default deck (no `?deck=` param loads `demo`).

- [ ] **Step 3: Canvas pass** — pan/zoom across the five scenes. Confirm: sliders/toggles respond and do **not** trigger canvas pan (stopPropagation working); thesis heading leans toward the pointer; field particles chase the pointer; nothing overflows its slide envelope.

- [ ] **Step 4: Stage pass** — enter the fullscreen stage for each scene (route order thesis → model → data → tokens → field). Confirm each is responsive and legible in the real viewport, not fixed to 960×540.

- [ ] **Step 5: Reduced-motion pass** — set the OS/browser `prefers-reduced-motion: reduce` (or emulate it in devtools) and reload. Confirm: thesis heading is static, field renders one static frame (no animation), transitions are suppressed.

- [ ] **Step 6: Keyboard/a11y spot check** — Tab into each scene; sliders and toggle buttons are focusable and operable; `aria-live` readouts (headline, data readout) announce on change.

- [ ] **Step 7: Update the roadmap** — mark the showcase-deck slice done and move it out of "Next slice" in `docs/roadmap.md`.

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "docs: mark showcase deck slice complete"
```

- [ ] **Step 9: Hand off to weave** for close-out (RSI retro, durable-doc distillation, merge to master) per `.loom/loom.toml` (`[weave] cleanup=always, rsi=always`).

---

## Self-review (against the spec)

**Spec coverage:**
- Thesis (frame / pointer-reactive, reduced-motion static) → B1. ✓
- Compounding (live compute, pure deterministic model, SVG chart + headline) → B2. ✓
- Explorable data (series toggle, hover tooltip, framing switch, aria-live, keyboard) → B3. ✓
- Token playground (hue/radius/spacing → scoped CSS custom props on a preview subtree) → B4. ✓
- Field (canvas RAF eased to pointer, reduced-motion static frame, RAF cleanup) → B5. ✓
- Architecture: `custom`-kind scenes, no `SceneKind`/registry/renderer changes, `createElement` wiring in `index.ts`, left-to-right layout with per-scene camera targets → A4. ✓
- Interaction/a11y: dual `stopPropagation` idiom, `aria-live` readouts, reduced-motion fallbacks, responsive relative sizing → each B-task + C1. ✓
- Testing: model math unit test (B2), series-toggle + readout (B3), token-property update (B4), RAF-not-started + teardown (B5), deck shape (A3). ✓
- Out of scope respected: no deck-picker, no new `SceneKind`, no new runtime deps, no remote data. ✓

**Deviation flagged:** per-scene co-located CSS files (`scenes/<name>.css`) instead of appending all showcase styles to `global.css`. Rationale: removes the last shared-file write contention so the five scene tasks run truly in parallel, and co-locates files that change together. Global design tokens remain the source of truth in `global.css`; scenes consume them and add only `.demo-<scene>-*` rules. If the operator prefers strict spec adherence, collapse the five CSS files into `global.css` as a serial step in Phase C (this reintroduces a merge point but changes no behavior).

**Type consistency:** `usePrefersReducedMotion(): boolean` (A2) consumed identically by B1/B5; `computeCompounding(CompoundingInput): number[]` (B2) shared by model + test; scene export names match the imports frozen in `index.ts` (A4). Camera target `{id,x,y,scale}` and `CANVAS_SLIDE_SIZE.{width,height}` used per their real definitions.
