---
kind: plan
status: living
updated: 2026-07-22
---

# Excalidraw Drill-Down Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draw a deck's 20k-foot diagram in a dev-only Excalidraw surface, bind drawn elements to the deck's own slides, and ship only a stamped SVG + a thin interaction layer: click a drawn box → in-slide full-page modal carousel of the bound slides.

**Architecture:** Two committed sidecars per deck (`deck.drawing.json` scene+bindings, `deck.drawing.svg` baked/stamped) written by a dev-only Vite endpoint mirroring `deckLayoutDevPlugin`. A reusable `DiagramSlide` renders the SVG inline with pan/zoom (lifted from `ArchitectureSlide`) and delegates clicks on `[data-bound-slides]` groups to a `DrilldownModal` that pages real `SlideDefinition` content. Excalidraw itself is lazy-loaded behind `import.meta.env.DEV` so production folds it out entirely.

**Tech Stack:** `@excalidraw/excalidraw` (dev-only), React 19, Vite 8, Vitest (jsdom + node envs).

**Spec:** `docs/specs/2026-07-22-excalidraw-drilldown-spec.md`

---

## File structure

| File | Responsibility |
|---|---|
| `src/drawing/drawingSidecar.ts` | `DeckDrawing`/`DrawingBindings` types, `validateDeckDrawing`, `parseDeckDrawing` (pure, env-free) |
| `src/drawing/stampDrawingSvg.ts` | Post-process `exportToSvg` markup: stamp `data-element-id`/`data-bound-slides` (browser/jsdom) |
| `src/drawing/DrawingSurface.tsx` | Dev-only authoring surface: Excalidraw + binding panel + save; `window.__shuttleDrawing` probe |
| `src/build/deckDrawingDevPlugin.ts` | `/__shuttle/deck-drawing` GET/POST endpoint; `resolveDeckDrawingWrite` |
| `src/slides/DiagramSlide.tsx` + `DiagramSlide.css` | Reusable shipped diagram slide: inline SVG, pan/zoom, hotspot delegation |
| `src/slides/DrilldownModal.tsx` | Full-page (in-slide) modal carousel over bound `SlideDefinition`s |
| `src/slides/fitWorld.ts` | Generalized fit math (extracted from `fitArchitectureWorld`'s shape) |
| `decks/drawn-overview/*` | Demo/template deck: meta, index, detail slides, committed drawing sidecars |
| `src/App.tsx` (modify) | `?draw=<deckId>` dev-only mount of `DrawingSurface` |
| `vite.config.ts` (modify) | Register plugin; watch-ignore the two new sidecars |

Notation: element ids come from the Excalidraw scene; bound groups carry `data-bound-slides="id1 id2"` (space-separated slide ids).

---

### Task 1: Spike — verify `exportToSvg` group↔element correspondence

This is the load-bearing unknown. Everything in Task 2 assumes: one top-level `<g>` per non-deleted scene element, in scene order. Verify before building.

**Files:**
- Create (temporary): `src/drawing/spike.test.tsx` — deleted at the end of this task.

- [ ] **Step 1: Install the package**

```bash
npm install --save-dev @excalidraw/excalidraw
```

Expected: installs cleanly against React 19 (peer range covers 17–19). Note the installed version in the commit message.

- [ ] **Step 2: Write the spike probe**

```tsx
// src/drawing/spike.test.tsx — TEMPORARY, deleted at end of Task 1
import { describe, expect, it } from "vitest";
import { convertToExcalidrawElements, exportToSvg } from "@excalidraw/excalidraw";

describe("exportToSvg structure spike", () => {
  it("renders one top-level <g> per non-deleted element, in scene order", async () => {
    const elements = convertToExcalidrawElements([
      { type: "rectangle", x: 0, y: 0, width: 200, height: 100 },
      { type: "rectangle", x: 300, y: 0, width: 200, height: 100 },
      { type: "ellipse", x: 0, y: 200, width: 150, height: 150 },
    ]);
    const svg = await exportToSvg({
      elements,
      appState: { exportBackground: false },
      files: null,
    });
    const groups = Array.from(svg.children).filter((n) => n.tagName === "g");

    console.log("element ids:", elements.map((e) => e.id));
    console.log("svg children:", Array.from(svg.children).map((n) => n.tagName));
    console.log(svg.outerHTML.slice(0, 2000));

    expect(groups.length).toBe(elements.length);
  });
});
```

- [ ] **Step 3: Run it and read the output**

Run: `npx vitest run src/drawing/spike.test.tsx`

Three outcomes:
- **PASS** — assumption holds. Record in the Task 2 commit message.
- **FAIL in jsdom for environmental reasons** (font loading, canvas APIs): run the same probe in the real dev app instead — add a temporary call in `src/main.tsx` behind `if (import.meta.env.DEV)`, start the dev server, read the console output via the Browser pane, then revert `main.tsx`.
- **FAIL structurally** (groups ≠ elements, e.g. nested/extra groups): note the actual structure. If groups are nested one level down or carry recognizable structure, adjust the walk in Task 2's `stampDrawingSvg` to match reality. If no per-element correspondence exists at all, STOP — the spec names the fallback (same-viewBox overlay built from element geometry); raise it before proceeding.

Also check with a **labeled** rectangle (`label: { text: "Box" }`) — `convertToExcalidrawElements` produces two elements (container + bound text); confirm the count still matches.

- [ ] **Step 4: Delete the spike file, commit the dependency**

```bash
rm src/drawing/spike.test.tsx
git add package.json package-lock.json
git commit -m "chore(drawing): add @excalidraw/excalidraw (dev-only dependency) — spike confirmed per-element <g> export"
```

---

### Task 2: Drawing sidecar types + `stampDrawingSvg`

**Files:**
- Create: `src/drawing/drawingSidecar.ts`
- Create: `src/drawing/drawingSidecar.test.ts`
- Create: `src/drawing/stampDrawingSvg.ts`
- Create: `src/drawing/stampDrawingSvg.test.ts`

- [ ] **Step 1: Write failing tests for validation**

```ts
// src/drawing/drawingSidecar.test.ts
import { describe, expect, it } from "vitest";
import { parseDeckDrawing, validateDeckDrawing } from "./drawingSidecar";

const validDrawing = {
  version: 1,
  scene: { type: "excalidraw", version: 2, elements: [{ id: "a" }] },
  bindings: { a: { slideIds: ["slide-1", "slide-2"] } },
};

describe("validateDeckDrawing", () => {
  it("accepts a valid drawing", () => {
    expect(validateDeckDrawing(validDrawing)).toBeNull();
  });

  it("accepts empty bindings", () => {
    expect(validateDeckDrawing({ ...validDrawing, bindings: {} })).toBeNull();
  });

  it("rejects a non-object", () => {
    expect(validateDeckDrawing(null)).toBe("not an object");
  });

  it("rejects a wrong version", () => {
    expect(validateDeckDrawing({ ...validDrawing, version: 2 })).toBe("unsupported version");
  });

  it("rejects a scene without an elements array", () => {
    expect(validateDeckDrawing({ ...validDrawing, scene: { elements: "nope" } })).toBe(
      "scene must have an elements array",
    );
  });

  it("rejects a binding without a slideIds string array", () => {
    expect(
      validateDeckDrawing({ ...validDrawing, bindings: { a: { slideIds: [1] } } }),
    ).toBe('binding "a" must have slideIds: string[]');
  });
});

describe("parseDeckDrawing", () => {
  it("returns the typed drawing when valid", () => {
    expect(parseDeckDrawing(validDrawing).bindings.a.slideIds).toEqual(["slide-1", "slide-2"]);
  });

  it("throws with the reason when invalid", () => {
    expect(() => parseDeckDrawing({})).toThrow(/invalid deck drawing/);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/drawing/drawingSidecar.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `drawingSidecar.ts`**

```ts
// src/drawing/drawingSidecar.ts
/** One drawn element's drill-down: the run of deck slides it opens. */
export type DrawingBinding = { slideIds: string[] };
export type DrawingBindings = Record<string, DrawingBinding>;

/** Excalidraw scene JSON is opaque to shuttle beyond the elements array. */
export type DrawingScene = { elements: unknown[] } & Record<string, unknown>;

export type DeckDrawing = {
  version: 1;
  scene: DrawingScene;
  bindings: DrawingBindings;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Null when valid; otherwise the human-readable reason (plugin 400 body). */
export function validateDeckDrawing(value: unknown): string | null {
  if (!isRecord(value)) return "not an object";
  if (value.version !== 1) return "unsupported version";
  if (!isRecord(value.scene) || !Array.isArray(value.scene.elements)) {
    return "scene must have an elements array";
  }
  if (!isRecord(value.bindings)) return "bindings must be an object";
  for (const [elementId, binding] of Object.entries(value.bindings)) {
    if (
      !isRecord(binding) ||
      !Array.isArray(binding.slideIds) ||
      !binding.slideIds.every((id) => typeof id === "string")
    ) {
      return `binding "${elementId}" must have slideIds: string[]`;
    }
  }
  return null;
}

export function parseDeckDrawing(value: unknown): DeckDrawing {
  const reason = validateDeckDrawing(value);
  if (reason) throw new Error(`invalid deck drawing: ${reason}`);
  return value as DeckDrawing;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/drawing/drawingSidecar.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Write failing tests for the stamping pass**

```ts
// src/drawing/stampDrawingSvg.test.ts
import { describe, expect, it } from "vitest";
import { stampDrawingSvg } from "./stampDrawingSvg";

// Shape mirrors exportToSvg output: defs + optional background rect, then one
// top-level <g> per non-deleted element in scene order (spike-confirmed).
const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><defs></defs><rect x="0" y="0" width="400" height="300" fill="#fff"></rect><g stroke="#000"><rect x="10" y="10" width="100" height="50"></rect></g><g stroke="#000"><rect x="200" y="10" width="100" height="50"></rect></g><g stroke="#000"><ellipse cx="60" cy="200" rx="40" ry="40"></ellipse></g></svg>`;

describe("stampDrawingSvg", () => {
  it("stamps data-element-id on every group, in order", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {});

    expect(stamped).toContain('data-element-id="a"');
    expect(stamped).toContain('data-element-id="b"');
    expect(stamped).toContain('data-element-id="c"');
    // Order preserved: a's group still contains the first rect.
    expect(stamped.indexOf('data-element-id="a"')).toBeLessThan(stamped.indexOf('x="10"'));
  });

  it("stamps data-bound-slides only on bound groups, space-separated", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {
      b: { slideIds: ["s1", "s2"] },
    });

    expect(stamped).toContain('data-bound-slides="s1 s2"');
    expect(stamped.match(/data-bound-slides/g)).toHaveLength(1);
  });

  it("ignores bindings whose element no longer exists", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {
      ghost: { slideIds: ["s1"] },
    });

    expect(stamped).not.toContain("data-bound-slides");
  });

  it("throws on a group/element count mismatch so authoring fails loudly", () => {
    expect(() => stampDrawingSvg(svgMarkup, ["a", "b"], {})).toThrow(/mismatch/);
  });

  it("leaves non-group children (defs, background rect) unstamped", () => {
    const stamped = stampDrawingSvg(svgMarkup, ["a", "b", "c"], {});

    expect(stamped).toContain("<defs");
    expect(stamped.match(/data-element-id/g)).toHaveLength(3);
  });
});
```

- [ ] **Step 6: Run to verify failure**

Run: `npx vitest run src/drawing/stampDrawingSvg.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 7: Implement `stampDrawingSvg.ts`**

