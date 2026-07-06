---
kind: plan
status: superseded
updated: 2026-07-06
---
# Self-demo Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first Shuttle slice: a browser-native infinite-canvas workbench with tactile pan/zoom, sample scenes, command controls, named style/motion handles, and a local preview loop.

**Architecture:** Use React + TypeScript + Vite for the app shell. Keep the first renderer DOM-based, with a named `SceneRenderer` boundary so Canvas/WebGL/Three adapters can be added without rewriting the story, scene, or viewport model.

**Tech Stack:** React, TypeScript, Vite, Vitest, Testing Library, jsdom, CSS custom properties, Motion for React.

---

## File Structure

- Create `package.json`: scripts and dependencies for the Vite/React app.
- Create `index.html`: Vite browser entry.
- Create `tsconfig.json`: strict TypeScript config for app and tests.
- Create `tsconfig.node.json`: TypeScript config for Vite config.
- Create `vite.config.ts`: Vite + React + Vitest configuration.
- Create `vitest.setup.ts`: Testing Library matchers.
- Create `src/main.tsx`: React root bootstrap.
- Create `src/App.tsx`: app composition and state wiring.
- Create `src/app/commands.ts`: command ids, labels, dispatcher helpers, and command reducer.
- Create `src/app/keymap.ts`: keyboard event to command mapping.
- Create `src/app/CommandPalette.tsx`: lightweight command overlay.
- Create `src/app/WorkbenchChrome.tsx`: viewport/scene/status overlay.
- Create `src/canvas/viewport.ts`: pure viewport math.
- Create `src/canvas/useViewportController.ts`: React state wrapper around viewport math.
- Create `src/canvas/useCanvasGestures.ts`: pointer and wheel bindings.
- Create `src/canvas/CanvasPlane.tsx`: full-screen canvas container and transformed scene plane.
- Create `src/renderers/SceneRenderer.tsx`: renderer boundary.
- Create `src/renderers/DomSceneRenderer.tsx`: initial DOM renderer.
- Create `src/scenes/types.ts`: scene and primitive prop types.
- Create `src/scenes/registry.tsx`: scene registry and lookup.
- Create `src/scenes/primitives.tsx`: first primitive scene components.
- Create `src/story/workbenchStory.ts`: declarative scene positions, sizes, route stubs, and camera targets.
- Create `src/styles/tokens.ts`: token object and CSS-variable emitter.
- Create `src/styles/motion.ts`: named motion presets and reduced-motion helper.
- Create `src/styles/global.css`: app reset, tokens, canvas visuals, scene visuals, overlays.
- Create `src/**/*.test.ts(x)`: focused tests for viewport math, commands, keymap, story/registry, and renderer smoke.

## Task 1: Scaffold Vite, React, TypeScript, And Tests

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `vitest.setup.ts`
- Create: `src/main.tsx`
- Create: `src/App.tsx`

- [ ] **Step 1: Create `package.json` with scripts**

Create `package.json`:

```json
{
  "name": "shuttle",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host=127.0.0.1",
    "build": "tsc -b && vite build",
    "preview": "vite preview --host=127.0.0.1",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {},
  "devDependencies": {}
}
```

- [ ] **Step 2: Install app and test dependencies**

Run:

```bash
npm install react react-dom motion
npm install -D @vitejs/plugin-react vite typescript vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @types/react @types/react-dom
```

Expected: `package-lock.json` is created and `package.json` has populated dependencies.

- [ ] **Step 3: Create Vite HTML entry**

Create `index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Shuttle</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Create TypeScript config**

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["DOM", "DOM.Iterable", "ES2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "Node",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "vitest.setup.ts"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

Create `tsconfig.node.json`:

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Node",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
```

- [ ] **Step 5: Create Vite and Vitest config**

Create `vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    passWithNoTests: true,
    setupFiles: "./vitest.setup.ts",
    css: true,
  },
});
```

Create `vitest.setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 6: Create minimal React entry**

Create `src/main.tsx`:

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```

Create `src/App.tsx`:

```tsx
export function App() {
  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      Shuttle workbench
    </main>
  );
}
```

- [ ] **Step 7: Run baseline build and tests**

Run:

```bash
npm run build
npm test
```

Expected: build succeeds. Test command succeeds with no test files because `passWithNoTests` is enabled.

- [ ] **Step 8: Commit scaffold**

Run:

```bash
git add package.json package-lock.json index.html tsconfig.json tsconfig.node.json vite.config.ts vitest.setup.ts src/main.tsx src/App.tsx
git commit -m "feat: scaffold shuttle workbench app"
```

## Task 2: Add Design Tokens And Motion Presets

**Files:**
- Create: `src/styles/tokens.ts`
- Create: `src/styles/motion.ts`
- Create: `src/styles/global.css`
- Create: `src/styles/tokens.test.ts`

- [ ] **Step 1: Write failing token tests**

Create `src/styles/tokens.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { cssVariablesFromTokens, tokens } from "./tokens";

describe("tokens", () => {
  it("exports the core visual token groups", () => {
    expect(tokens.color.canvas).toMatch(/^#/);
    expect(tokens.type.displayFamily).toContain("Inter");
    expect(tokens.space[4]).toBe("1rem");
    expect(tokens.radius.panel).toBe("20px");
    expect(tokens.motion.standard).toBe("240ms");
  });

  it("emits CSS custom properties", () => {
    const css = cssVariablesFromTokens(tokens);

    expect(css).toContain("--shuttle-color-canvas:");
    expect(css).toContain("--shuttle-type-display-family:");
    expect(css).toContain("--shuttle-motion-standard:");
  });
});
```

- [ ] **Step 2: Run tests and verify failure**

Run:

```bash
npm test -- src/styles/tokens.test.ts
```

Expected: FAIL because `src/styles/tokens.ts` does not exist.

- [ ] **Step 3: Implement tokens**

Create `src/styles/tokens.ts`:

```ts
type TokenLeaf = string | Record<string, TokenLeaf>;

export const tokens = {
  color: {
    canvas: "#f6f7fb",
    ink: "#15171f",
    muted: "#656b7a",
    panel: "#ffffff",
    panelAlt: "#eef3ff",
    accent: "#2962ff",
    accentWarm: "#ff7a45",
    grid: "rgba(21, 23, 31, 0.08)",
    shadow: "rgba(21, 23, 31, 0.18)",
  },
  type: {
    displayFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    monoFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace",
    displaySize: "clamp(2.75rem, 5vw, 5.5rem)",
    bodySize: "1rem",
  },
  space: {
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    6: "1.5rem",
    8: "2rem",
    12: "3rem",
  },
  radius: {
    chip: "999px",
    panel: "20px",
    scene: "28px",
  },
  elevation: {
    panel: "0 18px 50px rgba(21, 23, 31, 0.14)",
    floating: "0 28px 80px rgba(21, 23, 31, 0.22)",
  },
  motion: {
    quick: "140ms",
    standard: "240ms",
    slow: "520ms",
    ease: "cubic-bezier(0.2, 0, 0, 1)",
  },
} as const;

export type ShuttleTokens = typeof tokens;

function flattenTokens(value: TokenLeaf, path: string[] = []): Array<[string, string]> {
  if (typeof value === "string") {
    return [[`--shuttle-${path.join("-")}`, value]];
  }

  return Object.entries(value).flatMap(([key, nested]) => flattenTokens(nested, [...path, key]));
}

export function cssVariablesFromTokens(tokenSet: ShuttleTokens): string {
  return flattenTokens(tokenSet)
    .map(([name, value]) => `${name}: ${value};`)
    .join("\n");
}
```

- [ ] **Step 4: Implement motion presets**

Create `src/styles/motion.ts`:

```ts
import { tokens } from "./tokens";

export type MotionPresetName = "instant" | "focus" | "overlay";

export type MotionPreset = {
  durationMs: number;
  easing: string;
};

export const motionPresets: Record<MotionPresetName, MotionPreset> = {
  instant: { durationMs: 0, easing: "linear" },
  focus: { durationMs: 360, easing: tokens.motion.ease },
  overlay: { durationMs: 180, easing: tokens.motion.ease },
};

export function shouldReduceMotion(mediaQueryList: Pick<MediaQueryList, "matches"> | null): boolean {
  return Boolean(mediaQueryList?.matches);
}
```

- [ ] **Step 5: Create global CSS with emitted tokens**

Create `src/styles/global.css`:

```css
:root {
  --shuttle-color-canvas: #f6f7fb;
  --shuttle-color-ink: #15171f;
  --shuttle-color-muted: #656b7a;
  --shuttle-color-panel: #ffffff;
  --shuttle-color-panel-alt: #eef3ff;
  --shuttle-color-accent: #2962ff;
  --shuttle-color-accent-warm: #ff7a45;
  --shuttle-color-grid: rgba(21, 23, 31, 0.08);
  --shuttle-color-shadow: rgba(21, 23, 31, 0.18);
  --shuttle-type-display-family: Inter, ui-sans-serif, system-ui, sans-serif;
  --shuttle-type-mono-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  --shuttle-type-display-size: clamp(2.75rem, 5vw, 5.5rem);
  --shuttle-type-body-size: 1rem;
  --shuttle-radius-chip: 999px;
  --shuttle-radius-panel: 20px;
  --shuttle-radius-scene: 28px;
  --shuttle-elevation-panel: 0 18px 50px rgba(21, 23, 31, 0.14);
  --shuttle-elevation-floating: 0 28px 80px rgba(21, 23, 31, 0.22);
  --shuttle-motion-quick: 140ms;
  --shuttle-motion-standard: 240ms;
  --shuttle-motion-slow: 520ms;
  --shuttle-motion-ease: cubic-bezier(0.2, 0, 0, 1);
  color: var(--shuttle-color-ink);
  font-family: var(--shuttle-type-display-family);
  background: var(--shuttle-color-canvas);
}

* {
  box-sizing: border-box;
}

html,
body,
#root {
  width: 100%;
  height: 100%;
  margin: 0;
  overflow: hidden;
}

button,
input {
  font: inherit;
}

.app-shell {
  width: 100%;
  height: 100%;
  background:
    linear-gradient(var(--shuttle-color-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--shuttle-color-grid) 1px, transparent 1px),
    var(--shuttle-color-canvas);
  background-size: 48px 48px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 1ms !important;
    scroll-behavior: auto !important;
    transition-duration: 1ms !important;
  }
}
```

- [ ] **Step 6: Run token tests**

Run:

```bash
npm test -- src/styles/tokens.test.ts
```

Expected: PASS.

- [ ] **Step 7: Run build**

Run:

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit tokens**

Run:

```bash
git add src/styles/tokens.ts src/styles/motion.ts src/styles/global.css src/styles/tokens.test.ts
git commit -m "feat: add shuttle visual tokens"
```

## Task 3: Implement Viewport Math

**Files:**
- Create: `src/canvas/viewport.ts`
- Create: `src/canvas/viewport.test.ts`

- [ ] **Step 1: Write failing viewport tests**

Create `src/canvas/viewport.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  clampScale,
  focusCameraTarget,
  panViewport,
  resetViewport,
  zoomAtPoint,
  type CameraTarget,
  type ViewportState,
} from "./viewport";

describe("viewport math", () => {
  const viewport: ViewportState = { x: 0, y: 0, scale: 1 };

  it("pans by screen-space deltas", () => {
    expect(panViewport(viewport, { dx: 20, dy: -12 })).toEqual({ x: 20, y: -12, scale: 1 });
  });

  it("clamps scale to the supported range", () => {
    expect(clampScale(0.05)).toBe(0.2);
    expect(clampScale(9)).toBe(4);
    expect(clampScale(1.5)).toBe(1.5);
  });

  it("zooms around a viewport point", () => {
    const result = zoomAtPoint(viewport, {
      point: { x: 400, y: 300 },
      nextScale: 2,
    });

    expect(result.scale).toBe(2);
    expect(result.x).toBe(-400);
    expect(result.y).toBe(-300);
  });

  it("focuses a camera target at the viewport center", () => {
    const target: CameraTarget = { id: "intro", x: 800, y: 400, scale: 0.8 };
    const result = focusCameraTarget(target, { width: 1200, height: 800 });

    expect(result).toEqual({ x: -340, y: 80, scale: 0.8 });
  });

  it("resets to the default viewport", () => {
    expect(resetViewport()).toEqual({ x: 0, y: 0, scale: 1 });
  });
});
```