If the spike found a different structure (nested groups etc.), adjust the group walk here — the tests' synthetic markup must mirror the *real* export structure observed in Task 1.

```ts
// src/drawing/stampDrawingSvg.ts
import type { DrawingBindings } from "./drawingSidecar";

/**
 * Stamp exportToSvg output so every element's <g> is addressable and bound
 * groups are CSS/JS-targetable. Runs in the authoring browser at save time;
 * the stamped result is committed, so an upstream structure change breaks
 * here — loudly, dev-side — never in a shipped artifact.
 */
export function stampDrawingSvg(
  svgMarkup: string,
  elementIds: string[],
  bindings: DrawingBindings,
): string {
  const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  const svg = doc.documentElement;
  // Spike-confirmed (Task 1): one top-level <g> per non-deleted element,
  // in scene order; defs/background nodes are not <g>.
  const groups = Array.from(svg.children).filter((node) => node.tagName === "g");

  if (groups.length !== elementIds.length) {
    throw new Error(
      `stampDrawingSvg: group/element mismatch (${groups.length} groups, ${elementIds.length} elements) — Excalidraw export structure changed?`,
    );
  }

  groups.forEach((group, index) => {
    const elementId = elementIds[index];
    group.setAttribute("data-element-id", elementId);
    const binding = bindings[elementId];
    if (binding && binding.slideIds.length > 0) {
      group.setAttribute("data-bound-slides", binding.slideIds.join(" "));
    }
  });

  return new XMLSerializer().serializeToString(svg);
}
```

- [ ] **Step 8: Run to verify pass**

Run: `npx vitest run src/drawing/stampDrawingSvg.test.ts src/drawing/drawingSidecar.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/drawing/drawingSidecar.ts src/drawing/drawingSidecar.test.ts src/drawing/stampDrawingSvg.ts src/drawing/stampDrawingSvg.test.ts
git commit -m "feat(drawing): deck drawing sidecar types + SVG stamping pass"
```

---

### Task 3: `deckDrawingDevPlugin` + Vite wiring

**Files:**
- Create: `src/build/deckDrawingDevPlugin.ts`
- Create: `src/build/deckDrawingDevPlugin.test.ts`
- Modify: `vite.config.ts`

- [ ] **Step 1: Write failing resolver tests** (pattern: `src/build/deckLayoutDevPlugin.test.ts`)