- [ ] **Step 2: Run viewport tests and verify failure**

Run:

```bash
npm test -- src/canvas/viewport.test.ts
```

Expected: FAIL because `src/canvas/viewport.ts` does not exist.

- [ ] **Step 3: Implement viewport math**

Create `src/canvas/viewport.ts`:

```ts
export type ViewportState = {
  x: number;
  y: number;
  scale: number;
};

export type Point = {
  x: number;
  y: number;
};

export type Size = {
  width: number;
  height: number;
};

export type CameraTarget = {
  id: string;
  x: number;
  y: number;
  scale: number;
};

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 4;
export const DEFAULT_VIEWPORT: ViewportState = { x: 0, y: 0, scale: 1 };

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(scale.toFixed(4))));
}

export function resetViewport(): ViewportState {
  return { ...DEFAULT_VIEWPORT };
}

export function panViewport(viewport: ViewportState, delta: { dx: number; dy: number }): ViewportState {
  return {
    ...viewport,
    x: viewport.x + delta.dx,
    y: viewport.y + delta.dy,
  };
}

export function zoomAtPoint(
  viewport: ViewportState,
  options: { point: Point; nextScale: number },
): ViewportState {
  const nextScale = clampScale(options.nextScale);
  const scaleRatio = nextScale / viewport.scale;

  return {
    scale: nextScale,
    x: options.point.x - (options.point.x - viewport.x) * scaleRatio,
    y: options.point.y - (options.point.y - viewport.y) * scaleRatio,
  };
}

export function focusCameraTarget(target: CameraTarget, viewportSize: Size): ViewportState {
  const scale = clampScale(target.scale);

  return {
    x: viewportSize.width / 2 - target.x * scale,
    y: viewportSize.height / 2 - target.y * scale,
    scale,
  };
}
```

- [ ] **Step 4: Run viewport tests**

Run:

```bash
npm test -- src/canvas/viewport.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit viewport math**

Run:

```bash
git add src/canvas/viewport.ts src/canvas/viewport.test.ts
git commit -m "feat: add viewport math"
```

## Task 4: Add Commands And Keyboard Mapping

**Files:**
- Create: `src/app/commands.ts`
- Create: `src/app/keymap.ts`
- Create: `src/app/commands.test.ts`
- Create: `src/app/keymap.test.ts`

- [ ] **Step 1: Write failing command tests**

Create `src/app/commands.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { commandCatalog, getCommandById } from "./commands";

describe("command catalog", () => {
  it("contains the first Shuttle commands", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "chrome.toggle",
      "palette.toggle",
      "scene.focus.next",
      "scene.focus.previous",
    ]);
  });

  it("looks up commands by id", () => {
    expect(getCommandById("canvas.reset")?.label).toBe("Reset canvas");
    expect(getCommandById("missing.command")).toBeUndefined();
  });
});
```

Create `src/app/keymap.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { commandForKeyboardEvent } from "./keymap";

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return new KeyboardEvent("keydown", init);
}

describe("keyboard map", () => {
  it("maps zoom controls", () => {
    expect(commandForKeyboardEvent(keyEvent({ key: "=" }))).toBe("zoom.in");
    expect(commandForKeyboardEvent(keyEvent({ key: "-" }))).toBe("zoom.out");
  });

  it("maps canvas and chrome commands", () => {
    expect(commandForKeyboardEvent(keyEvent({ key: "0" }))).toBe("canvas.reset");
    expect(commandForKeyboardEvent(keyEvent({ key: "\\" }))).toBe("chrome.toggle");
    expect(commandForKeyboardEvent(keyEvent({ key: "k", metaKey: true }))).toBe("palette.toggle");
  });

  it("maps scene focus commands", () => {
    expect(commandForKeyboardEvent(keyEvent({ key: "ArrowRight" }))).toBe("scene.focus.next");
    expect(commandForKeyboardEvent(keyEvent({ key: "ArrowLeft" }))).toBe("scene.focus.previous");
  });
});
```

- [ ] **Step 2: Run command tests and verify failure**

Run:

```bash
npm test -- src/app/commands.test.ts src/app/keymap.test.ts
```

Expected: FAIL because command modules do not exist.

- [ ] **Step 3: Implement command catalog**

Create `src/app/commands.ts`:

```ts
export type CommandId =
  | "zoom.in"
  | "zoom.out"
  | "canvas.reset"
  | "chrome.toggle"
  | "palette.toggle"
  | "scene.focus.next"
  | "scene.focus.previous";

export type Command = {
  id: CommandId;
  label: string;
  shortcut: string;
};

export const commandCatalog: Command[] = [
  { id: "zoom.in", label: "Zoom in", shortcut: "=" },
  { id: "zoom.out", label: "Zoom out", shortcut: "-" },
  { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
  { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
  { id: "palette.toggle", label: "Command palette", shortcut: "Cmd/Ctrl K" },
  { id: "scene.focus.next", label: "Focus next scene", shortcut: "Right" },
  { id: "scene.focus.previous", label: "Focus previous scene", shortcut: "Left" },
];

export function getCommandById(id: string): Command | undefined {
  return commandCatalog.find((command) => command.id === id);
}
```

- [ ] **Step 4: Implement keyboard map**

Create `src/app/keymap.ts`:

```ts
import type { CommandId } from "./commands";

export function commandForKeyboardEvent(event: KeyboardEvent): CommandId | null {
  const key = event.key.toLowerCase();

  if ((event.metaKey || event.ctrlKey) && key === "k") {
    return "palette.toggle";
  }

  if (event.key === "=" || event.key === "+") return "zoom.in";
  if (event.key === "-") return "zoom.out";
  if (event.key === "0") return "canvas.reset";
  if (event.key === "\\") return "chrome.toggle";
  if (event.key === "ArrowRight") return "scene.focus.next";
  if (event.key === "ArrowLeft") return "scene.focus.previous";

  return null;
}
```

- [ ] **Step 5: Run command tests**

Run:

```bash
npm test -- src/app/commands.test.ts src/app/keymap.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit commands**

Run:

```bash
git add src/app/commands.ts src/app/keymap.ts src/app/commands.test.ts src/app/keymap.test.ts
git commit -m "feat: add workbench commands"
```

## Task 5: Add Story Definition And Scene Registry

**Files:**
- Create: `src/scenes/types.ts`
- Create: `src/scenes/registry.tsx`
- Create: `src/story/workbenchStory.ts`
- Create: `src/story/workbenchStory.test.ts`

- [ ] **Step 1: Write failing story tests**

Create `src/story/workbenchStory.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getSceneComponent, sceneRegistry } from "../scenes/registry";
import { workbenchStory } from "./workbenchStory";

describe("workbench story", () => {
  it("defines sample scenes with registered kinds", () => {
    expect(workbenchStory.scenes.length).toBeGreaterThanOrEqual(5);

    for (const scene of workbenchStory.scenes) {
      expect(sceneRegistry[scene.kind]).toBeDefined();
      expect(scene.width).toBeGreaterThan(0);
      expect(scene.height).toBeGreaterThan(0);
    }
  });

  it("defines camera targets for scene focus", () => {
    expect(workbenchStory.cameraTargets.map((target) => target.id)).toContain("origin");
    expect(workbenchStory.cameraTargets.length).toBeGreaterThanOrEqual(3);
  });

  it("looks up scene components", () => {
    expect(getSceneComponent("title")).toBe(sceneRegistry.title);
  });
});
```

- [ ] **Step 2: Run story tests and verify failure**

Run:

```bash
npm test -- src/story/workbenchStory.test.ts
```

Expected: FAIL because story and registry files do not exist.

- [ ] **Step 3: Define scene types**

Create `src/scenes/types.ts`:

```ts
import type { ComponentType, ReactNode } from "react";

export type SceneKind = "title" | "annotation" | "data" | "media" | "custom";

export type SceneDefinition = {
  id: string;
  kind: SceneKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  eyebrow?: string;
  body?: string;
  accent?: string;
  content?: ReactNode;
};

export type SceneComponentProps = {
  scene: SceneDefinition;
};

export type SceneComponent = ComponentType<SceneComponentProps>;
```

- [ ] **Step 4: Create registry with temporary components**

Create `src/scenes/registry.tsx`:

```tsx
import type { SceneComponent, SceneComponentProps, SceneKind } from "./types";

function PlaceholderScene({ scene }: SceneComponentProps) {
  return (
    <section className={`scene scene-${scene.kind}`} aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p>{scene.body}</p> : null}
      {scene.content}
    </section>
  );
}

export const sceneRegistry: Record<SceneKind, SceneComponent> = {
  title: PlaceholderScene,
  annotation: PlaceholderScene,
  data: PlaceholderScene,
  media: PlaceholderScene,
  custom: PlaceholderScene,
};

export function getSceneComponent(kind: SceneKind): SceneComponent {
  return sceneRegistry[kind];
}
```

- [ ] **Step 5: Define story data**

Create `src/story/workbenchStory.ts`:

```ts
import type { CameraTarget } from "../canvas/viewport";
import type { SceneDefinition } from "../scenes/types";

export type WorkbenchStory = {
  scenes: SceneDefinition[];
  cameraTargets: CameraTarget[];
  route: string[];
};

export const workbenchStory: WorkbenchStory = {
  scenes: [
    {
      id: "origin",
      kind: "title",
      x: 0,
      y: 0,
      width: 760,
      height: 420,
      eyebrow: "Shuttle",
      title: "Infinite canvas workbench",
      body: "A browser-native surface for shaping presentation artifacts with agent-editable handles.",
      accent: "blue",
    },
    {
      id: "annotation",
      kind: "annotation",
      x: 920,
      y: -220,
      width: 460,
      height: 280,
      title: "Annotations",
      body: "Small contextual marks that travel with the canvas.",
      accent: "warm",
    },
    {
      id: "data",
      kind: "data",
      x: 960,
      y: 220,
      width: 560,
      height: 380,
      title: "Data scene",
      body: "A placeholder for charts, metrics, and generated visualizations.",
      accent: "green",
    },
    {
      id: "media",
      kind: "media",
      x: -700,
      y: 320,
      width: 560,
      height: 340,
      title: "Media or embed",
      body: "A future home for images, video, documents, live demos, and tools.",
      accent: "violet",
    },
    {
      id: "custom",
      kind: "custom",
      x: -860,
      y: -260,
      width: 520,
      height: 320,
      title: "Custom React scene",
      body: "When primitives are not enough, bespoke scenes plug into the same canvas.",
      accent: "ink",
    },
  ],
  cameraTargets: [
    { id: "origin", x: 380, y: 210, scale: 0.9 },
    { id: "annotation", x: 1150, y: -80, scale: 1 },
    { id: "data", x: 1240, y: 410, scale: 0.85 },
    { id: "media", x: -420, y: 490, scale: 0.9 },
    { id: "custom", x: -600, y: -100, scale: 0.95 },
  ],
  route: ["origin", "annotation", "data", "media", "custom"],
};
```

- [ ] **Step 6: Run story tests**

Run:

```bash
npm test -- src/story/workbenchStory.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit story model**

Run:

```bash
git add src/scenes/types.ts src/scenes/registry.tsx src/story/workbenchStory.ts src/story/workbenchStory.test.ts
git commit -m "feat: add workbench story model"
```

## Task 6: Render DOM Scenes On The Canvas

**Files:**
- Create: `src/renderers/SceneRenderer.tsx`
- Create: `src/renderers/DomSceneRenderer.tsx`
- Create: `src/scenes/primitives.tsx`
- Modify: `src/scenes/registry.tsx`
- Create: `src/canvas/CanvasPlane.tsx`
- Modify: `src/App.tsx`
- Create: `src/renderers/DomSceneRenderer.test.tsx`

- [ ] **Step 1: Write failing renderer smoke test**

Create `src/renderers/DomSceneRenderer.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomSceneRenderer } from "./DomSceneRenderer";

describe("DomSceneRenderer", () => {
  it("renders a scene by registry kind", () => {
    render(
      <DomSceneRenderer
        scene={{
          id: "origin",
          kind: "title",
          x: 0,
          y: 0,
          width: 640,
          height: 360,
          title: "Canvas workbench",
          body: "Rendered through the DOM renderer.",
        }}
      />,
    );

    expect(screen.getByRole("region", { name: "Canvas workbench" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run renderer test and verify failure**

Run:

```bash
npm test -- src/renderers/DomSceneRenderer.test.tsx
```

Expected: FAIL because renderer files do not exist.

- [ ] **Step 3: Implement primitive scenes**

Create `src/scenes/primitives.tsx`:

```tsx
import type { SceneComponentProps } from "./types";

export function TitleScene({ scene }: SceneComponentProps) {
  return (
    <section className="scene scene-title" role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h1>{scene.title}</h1>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
    </section>
  );
}

export function AnnotationScene({ scene }: SceneComponentProps) {
  return (
    <section className="scene scene-annotation" role="region" aria-label={scene.title}>
      <span className="scene-marker">Note</span>
      <h2>{scene.title}</h2>
      {scene.body ? <p>{scene.body}</p> : null}
    </section>
  );
}

export function DataScene({ scene }: SceneComponentProps) {
  return (
    <section className="scene scene-data" role="region" aria-label={scene.title}>
      <h2>{scene.title}</h2>
      <div className="data-bars" aria-hidden="true">
        <span style={{ height: "44%" }} />
        <span style={{ height: "68%" }} />
        <span style={{ height: "38%" }} />
        <span style={{ height: "82%" }} />
      </div>
      {scene.body ? <p>{scene.body}</p> : null}
    </section>
  );
}

export function MediaScene({ scene }: SceneComponentProps) {
  return (
    <section className="scene scene-media" role="region" aria-label={scene.title}>
      <div className="media-frame" aria-hidden="true" />
      <h2>{scene.title}</h2>
      {scene.body ? <p>{scene.body}</p> : null}
    </section>
  );
}

export function CustomScene({ scene }: SceneComponentProps) {
  return (
    <section className="scene scene-custom" role="region" aria-label={scene.title}>
      <h2>{scene.title}</h2>
      {scene.body ? <p>{scene.body}</p> : null}
      <code>renderers/SceneRenderer</code>
    </section>
  );
}
```

- [ ] **Step 4: Replace temporary registry components**

Modify `src/scenes/registry.tsx`:

```tsx
import {
  AnnotationScene,
  CustomScene,
  DataScene,
  MediaScene,
  TitleScene,
} from "./primitives";
import type { SceneComponent, SceneKind } from "./types";

export const sceneRegistry: Record<SceneKind, SceneComponent> = {
  title: TitleScene,
  annotation: AnnotationScene,
  data: DataScene,
  media: MediaScene,
  custom: CustomScene,
};

export function getSceneComponent(kind: SceneKind): SceneComponent {
  return sceneRegistry[kind];
}
```

- [ ] **Step 5: Implement renderer boundary**

Create `src/renderers/SceneRenderer.tsx`:

```tsx
import type { SceneDefinition } from "../scenes/types";
import { DomSceneRenderer } from "./DomSceneRenderer";

export type SceneRendererProps = {
  scene: SceneDefinition;
};

export function SceneRenderer({ scene }: SceneRendererProps) {
  return <DomSceneRenderer scene={scene} />;
}
```

Create `src/renderers/DomSceneRenderer.tsx`:

```tsx
import { getSceneComponent } from "../scenes/registry";
import type { SceneDefinition } from "../scenes/types";

export type DomSceneRendererProps = {
  scene: SceneDefinition;
};

export function DomSceneRenderer({ scene }: DomSceneRendererProps) {
  const Component = getSceneComponent(scene.kind);

  return (
    <article
      className="scene-node"
      data-scene-id={scene.id}
      style={{
        width: scene.width,
        height: scene.height,
        transform: `translate3d(${scene.x}px, ${scene.y}px, 0)`,
      }}
    >
      <Component scene={scene} />
    </article>
  );
}
```

- [ ] **Step 6: Implement canvas plane**

Create `src/canvas/CanvasPlane.tsx`:

```tsx
import { SceneRenderer } from "../renderers/SceneRenderer";
import type { SceneDefinition } from "../scenes/types";
import type { ViewportState } from "./viewport";

export type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
};

export function CanvasPlane({ scenes, viewport }: CanvasPlaneProps) {
  return (
    <section className="canvas-shell" aria-label="Infinite canvas">
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        }}
      >
        {scenes.map((scene) => (
          <SceneRenderer key={scene.id} scene={scene} />
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 7: Wire app to story and canvas**

Modify `src/App.tsx`:

```tsx
import { CanvasPlane } from "./canvas/CanvasPlane";
import { resetViewport } from "./canvas/viewport";
import { workbenchStory } from "./story/workbenchStory";

export function App() {
  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={resetViewport()} />
    </main>
  );
}
```

- [ ] **Step 8: Add scene CSS**

Append to `src/styles/global.css`:

```css
.canvas-shell {
  position: fixed;
  inset: 0;
  overflow: hidden;
  cursor: grab;
}

.canvas-plane {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
  will-change: transform;
}

.scene-node {
  position: absolute;
  transform-origin: 0 0;
}

.scene {
  width: 100%;
  height: 100%;
  padding: var(--shuttle-space-8, 2rem);
  border: 1px solid rgba(21, 23, 31, 0.08);
  border-radius: var(--shuttle-radius-scene);
  background: color-mix(in srgb, var(--shuttle-color-panel) 92%, var(--shuttle-color-panel-alt));
  box-shadow: var(--shuttle-elevation-panel);
  overflow: hidden;
}

.scene-eyebrow,
.scene-marker {
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
  padding: 0 0.75rem;
  border-radius: var(--shuttle-radius-chip);
  background: var(--shuttle-color-panel-alt);
  color: var(--shuttle-color-accent);
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
}

.scene h1,
.scene h2 {
  margin: 1rem 0 0;
  line-height: 0.96;
  letter-spacing: 0;
}

.scene h1 {
  max-width: 11ch;
  font-size: var(--shuttle-type-display-size);
}

.scene h2 {
  font-size: clamp(2rem, 3vw, 3.4rem);
}

.scene p {
  max-width: 44rem;
  color: var(--shuttle-color-muted);
  font-size: 1.08rem;
  line-height: 1.55;
}

.data-bars {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: end;
  height: 120px;
  gap: 0.75rem;
  margin: 1.5rem 0;
}

.data-bars span {
  display: block;
  border-radius: 999px 999px 0 0;
  background: linear-gradient(180deg, var(--shuttle-color-accent), var(--shuttle-color-accent-warm));
}

.media-frame {
  height: 150px;
  border-radius: 18px;
  background:
    radial-gradient(circle at 24% 30%, rgba(41, 98, 255, 0.35), transparent 24%),
    linear-gradient(135deg, rgba(255, 122, 69, 0.22), rgba(41, 98, 255, 0.18));
}
```

- [ ] **Step 9: Run renderer test and full test suite**

Run:

```bash
npm test -- src/renderers/DomSceneRenderer.test.tsx
npm test
```

Expected: PASS.

- [ ] **Step 10: Run build**

Run:

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 11: Commit canvas rendering**

Run:

```bash
git add src/renderers src/scenes src/canvas/CanvasPlane.tsx src/App.tsx src/styles/global.css
git commit -m "feat: render workbench scenes"
```

## Task 7: Add Viewport Controller And Canvas Gestures

**Files:**
- Create: `src/canvas/useViewportController.ts`
- Create: `src/canvas/useCanvasGestures.ts`
- Modify: `src/canvas/CanvasPlane.tsx`
- Modify: `src/App.tsx`
- Create: `src/canvas/useViewportController.test.ts`

- [ ] **Step 1: Write failing viewport controller test**

Create `src/canvas/useViewportController.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { computeZoomScale } from "./useViewportController";

describe("viewport controller helpers", () => {
  it("computes zoom in and zoom out scales", () => {
    expect(computeZoomScale(1, "in")).toBe(1.15);
    expect(computeZoomScale(1, "out")).toBe(0.8696);
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run:

```bash
npm test -- src/canvas/useViewportController.test.ts
```

Expected: FAIL because controller file does not exist.

- [ ] **Step 3: Implement viewport controller**

Create `src/canvas/useViewportController.ts`:

```ts
import { useCallback, useMemo, useState } from "react";
import {
  focusCameraTarget,
  panViewport,
  resetViewport,
  zoomAtPoint,
  type CameraTarget,
  type Size,
  type ViewportState,
} from "./viewport";

export type ZoomDirection = "in" | "out";

export function computeZoomScale(currentScale: number, direction: ZoomDirection): number {
  const factor = direction === "in" ? 1.15 : 1 / 1.15;
  return Number((currentScale * factor).toFixed(4));
}

export function useViewportController(initialViewport: ViewportState = resetViewport()) {
  const [viewport, setViewport] = useState<ViewportState>(initialViewport);

  const actions = useMemo(
    () => ({
      pan(delta: { dx: number; dy: number }) {
        setViewport((current) => panViewport(current, delta));
      },
      zoom(direction: ZoomDirection, point: { x: number; y: number }) {
        setViewport((current) =>
          zoomAtPoint(current, {
            point,
            nextScale: computeZoomScale(current.scale, direction),
          }),
        );
      },
      zoomToScale(nextScale: number, point: { x: number; y: number }) {
        setViewport((current) => zoomAtPoint(current, { point, nextScale }));
      },
      reset() {
        setViewport(resetViewport());
      },
      focus(target: CameraTarget, size: Size) {
        setViewport(focusCameraTarget(target, size));
      },
    }),
    [],
  );

  const setViewportImmediately = useCallback((nextViewport: ViewportState) => {
    setViewport(nextViewport);
  }, []);

  return { viewport, actions, setViewportImmediately };
}
```

- [ ] **Step 4: Implement canvas gesture hook**

Create `src/canvas/useCanvasGestures.ts`:

```ts
import { useCallback, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";

export type CanvasGestureActions = {
  pan(delta: { dx: number; dy: number }): void;
  zoom(direction: "in" | "out", point: { x: number; y: number }): void;
};

export function useCanvasGestures(actions: CanvasGestureActions) {
  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPoint.current = { x: event.clientX, y: event.clientY };
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!lastPoint.current) return;

      const nextPoint = { x: event.clientX, y: event.clientY };
      actions.pan({
        dx: nextPoint.x - lastPoint.current.x,
        dy: nextPoint.y - lastPoint.current.y,
      });
      lastPoint.current = nextPoint;
    },
    [actions],
  );

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    lastPoint.current = null;
  }, []);

  const onWheel = useCallback(
    (event: ReactWheelEvent<HTMLElement>) => {
      event.preventDefault();
      actions.zoom(event.deltaY < 0 ? "in" : "out", {
        x: event.clientX,
        y: event.clientY,
      });
    },
    [actions],
  );

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onWheel,
  };
}
```

- [ ] **Step 5: Wire gestures into canvas**

Modify `src/canvas/CanvasPlane.tsx`:

```tsx
import { SceneRenderer } from "../renderers/SceneRenderer";
import type { SceneDefinition } from "../scenes/types";
import { useCanvasGestures, type CanvasGestureActions } from "./useCanvasGestures";
import type { ViewportState } from "./viewport";

export type CanvasPlaneProps = {
  scenes: SceneDefinition[];
  viewport: ViewportState;
  gestureActions: CanvasGestureActions;
};

export function CanvasPlane({ scenes, viewport, gestureActions }: CanvasPlaneProps) {
  const gestureHandlers = useCanvasGestures(gestureActions);

  return (
    <section className="canvas-shell" aria-label="Infinite canvas" {...gestureHandlers}>
      <div
        className="canvas-plane"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
        }}
      >
        {scenes.map((scene) => (
          <SceneRenderer key={scene.id} scene={scene} />
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 6: Wire controller into app**

Modify `src/App.tsx`:

```tsx
import { CanvasPlane } from "./canvas/CanvasPlane";
import { useViewportController } from "./canvas/useViewportController";
import { workbenchStory } from "./story/workbenchStory";

export function App() {
  const { viewport, actions } = useViewportController();

  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={viewport} gestureActions={actions} />
    </main>
  );
}
```

- [ ] **Step 7: Run tests and build**

Run:

```bash
npm test -- src/canvas/useViewportController.test.ts
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit gestures**

Run:

```bash
git add src/canvas/useViewportController.ts src/canvas/useCanvasGestures.ts src/canvas/useViewportController.test.ts src/canvas/CanvasPlane.tsx src/App.tsx
git commit -m "feat: add canvas pan and zoom"
```

## Task 8: Add Keyboard Dispatch, Chrome, And Command Palette

**Files:**
- Create: `src/app/CommandPalette.tsx`
- Create: `src/app/WorkbenchChrome.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles/global.css`
- Create: `src/app/CommandPalette.test.tsx`

- [ ] **Step 1: Write failing command palette test**

Create `src/app/CommandPalette.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("renders commands when open", () => {
    render(<CommandPalette isOpen onCommand={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset canvas/ })).toBeInTheDocument();
  });

  it("renders nothing when closed", () => {
    const { container } = render(<CommandPalette isOpen={false} onCommand={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Run palette test and verify failure**

Run:

```bash
npm test -- src/app/CommandPalette.test.tsx
```

Expected: FAIL because `CommandPalette.tsx` does not exist.

- [ ] **Step 3: Implement command palette**

Create `src/app/CommandPalette.tsx`:

```tsx
import { commandCatalog, type CommandId } from "./commands";

export type CommandPaletteProps = {
  isOpen: boolean;
  onCommand(commandId: CommandId): void;
};

export function CommandPalette({ isOpen, onCommand }: CommandPaletteProps) {
  if (!isOpen) return null;

  return (
    <aside className="command-palette" role="dialog" aria-label="Command palette">
      <div className="command-palette-header">
        <strong>Commands</strong>
        <span>Keyboard first, tiny for now</span>
      </div>
      <div className="command-list">
        {commandCatalog.map((command) => (
          <button key={command.id} type="button" onClick={() => onCommand(command.id)}>
            <span>{command.label}</span>
            <kbd>{command.shortcut}</kbd>
          </button>
        ))}
      </div>
    </aside>
  );
}
```

- [ ] **Step 4: Implement workbench chrome**

Create `src/app/WorkbenchChrome.tsx`:

```tsx
import type { ViewportState } from "../canvas/viewport";

export type WorkbenchChromeProps = {
  isVisible: boolean;
  viewport: ViewportState;
  activeSceneId: string;
};

export function WorkbenchChrome({ isVisible, viewport, activeSceneId }: WorkbenchChromeProps) {
  if (!isVisible) return null;

  return (
    <aside className="workbench-chrome" aria-label="Workbench status">
      <span>Scene {activeSceneId}</span>
      <span>x {Math.round(viewport.x)}</span>
      <span>y {Math.round(viewport.y)}</span>
      <span>{Math.round(viewport.scale * 100)}%</span>
    </aside>
  );
}
```

- [ ] **Step 5: Wire command dispatch into app**

Modify `src/App.tsx`:

```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommandPalette } from "./app/CommandPalette";
import type { CommandId } from "./app/commands";
import { commandForKeyboardEvent } from "./app/keymap";
import { WorkbenchChrome } from "./app/WorkbenchChrome";
import { CanvasPlane } from "./canvas/CanvasPlane";
import { useViewportController } from "./canvas/useViewportController";
import { workbenchStory } from "./story/workbenchStory";

export function App() {
  const { viewport, actions } = useViewportController();
  const [chromeVisible, setChromeVisible] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeTargetIndex, setActiveTargetIndex] = useState(0);

  const viewportSize = useMemo(
    () => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }),
    [],
  );

  const dispatchCommand = useCallback(
    (commandId: CommandId) => {
      const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

      if (commandId === "zoom.in") actions.zoom("in", center);
      if (commandId === "zoom.out") actions.zoom("out", center);
      if (commandId === "canvas.reset") actions.reset();
      if (commandId === "chrome.toggle") setChromeVisible((visible) => !visible);
      if (commandId === "palette.toggle") setPaletteOpen((open) => !open);

      if (commandId === "scene.focus.next" || commandId === "scene.focus.previous") {
        setActiveTargetIndex((current) => {
          const direction = commandId === "scene.focus.next" ? 1 : -1;
          const nextIndex =
            (current + direction + workbenchStory.cameraTargets.length) %
            workbenchStory.cameraTargets.length;
          actions.focus(workbenchStory.cameraTargets[nextIndex], viewportSize);
          return nextIndex;
        });
      }
    },
    [actions, viewportSize],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const commandId = commandForKeyboardEvent(event);
      if (!commandId) return;

      event.preventDefault();
      dispatchCommand(commandId);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatchCommand]);

  return (
    <main className="app-shell" aria-label="Shuttle workbench">
      <CanvasPlane scenes={workbenchStory.scenes} viewport={viewport} gestureActions={actions} />
      <WorkbenchChrome
        isVisible={chromeVisible}
        viewport={viewport}
        activeSceneId={workbenchStory.cameraTargets[activeTargetIndex].id}
      />
      <CommandPalette
        isOpen={paletteOpen}
        onCommand={(commandId) => {
          dispatchCommand(commandId);
          setPaletteOpen(false);
        }}
      />
    </main>
  );
}
```

- [ ] **Step 6: Add overlay CSS**

Append to `src/styles/global.css`:

```css
.workbench-chrome,
.command-palette {
  position: fixed;
  z-index: 20;
  border: 1px solid rgba(21, 23, 31, 0.1);
  border-radius: var(--shuttle-radius-panel);
  background: color-mix(in srgb, var(--shuttle-color-panel) 88%, transparent);
  box-shadow: var(--shuttle-elevation-floating);
  backdrop-filter: blur(18px);
}

.workbench-chrome {
  top: 1rem;
  left: 1rem;
  display: flex;
  gap: 0.5rem;
  align-items: center;
  padding: 0.6rem 0.75rem;
  color: var(--shuttle-color-muted);
  font-family: var(--shuttle-type-mono-family);
  font-size: 0.78rem;
}

.command-palette {
  top: 1rem;
  right: 1rem;
  width: min(360px, calc(100vw - 2rem));
  padding: 0.8rem;
}

.command-palette-header {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
  color: var(--shuttle-color-muted);
  font-size: 0.82rem;
}

.command-list {
  display: grid;
  gap: 0.4rem;
}

.command-list button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 2.5rem;
  padding: 0.55rem 0.7rem;
  border: 0;
  border-radius: 14px;
  color: var(--shuttle-color-ink);
  background: transparent;
  cursor: pointer;
}

.command-list button:hover,
.command-list button:focus-visible {
  outline: none;
  background: var(--shuttle-color-panel-alt);
}

kbd {
  padding: 0.2rem 0.45rem;
  border-radius: 8px;
  background: rgba(21, 23, 31, 0.08);
  color: var(--shuttle-color-muted);
  font-family: var(--shuttle-type-mono-family);
  font-size: 0.74rem;
}
```

- [ ] **Step 7: Run tests and build**

Run:

```bash
npm test -- src/app/CommandPalette.test.tsx
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit overlays and command dispatch**

Run:

```bash
git add src/app src/App.tsx src/styles/global.css
git commit -m "feat: add workbench commands and chrome"
```

## Task 9: Update Docs And Run Browser Verification

**Files:**
- Modify: `README.md`
- Modify: `docs/roadmap.md`

- [ ] **Step 1: Update README getting started**

Modify `README.md` `## Getting Started`:

````md
## Getting Started

Install dependencies and run the local preview:

```bash
npm install
npm run dev
```

The app opens as an infinite-canvas workbench. Use pointer drag to pan, wheel or trackpad scroll to zoom, `0` to reset, arrow keys to focus sample scenes, `\` to toggle chrome, and `Cmd/Ctrl+K` to open the command palette.
````

- [ ] **Step 2: Update roadmap current state**

Modify `docs/roadmap.md` `## Now`:

```md
Current focus:

- Run the Vite preview and inspect the infinite-canvas workbench in-browser.
- Tune canvas feel: pan/zoom sensitivity, scene spacing, camera focus, and overlay friction.
- Use the first scene registry, token files, and motion presets as the stable agent-editable handles.
- Promote repeated preview and verification steps into scripts once they stabilize.
```

Keep the existing `## Ideas` section unless a line is now false.

- [ ] **Step 3: Run docs linter**

Run from repo root:

```bash
bash "/c/Users/Zebulon/.codex/plugins/cache/loom/loom/0.0.9/scripts/doc-linter"
```

Expected: `doc-linter: clean`.

- [ ] **Step 4: Run test and build verification**

Run:

```bash
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 5: Start local preview**

Run:

```bash
npm run dev -- --port 5175
```

Expected: Vite serves at `http://127.0.0.1:5175/`.

- [ ] **Step 6: Browser verification checklist**

Open `http://127.0.0.1:5175/` in the Codex browser preview and verify:

- Canvas fills the viewport without page scrollbars.
- Pointer drag pans the plane.
- Wheel or trackpad input zooms around the pointer.
- `0` resets the viewport.
- Arrow keys focus sample scenes.
- `\` toggles the status chrome.
- `Cmd/Ctrl+K` opens the command palette.
- Command palette buttons dispatch commands.
- Scene text does not overlap or spill out at desktop and narrow viewport sizes.
- Reduced-motion system preference is respected by CSS.

- [ ] **Step 7: Commit docs and verification-ready state**

Run:

```bash
git add README.md docs/roadmap.md
git commit -m "docs: document workbench preview loop"
```

## Task 10: Final Gate

**Files:**
- No planned file edits.

- [ ] **Step 1: Run complete verification**

Run:

```bash
npm test
npm run build
bash "/c/Users/Zebulon/.codex/plugins/cache/loom/loom/0.0.9/scripts/doc-linter"
git status --short --branch
```

Expected:

- `npm test` passes.
- `npm run build` passes.
- `doc-linter` reports clean.
- `git status --short --branch` shows clean `feature/self-demo`.

- [ ] **Step 2: Confirm browser state**

With the dev server running, inspect the app in the browser preview and confirm:

- Tactile canvas interactions work.
- The command palette is usable.
- The sample scenes demonstrate title, annotation, data, media, and custom scene primitives.
- The DOM renderer boundary is visible in code.
- No dashboard-style configuration UI was introduced.

- [ ] **Step 3: Record any follow-up in roadmap**

If browser verification exposes a real next action, update `docs/roadmap.md` with one concise `## Now` bullet and commit:

```bash
git add docs/roadmap.md
git commit -m "docs: update workbench follow-up"
```

If no roadmap change is needed, do not create a documentation-only commit.

## Spec Coverage Review

- Infinite canvas workbench: Tasks 6 and 7.
- Tactile pan/zoom: Tasks 3 and 7.
- Keyboard shortcuts and command palette: Tasks 4 and 8.
- Scene registry and primitives: Tasks 5 and 6.
- Declarative story data: Task 5.
- Tokens and motion presets: Task 2.
- DOM renderer with future adapter boundary: Task 6.
- Type checking, build, tests, and browser verification: Tasks 1, 2, 3, 4, 5, 6, 7, 8, 9, and 10.
- Deferred items remain deferred: no persistence, no scene dragging, no route editor, no export, no Canvas/WebGL/Three implementation, and no style dashboard.