```ts
// src/build/deckDrawingDevPlugin.test.ts
// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveDeckDrawingWrite } from "./deckDrawingDevPlugin";

let decksRoot: string;

beforeAll(() => {
  decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-decks-"));
  mkdirSync(path.join(decksRoot, "demo"), { recursive: true });
  writeFileSync(
    path.join(decksRoot, "demo", "deck.meta.json"),
    JSON.stringify({ id: "demo", title: "Demo" }),
  );
});

afterAll(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

const validDrawing = {
  version: 1,
  scene: { type: "excalidraw", version: 2, elements: [{ id: "a" }] },
  bindings: { a: { slideIds: ["s1"] } },
};
const validSvg = '<svg xmlns="http://www.w3.org/2000/svg"><g data-element-id="a"></g></svg>';

describe("resolveDeckDrawingWrite", () => {
  it("rejects a traversal id", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "../evil", validDrawing, validSvg);
    expect(result).toEqual({ error: { status: 400, reason: "invalid deck id" } });
  });

  it("rejects an invalid drawing with the validator's reason", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", { version: 9 }, validSvg);
    expect(result).toEqual({ error: { status: 400, reason: "unsupported version" } });
  });

  it("rejects a non-svg payload", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, "<html>");
    expect(result).toEqual({ error: { status: 400, reason: "svg must be <svg> markup" } });
  });

  it("answers 404 for an unknown deck", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "ghost", validDrawing, validSvg);
    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("resolves both sidecar writes with pretty JSON + trailing newlines", () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, validSvg);

    if ("error" in result) throw new Error("unreachable");
    expect(result.writes).toHaveLength(2);
    const [json, svg] = result.writes;
    expect(json.file.endsWith(`demo${path.sep}deck.drawing.json`)).toBe(true);
    expect(json.contents).toBe(`${JSON.stringify(validDrawing, null, 2)}\n`);
    expect(svg.file.endsWith(`demo${path.sep}deck.drawing.svg`)).toBe(true);
    expect(svg.contents).toBe(`${validSvg}\n`);
  });

  it("reads back an existing drawing sidecar", async () => {
    const result = resolveDeckDrawingWrite(decksRoot, "demo", validDrawing, validSvg);
    if ("error" in result) throw new Error("unreachable");
    for (const write of result.writes) writeFileSync(write.file, write.contents, "utf8");

    expect(JSON.parse(readFileSync(result.writes[0].file, "utf8"))).toEqual(validDrawing);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/build/deckDrawingDevPlugin.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the plugin**

```ts
// src/build/deckDrawingDevPlugin.ts
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { validateDeckDrawing } from "../drawing/drawingSidecar";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

export const DECK_DRAWING_ENDPOINT = "/__shuttle/deck-drawing";

const DECK_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

type ResolvedWrite =
  | { writes: { file: string; contents: string }[] }
  | { error: { status: number; reason: string } };

/**
 * Validate a drawing write against the decks root. Same posture as
 * resolveDeckLayoutWrite: never scaffolds deck folders, never writes
 * outside decks/<id>/.
 */
export function resolveDeckDrawingWrite(
  decksRoot: string,
  deckId: unknown,
  drawing: unknown,
  svg: unknown,
): ResolvedWrite {
  if (typeof deckId !== "string" || !DECK_ID_PATTERN.test(deckId)) {
    return { error: { status: 400, reason: "invalid deck id" } };
  }

  const drawingReason = validateDeckDrawing(drawing);
  if (drawingReason) {
    return { error: { status: 400, reason: drawingReason } };
  }

  if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) {
    return { error: { status: 400, reason: "svg must be <svg> markup" } };
  }

  const deckDir = path.join(decksRoot, deckId);
  if (!existsSync(path.join(deckDir, "deck.meta.json"))) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  return {
    writes: [
      {
        file: path.join(deckDir, "deck.drawing.json"),
        contents: `${JSON.stringify(drawing, null, 2)}\n`,
      },
      {
        file: path.join(deckDir, "deck.drawing.svg"),
        contents: svg.endsWith("\n") ? svg : `${svg}\n`,
      },
    ],
  };
}

/** Dev-only read/write endpoint for decks/<id>/deck.drawing.* sidecars. */
export function deckDrawingDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-drawing-write-back",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "decks");

      server.middlewares.use(DECK_DRAWING_ENDPOINT, (req, res) => {
        if (req.method === "GET") {
          // GET ?deck=<id> → current committed drawing (or null) so the
          // authoring surface always edits the file on disk, not a stale copy.
          const url = new URL(req.url ?? "", "http://localhost");
          const deckId = url.searchParams.get("deck") ?? "";
          res.setHeader("content-type", "application/json");

          if (!DECK_ID_PATTERN.test(deckId)) {
            res.end(JSON.stringify({ enabled: true, drawing: null }));
            return;
          }

          const file = path.join(decksRoot, deckId, "deck.drawing.json");
          const drawing = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
          res.end(JSON.stringify({ enabled: true, drawing }));
          return;
        }

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }

        if (!req.headers["content-type"]?.includes("application/json")) {
          // Same CORS-preflight guard as the layout endpoint: requiring JSON
          // keeps drive-by "simple" POSTs behind a preflight the browser
          // will refuse cross-origin.
          res.statusCode = 415;
          res.end("expected application/json");
          return;
        }

        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          void (async () => {
            let request: { deckId?: unknown; drawing?: unknown; svg?: unknown };
            try {
              request = JSON.parse(body);
            } catch {
              res.statusCode = 400;
              res.end("malformed JSON body");
              return;
            }

            const resolved = resolveDeckDrawingWrite(
              decksRoot,
              request.deckId,
              request.drawing,
              request.svg,
            );

            if ("error" in resolved) {
              res.statusCode = resolved.error.status;
              res.end(resolved.error.reason);
              return;
            }

            try {
              for (const write of resolved.writes) {
                await writeFile(write.file, write.contents, "utf8");
              }
            } catch (error) {
              res.statusCode = 500;
              res.end(String(error));
              return;
            }

            refreshSidecarModules(server);
            res.statusCode = 204;
            res.end();
          })();
        });
      });
    },
  };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/build/deckDrawingDevPlugin.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Wire into `vite.config.ts`**

Add the import and plugin, and extend the watch-ignore list (the app's own sidecar writes must not reload a live session):

```ts
import { deckDrawingDevPlugin } from "./src/build/deckDrawingDevPlugin";
// in plugins:, after deckLayoutDevPlugin():
    deckDrawingDevPlugin(),
// in server.watch:
    watch: {
      ignored: [
        "**/deck.layout.json",
        "**/deck.export.json",
        "**/deck.drawing.json",
        "**/deck.drawing.svg",
      ],
    },
```

- [ ] **Step 6: Full check + commit**

Run: `npm run gate`
Expected: PASS (typecheck + full suite).

```bash
git add src/build/deckDrawingDevPlugin.ts src/build/deckDrawingDevPlugin.test.ts vite.config.ts
git commit -m "feat(drawing): dev-only deck-drawing write-back endpoint + vite wiring"
```

---

### Task 4: `fitWorld`, `DiagramSlide`, `DrilldownModal`

**Files:**
- Create: `src/slides/fitWorld.ts`, `src/slides/fitWorld.test.ts`
- Create: `src/slides/DrilldownModal.tsx`
- Create: `src/slides/DiagramSlide.tsx`, `src/slides/DiagramSlide.css`
- Create: `src/slides/DiagramSlide.test.tsx`

- [ ] **Step 1: Failing tests for fit math + SVG size parsing**

```ts
// src/slides/fitWorld.test.ts
import { describe, expect, it } from "vitest";
import { fitWorld, parseSvgSize } from "./fitWorld";

describe("fitWorld", () => {
  it("letterboxes a wide world into a tall container", () => {
    const fit = fitWorld({ width: 200, height: 100 }, 100, 100);
    expect(fit.scale).toBe(0.5);
    expect(fit.left).toBe(0);
    expect(fit.top).toBe(25);
  });

  it("centers a small world in a large container", () => {
    const fit = fitWorld({ width: 100, height: 100 }, 300, 200);
    expect(fit.scale).toBe(2);
    expect(fit.left).toBe(50);
    expect(fit.top).toBe(0);
  });
});

describe("parseSvgSize", () => {
  it("reads width/height from the viewBox", () => {
    expect(parseSvgSize('<svg viewBox="0 0 640 480"></svg>')).toEqual({ width: 640, height: 480 });
  });

  it("falls back to 1600x900 when no viewBox parses", () => {
    expect(parseSvgSize("<svg></svg>")).toEqual({ width: 1600, height: 900 });
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/slides/fitWorld.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `fitWorld.ts`**

```ts
// src/slides/fitWorld.ts
export type WorldFit = { scale: number; left: number; top: number; width: number; height: number };

/** Contain-fit a fixed world into a measured container, centered. */
export function fitWorld(
  world: { width: number; height: number },
  width: number,
  height: number,
): WorldFit {
  const scale = Math.min(width / world.width, height / world.height);
  return {
    scale,
    left: (width - world.width * scale) / 2,
    top: (height - world.height * scale) / 2,
    width,
    height,
  };
}

/** World size straight from the exported SVG's viewBox. */
export function parseSvgSize(svgMarkup: string): { width: number; height: number } {
  const match = svgMarkup.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  if (!match) return { width: 1600, height: 900 };
  return { width: Number(match[1]), height: Number(match[2]) };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/slides/fitWorld.test.ts`
Expected: PASS.

- [ ] **Step 5: Failing component tests for DiagramSlide + modal**

```tsx
// src/slides/DiagramSlide.test.tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiagramSlide } from "./DiagramSlide";
import type { SlideDefinition } from "./types";

const svgMarkup =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">' +
  '<g data-element-id="a" data-bound-slides="s1 s2"><rect x="10" y="10" width="100" height="50"></rect></g>' +
  '<g data-element-id="b"><rect x="200" y="10" width="100" height="50"></rect></g>' +
  "</svg>";

const detailSlides: SlideDefinition[] = [
  { id: "s1", x: 0, y: 0, width: 400, height: 300, content: <p>Detail one</p> },
  { id: "s2", x: 0, y: 0, width: 400, height: 300, content: <p>Detail two</p> },
];

function renderSlide() {
  return render(
    <DiagramSlide
      svgMarkup={svgMarkup}
      bindings={{ a: { slideIds: ["s1", "s2"] } }}
      slides={detailSlides}
      title="Demo diagram"
    />,
  );
}

describe("DiagramSlide", () => {
  it("renders the SVG inline with its bound groups", () => {
    const { container } = renderSlide();
    expect(container.querySelector('[data-bound-slides="s1 s2"]')).not.toBeNull();
  });

  it("opens the drill-down modal on a bound group click, at the first bound slide", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Detail one")).toBeInTheDocument();
  });

  it("ignores clicks on unbound groups", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="b"]')!);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("pages with arrow keys and wraps", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Detail two")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Detail one")).toBeInTheDocument();
  });

  it("closes on Escape", () => {
    const { container } = renderSlide();
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);
    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("drops bound slide ids that don't resolve to a slide", () => {
    const { container } = render(
      <DiagramSlide
        svgMarkup={svgMarkup}
        bindings={{ a: { slideIds: ["ghost", "s1"] } }}
        slides={detailSlides}
      />,
    );
    fireEvent.click(container.querySelector('[data-element-id="a"]')!);

    expect(screen.getByText("Detail one")).toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Run to verify failure**

Run: `npx vitest run src/slides/DiagramSlide.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 7: Implement `DrilldownModal.tsx`**

```tsx
// src/slides/DrilldownModal.tsx
import { useEffect, useRef, useState } from "react";
import type { SlideDefinition } from "./types";

type DrilldownModalProps = {
  slides: SlideDefinition[];
  label: string;
  onClose: () => void;
};

/**
 * Full-page (in-slide) carousel over a bound run of real deck slides.
 * In the presentation scene and exported artifacts the slide fills the
 * page, so an absolutely-positioned overlay is the "full page modal".
 */
export function DrilldownModal({ slides, label, onClose }: DrilldownModalProps) {
  const [index, setIndex] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);
  const slide = slides[index];

  const move = (delta: number) =>
    setIndex((current) => (current + delta + slides.length) % slides.length);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length, onClose]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !slide) return;
    const updateScale = () =>
      setStageScale(
        Math.min(stage.clientWidth / slide.width, stage.clientHeight / slide.height),
      );
    updateScale();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateScale);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [slide]);

  if (!slide) return null;

  return (
    <div
      className="drilldown-modal"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="drilldown-modal-bar">
        <span>{label}</span>
        <span className="drilldown-exit-hint">Esc</span>
        <button className="drilldown-close" onClick={onClose} aria-label="Close drill-down">
          ×
        </button>
      </div>
      <div className="drilldown-stage" ref={stageRef}>
        <div
          className="drilldown-stage-inner"
          style={{
            width: slide.width,
            height: slide.height,
            transform: `scale(${stageScale})`,
          }}
        >
          {slide.content}
        </div>
        {slides.length > 1 && (
          <>
            <button className="drilldown-prev" onClick={() => move(-1)} aria-label="Previous slide">
              ←
            </button>
            <button className="drilldown-next" onClick={() => move(1)} aria-label="Next slide">
              →
            </button>
          </>
        )}
      </div>
      <div className="drilldown-counter">
        {index + 1} / {slides.length}
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Implement `DiagramSlide.tsx`**

Pan/zoom is the proven wheel/pointer implementation from `ArchitectureSlide` (`decks/service-overview/slides/ArchitectureSlide.tsx`), generalized over `fitWorld`.

```tsx
// src/slides/DiagramSlide.tsx
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import type { DrawingBindings } from "../drawing/drawingSidecar";
import { fitWorld, parseSvgSize, type WorldFit } from "./fitWorld";
import { DrilldownModal } from "./DrilldownModal";
import type { SlideDefinition } from "./types";
import "./DiagramSlide.css";

type DiagramSlideProps = {
  /** Committed, stamped deck.drawing.svg markup. */
  svgMarkup: string;
  bindings: DrawingBindings;
  /** The deck's slides; bound slide ids resolve against these. */
  slides: SlideDefinition[];
  title?: string;
};

const keepLocal = (event: { stopPropagation(): void }) => event.stopPropagation();

/**
 * The shipped face of a deck drawing: inline stamped SVG, pan/zoom, and
 * delegated drill-down clicks on [data-bound-slides] groups. The hotspots
 * ARE the drawn shapes — no overlay to drift.
 */
export function DiagramSlide({ svgMarkup, bindings, slides, title }: DiagramSlideProps) {
  const world = useMemo(() => parseSvgSize(svgMarkup), [svgMarkup]);
  const [open, setOpen] = useState<{ label: string; slides: SlideDefinition[] } | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [fit, setFit] = useState<WorldFit>({ scale: 1, left: 0, top: 0, ...world });
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; viewX: number; viewY: number } | null>(null);

  const slidesById = useMemo(
    () => new Map(slides.map((slide) => [slide.id, slide])),
    [slides],
  );

  const clampScale = (scale: number) => Math.min(2.5, Math.max(0.55, scale));

  const openDrilldown = (group: Element) => {
    const boundIds = (group.getAttribute("data-bound-slides") ?? "").split(" ").filter(Boolean);
    const boundSlides = boundIds
      .map((id) => slidesById.get(id))
      .filter((slide): slide is SlideDefinition => slide !== undefined);
    if (boundSlides.length === 0) return;
    setOpen({ label: title ?? "Detail", slides: boundSlides });
  };

  const onCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    keepLocal(event);
    const group = (event.target as Element).closest("[data-bound-slides]");
    if (group) openDrilldown(group);
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.getBoundingClientRect();
    const cursorX = event.clientX - bounds.left;
    const cursorY = event.clientY - bounds.top;
    setView((current) => {
      const nextScale = clampScale(current.scale * Math.exp(-event.deltaY * 0.0015));
      const ratio = nextScale / current.scale;
      return {
        scale: nextScale,
        x: cursorX - fit.left - (cursorX - fit.left - current.x) * ratio,
        y: cursorY - fit.top - (cursorY - fit.top - current.y) * ratio,
      };
    });
  };

  const onPanStart = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
    event.currentTarget.classList.add("is-panning");
  };

  const onPanMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const origin = drag.current;
    setView((current) => ({
      ...current,
      x: origin.viewX + event.clientX - origin.x,
      y: origin.viewY + event.clientY - origin.y,
    }));
  };

  const onPanEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.classList.remove("is-panning");
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateFit = () => setFit(fitWorld(world, canvas.clientWidth, canvas.clientHeight));
    updateFit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateFit);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [world]);

  return (
    <div className="diagram-slide">
      <div
        ref={canvasRef}
        className="diagram-slide-canvas"
        aria-label={title ?? "Interactive diagram"}
        onClick={onCanvasClick}
        onWheel={onWheel}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
      >
        <div
          className="diagram-slide-world"
          style={{
            width: world.width,
            height: world.height,
            transform: `translate(${fit.left + view.x}px, ${fit.top + view.y}px) scale(${fit.scale * view.scale})`,
          }}
          // Committed sidecar authored through our own dev surface — trusted content.
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      </div>
      <div className="diagram-slide-hints" aria-hidden="true">
        <span>Drag to move · scroll to zoom</span>
        <span>Click a drawn box to go deeper</span>
      </div>
      {open && (
        <DrilldownModal slides={open.slides} label={open.label} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
```

- [ ] **Step 9: Write `DiagramSlide.css`**

Standing + hover affordances live here; the exact styling is operator-eyes territory later, but the mechanism (CSS on the stamped groups) lands now.

```css
/* src/slides/DiagramSlide.css */
.diagram-slide {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--surface, #16161d);
  color: var(--text, #e8e8ee);
}

.diagram-slide-canvas {
  position: absolute;
  inset: 0;
  cursor: grab;
  touch-action: none;
}

.diagram-slide-canvas.is-panning {
  cursor: grabbing;
}

.diagram-slide-world {
  position: absolute;
  transform-origin: 0 0;
}

.diagram-slide-world svg {
  display: block;
  width: 100%;
  height: 100%;
}

/* The drawn shapes ARE the hotspots: standing cue + hover glow. */
.diagram-slide-world [data-bound-slides] {
  cursor: pointer;
}

.diagram-slide-world [data-bound-slides]:hover {
  filter: brightness(1.3) drop-shadow(0 0 6px rgba(120, 170, 255, 0.55));
}

.diagram-slide-hints {
  position: absolute;
  left: 16px;
  bottom: 12px;
  display: flex;
  gap: 16px;
  font-size: 12px;
  opacity: 0.55;
  pointer-events: none;
}

.drilldown-modal {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--surface, #16161d) 92%, black);
}

.drilldown-modal-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  font-size: 14px;
}

.drilldown-modal-bar > span:first-child {
  font-weight: 600;
  margin-right: auto;
}

.drilldown-exit-hint {
  font-size: 11px;
  opacity: 0.5;
  border: 1px solid currentColor;
  border-radius: 4px;
  padding: 1px 6px;
}

.drilldown-close {
  background: none;
  border: none;
  color: inherit;
  font-size: 20px;
  cursor: pointer;
}

.drilldown-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
}

.drilldown-stage-inner {
  position: relative;
  transform-origin: center;
  flex: none;
}

.drilldown-prev,
.drilldown-next {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(0, 0, 0, 0.35);
  border: none;
  color: inherit;
  font-size: 22px;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
}

.drilldown-prev { left: 12px; }
.drilldown-next { right: 12px; }

.drilldown-counter {
  padding: 8px 16px;
  text-align: center;
  font-size: 12px;
  opacity: 0.6;
}
```

- [ ] **Step 10: Run to verify pass**

Run: `npx vitest run src/slides/DiagramSlide.test.tsx src/slides/fitWorld.test.ts`
Expected: PASS. (jsdom gives elements zero size, so `stageScale` computes degenerate — the tests assert content presence, not geometry; geometry is browser-evidence in Task 7.)

- [ ] **Step 11: Commit**

```bash
git add src/slides/fitWorld.ts src/slides/fitWorld.test.ts src/slides/DrilldownModal.tsx src/slides/DiagramSlide.tsx src/slides/DiagramSlide.css src/slides/DiagramSlide.test.tsx
git commit -m "feat(slides): DiagramSlide + DrilldownModal — stamped-SVG hotspots, pan/zoom, bound-slide carousel"
```

---

### Task 5: `DrawingSurface` + App wiring

**Files:**
- Create: `src/drawing/DrawingSurface.tsx`
- Create: `src/drawing/DrawingSurface.css`
- Modify: `src/App.tsx`

No unit tests here: the surface is a dev-only shell around a third-party component, exercised end-to-end in Tasks 6–7. The pure pieces it calls (validation, stamping) are already covered.

- [ ] **Step 1: Implement `DrawingSurface.tsx`**

```tsx
// src/drawing/DrawingSurface.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Excalidraw,
  convertToExcalidrawElements,
  exportToSvg,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { getDeck } from "../decks/registry";
import { DECK_DRAWING_ENDPOINT } from "../build/deckDrawingDevPlugin";
import { parseDeckDrawing, type DrawingBindings } from "./drawingSidecar";
import { stampDrawingSvg } from "./stampDrawingSvg";
import "./DrawingSurface.css";

// Version-proof: derive the imperative API type from the component's props.
type ExcalidrawAPI = Parameters<
  NonNullable<React.ComponentProps<typeof Excalidraw>["excalidrawAPI"]>
>[0];

type SaveState = "idle" | "saving" | "saved" | "error";

/** Dev-only Excalidraw authoring surface for one deck's drawing sidecars. */
export function DrawingSurface({ deckId }: { deckId: string }) {
  const deck = getDeck(deckId);
  const apiRef = useRef<ExcalidrawAPI | null>(null);
  const [initialData, setInitialData] = useState<{ elements: unknown[] } | null | "loading">(
    "loading",
  );
  const [bindings, setBindings] = useState<DrawingBindings>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  // Always edit the committed file, never a stale in-memory copy.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`${DECK_DRAWING_ENDPOINT}?deck=${deckId}`);
        const payload = (await response.json()) as { drawing: unknown | null };
        if (cancelled) return;
        if (payload.drawing) {
          const drawing = parseDeckDrawing(payload.drawing);
          setBindings(drawing.bindings);
          setInitialData({ elements: drawing.scene.elements });
        } else {
          setInitialData(null);
        }
      } catch {
        if (!cancelled) setInitialData(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deckId]);

  const save = useCallback(async () => {
    const api = apiRef.current;
    if (!api) return;
    setSaveState("saving");
    try {
      const elements = api.getSceneElements(); // non-deleted, scene order
      const appState = api.getAppState();
      const files = api.getFiles();

      // Prune bindings for elements that no longer exist.
      const liveIds = new Set(elements.map((element) => element.id));
      const liveBindings = Object.fromEntries(
        Object.entries(bindings).filter(([elementId]) => liveIds.has(elementId)),
      );

      const svgNode = await exportToSvg({
        elements,
        appState: { ...appState, exportBackground: false },
        files,
      });
      const svg = stampDrawingSvg(
        svgNode.outerHTML,
        elements.map((element) => element.id),
        liveBindings,
      );
      const scene = JSON.parse(serializeAsJSON(elements, appState, files, "local"));

      const response = await fetch(DECK_DRAWING_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deckId,
          drawing: { version: 1, scene, bindings: liveBindings },
          svg,
        }),
      });
      setBindings(liveBindings);
      setSaveState(response.ok ? "saved" : "error");
    } catch {
      setSaveState("error");
    }
  }, [bindings, deckId]);

  const toggleBinding = (slideId: string) => {
    setSaveState("idle");
    setBindings((current) => {
      const next = { ...current };
      for (const elementId of selectedIds) {
        const slideIds = next[elementId]?.slideIds ?? [];
        const updated = slideIds.includes(slideId)
          ? slideIds.filter((id) => id !== slideId)
          : [...slideIds, slideId];
        if (updated.length === 0) {
          delete next[elementId];
        } else {
          next[elementId] = { slideIds: updated };
        }
      }
      return next;
    });
  };

  // Standing verification probe, __shuttle style: seed scenes and save
  // programmatically so agents can author deterministically.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__shuttleDrawing = {
      getApi: () => apiRef.current,
      seed: (skeleton: Parameters<typeof convertToExcalidrawElements>[0]) => {
        apiRef.current?.updateScene({ elements: convertToExcalidrawElements(skeleton) });
      },
      setBindings,
      save,
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__shuttleDrawing;
    };
  }, [save]);

  if (!deck) {
    return <div className="drawing-surface-missing">Unknown deck “{deckId}”.</div>;
  }
  if (initialData === "loading") {
    return null;
  }

  const selectionBindings =
    selectedIds.length === 1 ? (bindings[selectedIds[0]]?.slideIds ?? []) : [];

  return (
    <div className="drawing-surface">
      <div className="drawing-surface-editor">
        <Excalidraw
          excalidrawAPI={(api) => {
            apiRef.current = api;
          }}
          initialData={initialData ?? undefined}
          onChange={(_elements, appState) => {
            setSelectedIds(Object.keys(appState.selectedElementIds ?? {}));
          }}
        />
      </div>
      <aside className="drawing-surface-panel">
        <header>
          <strong>{deck.title}</strong>
          <span className="drawing-surface-deck-id">?draw={deckId}</span>
        </header>
        {selectedIds.length === 0 ? (
          <p className="drawing-surface-hint">Select a drawn element to bind it to slides.</p>
        ) : (
          <>
            <p className="drawing-surface-hint">
              Binding {selectedIds.length === 1 ? "1 element" : `${selectedIds.length} elements`}
            </p>
            <ul className="drawing-surface-slides">
              {deck.slideRoute.map((slideId) => (
                <li key={slideId}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectionBindings.includes(slideId)}
                      onChange={() => toggleBinding(slideId)}
                    />
                    {slideId}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <footer>
          <button className="drawing-surface-save" onClick={() => void save()}>
            {saveState === "saving" ? "Saving…" : "Save drawing"}
          </button>
          {saveState === "saved" && <span className="drawing-surface-ok">Committed ✓</span>}
          {saveState === "error" && <span className="drawing-surface-err">Save failed</span>}
        </footer>
      </aside>
    </div>
  );
}
```

- [ ] **Step 2: Write `DrawingSurface.css`**

```css
/* src/drawing/DrawingSurface.css */
.drawing-surface {
  position: fixed;
  inset: 0;
  display: flex;
}

.drawing-surface-editor {
  flex: 1;
  min-width: 0;
}

.drawing-surface-panel {
  width: 260px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-left: 1px solid rgba(128, 128, 128, 0.3);
  font-size: 13px;
  overflow-y: auto;
}

.drawing-surface-panel header {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.drawing-surface-deck-id {
  opacity: 0.5;
  font-size: 11px;
}

.drawing-surface-hint {
  opacity: 0.7;
}

.drawing-surface-slides {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.drawing-surface-panel footer {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.drawing-surface-save {
  padding: 6px 12px;
  cursor: pointer;
}

.drawing-surface-ok { color: #4caf78; }
.drawing-surface-err { color: #e05555; }

.drawing-surface-missing {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
}
```

- [ ] **Step 3: Wire `?draw=` into `src/App.tsx`**

Add imports at the top:

```tsx
import { lazy, Suspense } from "react";
```

Below the existing imports, the dev-only lazy component. `import.meta.env.DEV` is statically false in production builds, so the ternary folds to `null` and the dynamic import — and all of Excalidraw — is eliminated; nothing can reach an artifact (`vite-plugin-singlefile` inlines dynamic chunks, so the guard must sit outside the `import()`):

```tsx
// Dev-only Excalidraw authoring surface. The DEV ternary folds to null in
// production builds, dropping the dynamic import (and Excalidraw) entirely —
// singlefile artifacts would otherwise inline the lazy chunk.
const DrawingSurface = import.meta.env.DEV
  ? lazy(() =>
      import("./drawing/DrawingSurface").then((module) => ({
        default: module.DrawingSurface,
      })),
    )
  : null;
```

Inside `App`, after the existing hooks and before the `return`:

```tsx
  // ?draw=<deckId> boots the authoring surface instead of the canvas (dev only).
  const drawDeckId =
    DrawingSurface !== null
      ? new URLSearchParams(window.location.search).get("draw")
      : null;

  if (drawDeckId && DrawingSurface) {
    return (
      <Suspense fallback={null}>
        <DrawingSurface deckId={drawDeckId} />
      </Suspense>
    );
  }
```

(All hooks run before this early return, so hook order is stable across renders.)

- [ ] **Step 4: Typecheck + full suite**

Run: `npm run gate`
Expected: PASS. `App.test.tsx` runs under Vitest with `DEV` true but never sets `?draw=`, so the canvas path is unchanged.

- [ ] **Step 5: Manual smoke via the Browser pane**

Add the two worktree dev-server entries to `.claude/launch.json` per `.loom/warp.md` (agent + operator ports), start the agent server, then navigate the agent tab to `/?draw=service-overview`. Verify via `read_page`: the Excalidraw editor and the binding panel render, and the panel lists `service-overview-architecture`. (This proves loading against a deck with no drawing sidecar yet.) Take no further action — authoring happens in Task 6 against the demo deck.

- [ ] **Step 6: Commit**

```bash
git add src/drawing/DrawingSurface.tsx src/drawing/DrawingSurface.css src/App.tsx
git commit -m "feat(drawing): dev-only Excalidraw authoring surface behind ?draw=<deckId>"
```

---

### Task 6: Demo deck `drawn-overview`

**Files:**
- Create: `decks/drawn-overview/deck.meta.json`
- Create: `decks/drawn-overview/slides/DetailSlides.tsx`, `decks/drawn-overview/slides/drawnOverview.css`
- Create: `decks/drawn-overview/index.ts`
- Create (via the authoring surface): `decks/drawn-overview/deck.drawing.json`, `decks/drawn-overview/deck.drawing.svg`
- Modify: `src/decks/registry.ts` (canvas order)

- [ ] **Step 1: Deck meta**

```json
{
  "id": "drawn-overview",
  "title": "Drawn Overview",
  "description": "Excalidraw-drawn 20k diagram with drill-down slide bindings — the drawing-as-presentation template.",
  "tags": ["template", "excalidraw", "architecture", "interactive"]
}
```

- [ ] **Step 2: Detail slides**

```tsx
// decks/drawn-overview/slides/DetailSlides.tsx
import "./drawnOverview.css";

export function ClassesSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">01 · Define</p>
      <h2>Document classes</h2>
      <p>
        One contract per document family: fields, validation, and the extraction
        strategy live together, so every downstream consumer reads the same shape.
      </p>
    </div>
  );
}

export function RoutingSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">02 · Route</p>
      <h2>Classification routes compute</h2>
      <p>
        Classification filters noise first, then routes each useful document to
        the extractor that earns its cost.
      </p>
    </div>
  );
}

export function ExtractionSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">03 · Compose</p>
      <h2>Extraction models compose</h2>
      <p>
        Deterministic extraction, generative reasoning, and custom research paths
        sit behind one stable document contract.
      </p>
    </div>
  );
}
```

```css
/* decks/drawn-overview/slides/drawnOverview.css */
.drawn-overview-detail {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding: 8%;
  background: var(--surface, #16161d);
  color: var(--text, #e8e8ee);
}

.drawn-overview-eyebrow {
  font-size: 13px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.6;
  margin: 0;
}

.drawn-overview-detail h2 {
  margin: 0;
  font-size: 42px;
}

.drawn-overview-detail p {
  max-width: 46ch;
  font-size: 19px;
  line-height: 1.5;
}
```

- [ ] **Step 3: Interim `index.ts` (no sidecar imports yet — they don't exist until Step 6)**

```ts
// decks/drawn-overview/index.ts
import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SlideDefinition } from "../../src/slides/types";
import { CANVAS_SLIDE_SIZE } from "../../src/canvas/deckLayout";
import { ClassesSlide, ExtractionSlide, RoutingSlide } from "./slides/DetailSlides";

const GAP = 160;
const { width, height } = CANVAS_SLIDE_SIZE;

const detailSlides: SlideDefinition[] = [
  {
    id: "drawn-overview-classes",
    searchText: "drawn overview document classes contract fields validation",
    x: width + GAP,
    y: 0,
    width,
    height,
    content: createElement(ClassesSlide),
  },
  {
    id: "drawn-overview-routing",
    searchText: "drawn overview classification routing compute filter",
    x: (width + GAP) * 2,
    y: 0,
    width,
    height,
    content: createElement(RoutingSlide),
  },
  {
    id: "drawn-overview-extraction",
    searchText: "drawn overview extraction models composed contract",
    x: (width + GAP) * 3,
    y: 0,
    width,
    height,
    content: createElement(ExtractionSlide),
  },
];

// Interim diagram slide: replaced by the DiagramSlide wiring once the
// drawing sidecars are authored (same task, later step).
const diagramSlide: SlideDefinition = {
  id: "drawn-overview-diagram",
  searchText: "drawn overview excalidraw diagram architecture drill down template",
  x: 0,
  y: 0,
  width,
  height,
  content: createElement("div", null, "Drawing pending — author via ?draw=drawn-overview"),
};

const slides = [diagramSlide, ...detailSlides];

const content: DeckContent = {
  slides,
  viewportTargets: [
    { id: diagramSlide.id, x: width / 2, y: height / 2, scale: 1 },
  ],
  slideRoute: slides.map((slide) => slide.id),
};

export default content;
```

- [ ] **Step 4: Register in canvas order** — in `src/decks/registry.ts`, add to `CANVAS_DECK_ORDER` after `"service-overview"`:

```ts
const CANVAS_DECK_ORDER = [
  "clockwork",
  "service-overview",
  "drawn-overview",
  "spectra",
  "the-lab",
  "freight",
];
```

- [ ] **Step 5: Deck-set resilience check**

Run: `npm run gate`

A new deck changes the composed canvas scene, which has historically forced `App.test.tsx` surgery (standing experiment in `.loom/warp.md`). If `App.test.tsx` or `registry.test.ts` fail on deck counts/positions: per the experiment, prefer decoupling the failing assertions from the live deck set (inject fixture decks through `buildDecks(...)`, which is already exported for exactly this) over hand-patching expected values. Scope it to the assertions that broke; report what was done at weave.

Commit the deck skeleton:

```bash
git add decks/drawn-overview src/decks/registry.ts
git commit -m "feat(decks): drawn-overview template deck skeleton (interim diagram slide)"
```

- [ ] **Step 6: Author the starter drawing through the surface**

Dev server running (Task 5 Step 5), navigate the agent tab to `/?draw=drawn-overview`, screenshot to force pane sizing, then drive the `__shuttleDrawing` probe (async IIFE; awaited gaps between steps):

```js
(async () => {
  const probe = window.__shuttleDrawing;
  probe.seed([
    { type: "rectangle", x: 80, y: 140, width: 340, height: 150, label: { text: "Document Class" } },
    { type: "rectangle", x: 80, y: 420, width: 340, height: 150, label: { text: "Classification Model" } },
    { type: "rectangle", x: 620, y: 280, width: 360, height: 160, label: { text: "Extraction Models" } },
    { type: "arrow", x: 430, y: 355, width: 180, height: 0 },
  ]);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const rects = probe.getApi().getSceneElements().filter((el) => el.type === "rectangle");
  probe.setBindings({
    [rects[0].id]: { slideIds: ["drawn-overview-classes"] },
    [rects[1].id]: { slideIds: ["drawn-overview-routing"] },
    [rects[2].id]: { slideIds: ["drawn-overview-extraction", "drawn-overview-classes"] },
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  await probe.save();
  return "saved";
})();
```

Verify on disk: `ls decks/drawn-overview/` shows `deck.drawing.json` and `deck.drawing.svg`; `grep -c data-bound-slides decks/drawn-overview/deck.drawing.svg` returns ≥ 1.

- [ ] **Step 7: Wire the real diagram slide**

Replace the interim `diagramSlide` block in `decks/drawn-overview/index.ts`; add these imports at the top (`?raw` avoids needing `resolveJsonModule`, and the `vite/client` types already declare `*?raw`):

```ts
import { DiagramSlide } from "../../src/slides/DiagramSlide";
import { parseDeckDrawing } from "../../src/drawing/drawingSidecar";
import drawingRaw from "./deck.drawing.json?raw";
import svgMarkup from "./deck.drawing.svg?raw";
```

```ts
const drawing = parseDeckDrawing(JSON.parse(drawingRaw));

const diagramSlide: SlideDefinition = {
  id: "drawn-overview-diagram",
  searchText: "drawn overview excalidraw diagram architecture drill down template",
  x: 0,
  y: 0,
  width,
  height,
  content: createElement(DiagramSlide, {
    svgMarkup,
    bindings: drawing.bindings,
    slides: detailSlides,
    title: "Drawn Overview",
  }),
};
```

- [ ] **Step 8: Gate + commit**

Run: `npm run gate`
Expected: PASS.

```bash
git add decks/drawn-overview
git commit -m "feat(decks): drawn-overview diagram slide wired to committed drawing sidecars"
```

---

### Task 7: End-to-end evidence + artifact purity

**Files:** none created (verification task; possible small fixes).

- [ ] **Step 1: Browser evidence — the drill-down loop**

Fresh addressed navigation to `/?view=presentation&slide=drawn-overview-diagram` (the surface the artifact is viewed through), screenshot to force sizing, then a self-contained probe (element-dispatched events per AGENTS.md; async IIFE):

```js
(async () => {
  const out = {};
  const bound = document.querySelector('.diagram-slide-world [data-bound-slides]');
  out.boundGroups = document.querySelectorAll('.diagram-slide-world [data-bound-slides]').length;
  bound.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 300));
  out.modalOpen = !!document.querySelector('.drilldown-modal');
  out.firstSlideText = document.querySelector('.drilldown-stage')?.textContent?.slice(0, 60);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  await new Promise((resolve) => setTimeout(resolve, 300));
  out.pagedText = document.querySelector('.drilldown-stage')?.textContent?.slice(0, 60);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await new Promise((resolve) => setTimeout(resolve, 300));
  out.modalClosedAfterEscape = !document.querySelector('.drilldown-modal');
  return JSON.stringify(out);
})();
```

Expected: `boundGroups >= 3`, `modalOpen: true`, texts differ across the page, `modalClosedAfterEscape: true`. (For rects[2], paging should traverse two slides.) Note: the canvas scene stays mounted under presentation (O9a); `.diagram-slide-world` may match in both copies — scope queries under `[data-testid="presentation-scene"]` if counts double.

- [ ] **Step 2: Browser evidence — pan/zoom stays local**

On the same page:

```js
(async () => {
  const canvas = document.querySelector('[data-testid="presentation-scene"] .diagram-slide-canvas')
    ?? document.querySelector('.diagram-slide-canvas');
  const world = canvas.querySelector('.diagram-slide-world');
  const before = world.style.transform;
  const rect = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -240, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }));
  await new Promise((resolve) => setTimeout(resolve, 200));
  return JSON.stringify({ changed: world.style.transform !== before, before, after: world.style.transform });
})();
```

Expected: `changed: true` (scale factor grew) and the app's own viewport unaffected.

- [ ] **Step 3: Artifact purity — export and inspect**

```bash
npm run export drawn-overview
grep -ci excalidraw dist/decks/drawn-overview/index.html || echo "CLEAN"
ls -lh dist/decks/drawn-overview/index.html
```

Expected: `CLEAN` (zero case-insensitive matches — the DEV fold eliminated the editor) and a size in the same order as other deck artifacts. If `excalidraw` matches: the DEV guard leaked — verify the `DrawingSurface` ternary in `App.tsx` is the only import path (`grep -rn "drawing/DrawingSurface" src`) and that no static import of `@excalidraw/excalidraw` exists outside `src/drawing/`.

- [ ] **Step 4: Artifact behavior spot-check**

Open the exported artifact in the Browser pane (`preview_start` with a static file URL or `vite preview`), screenshot to force sizing, re-run the Step 1 probe. Expected: same results — the drill-down loop works in the shipped artifact.

- [ ] **Step 5: Final gate + commit any fixes**

Run: `npm run gate`
Expected: PASS (full suite).

```bash
git add -A
git commit -m "test(drawing): end-to-end drill-down evidence + artifact purity verified"
```

(Skip the commit if Steps 1–4 produced no changes.)

---

## Out of scope (spec-deferred)

- Theme handling for the exported SVG (dark/light) — single default export for now.
- Affordance styling refinement — operator-eyes tail (O8-style).
- Binding UI polish (multi-select summaries, reordering slide runs).
- Replacing `service-overview` with the drawn version.
- Roadmap/taxonomy updates — weave's job.
