---
kind: plan
status: living
updated: 2026-07-21
---

# URL Address Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make canvas addresses a deterministic control substrate — semantic params (`slide`/`frame`) win over coordinates, addressed slides mount, `view=presentation` boots verified, and a dev-only `window.__shuttle` probe reports state — per the spec in `docs/specs/2026-07-21-url-address-contract-spec.md`.

**Architecture:** Extract the boot address-apply logic from `CanvasScene.tsx` into a pure `resolveAddressIntent` in `src/app/`, flip precedence so semantic targets beat `x`/`y`, centralize URL serialization in `canvasAddress.ts` (dropping the write-only `deck=` param), and install a dev-only probe from CanvasScene. Docs land in AGENTS.md + taxonomy.

**Tech Stack:** React 19, TypeScript, Vitest + Testing Library (jsdom). Gate: `npm run gate` (tsc + vitest, currently 422 passing).

**Repo conventions (read first):**
- The existing suite is the harness; add focused tests where the plan says, run scoped tests while working, and the full gate at the end of your task. Don't add ceremony beyond what's written.
- Comments state constraints only; match surrounding density.
- `CanvasScene.tsx` is ~1900 lines; edit only the ranges named in your task.
- If a step in this plan is unsatisfiable against the real code (signature mismatch, test mathematically can't pass), STOP and report BLOCKED with your diagnosis — do not force it.

---

### Task 1: Centralize address serialization; drop `deck=`

**Files:**
- Modify: `src/app/canvasAddress.ts`
- Modify: `src/app/canvasAddress.test.ts`
- Modify: `src/App.tsx` (lines 40–58, the `syncAddressToUrl` body)
- Modify: `src/scenes/CanvasScene.tsx` (only the `CanvasSceneAddress` type declaration site, ~line 131)
- Modify: `src/App.test.tsx` (line ~157, the `deck=spectra` assertion)

- [ ] **Step 1: Move the `CanvasSceneAddress` type and add `serializeCanvasAddress`**

In `src/app/canvasAddress.ts`, append (and import `DeckLayoutMode` is already imported at the top):

```ts
/**
 * The scene's outward address report. Serialization lives here so the URL
 * writer (App) and the dev probe emit the identical canonical form.
 */
export type CanvasSceneAddress = {
  presentationId: string;
  deckId: string;
  slideId: string;
  frameId?: string;
  viewMode?: CanvasViewMode;
  deckLayoutMode: DeckLayoutMode;
  x: number;
  y: number;
  scale: number;
};

// Semantic params lead, coordinates trail: stripping the tail of a copied
// URL leaves a valid semantic link. `deck` is derivable from `slide` and is
// deliberately not written.
export function serializeCanvasAddress(address: CanvasSceneAddress): string {
  const params = new URLSearchParams();
  params.set("presentation", address.presentationId);
  params.set("slide", address.slideId);

  if (address.frameId) {
    params.set("frame", address.frameId);
  }

  if (address.viewMode) {
    params.set("view", address.viewMode);
  }

  params.set("layout", address.deckLayoutMode);
  params.set("x", String(Math.round(address.x)));
  params.set("y", String(Math.round(address.y)));
  params.set("scale", String(Math.round(address.scale * 100) / 100));
  return params.toString();
}
```

In `src/scenes/CanvasScene.tsx`, delete the local `CanvasSceneAddress` type declaration (~line 131, the block ending `};` before `type CanvasSceneProps`) and replace with a re-export so existing importers keep working:

```ts
export type { CanvasSceneAddress } from "../app/canvasAddress";
```

Add `CanvasSceneAddress` to the existing `import { parseCanvasAddress, type CanvasAddress, type CanvasViewMode } from "../app/canvasAddress";` as a type import where the file uses it (`onAddressChange` prop type).

- [ ] **Step 2: Use it in App.tsx**

Replace the body of `syncAddressToUrl` (App.tsx lines 41–58) up to `const nextUrl`:

```ts
const nextUrl = `${window.location.pathname}?${serializeCanvasAddress(address)}`;
```

Import `serializeCanvasAddress` from `./app/canvasAddress`; the `CanvasSceneAddress` import may stay pointed at `./scenes/CanvasScene` (re-export) or move to `./app/canvasAddress` — prefer the latter. Delete the now-unused `URLSearchParams` construction. Keep the debounce logic untouched.

- [ ] **Step 3: Tests**

In `src/app/canvasAddress.test.ts` add:

```ts
import { parseCanvasAddress, serializeCanvasAddress } from "./canvasAddress";

it("serialize→parse round-trips semantic fields and never emits deck=", () => {
  const search = serializeCanvasAddress({
    presentationId: "canvas-scene",
    deckId: "spectra",
    slideId: "spectra-life",
    frameId: "spectra-life-frame-001",
    viewMode: "presentation",
    deckLayoutMode: "stack",
    x: -120.4,
    y: 84.6,
    scale: 0.854,
  });

  expect(search).not.toContain("deck=");
  expect(search.indexOf("slide=")).toBeLessThan(search.indexOf("x="));
  expect(parseCanvasAddress(search)).toMatchObject({
    presentationId: "canvas-scene",
    slideId: "spectra-life",
    frameId: "spectra-life-frame-001",
    viewMode: "presentation",
    deckLayoutMode: "stack",
    x: -120,
    y: 85,
    scale: 0.85,
  });
});
```

In `src/App.test.tsx` line ~157: replace `expect(window.location.search).toContain("deck=spectra");` with `expect(window.location.search).not.toContain("deck=");` (keep the `slide=` assertion on the next line).

- [ ] **Step 4: Run scoped tests, then commit**

Run: `npx vitest run src/app/canvasAddress.test.ts src/App.test.tsx` — expect all pass.

```bash
git add src/app/canvasAddress.ts src/app/canvasAddress.test.ts src/App.tsx src/App.test.tsx src/scenes/CanvasScene.tsx
git commit -m "feat(address): canonical serializer in canvasAddress; deck= param retired"
```

---

### Task 2: Pure `resolveAddressIntent` — semantic precedence

**Files:**
- Create: `src/app/addressIntent.ts`
- Create: `src/app/addressIntent.test.ts`

- [ ] **Step 1: Write the module**

```ts
import type { CanvasAddress } from "./canvasAddress";
import type { DeckLayoutMode } from "../canvas/deckLayout";

export type AddressIntentContext = {
  slides: ReadonlyArray<{ id: string; deckId?: string }>;
  framesById: ReadonlyMap<string, { id: string; slideId: string }>;
  routeFrameIds: readonly string[];
  /** Fallback for `view=presentation` with no resolvable slide. */
  activeSlideId: string;
};

export type AddressViewportAction =
  | { kind: "coordinates"; x?: number; y?: number; scale?: number }
  | { kind: "frame"; frameId: string; scale?: number }
  | { kind: "slide"; slideId: string; scale?: number }
  | { kind: "none" };

export type AddressIntent = {
  subjectPatch: {
    slideId?: string;
    sourceDeckId?: string;
    frameId?: string;
    routeIndex?: number;
  };
  presentedSlideId?: string;
  deckLayoutMode?: DeckLayoutMode;
  viewportAction: AddressViewportAction;
};

/**
 * Boot-address resolution. Semantic targets (frame, then slide) win over raw
 * coordinates; unknown ids fall through so a stale link degrades to the
 * default boot view instead of crashing or half-applying.
 */
export function resolveAddressIntent(
  address: CanvasAddress,
  context: AddressIntentContext,
): AddressIntent {
  const addressedFrame = address.frameId
    ? context.framesById.get(address.frameId)
    : undefined;
  const addressedSlide = address.slideId
    ? context.slides.find((slide) => slide.id === address.slideId)
    : undefined;
  const resolvedSlideId = addressedFrame?.slideId ?? addressedSlide?.id;
  const sourceDeckId = resolvedSlideId
    ? context.slides.find((slide) => slide.id === resolvedSlideId)?.deckId
    : undefined;
  const routeIndex = addressedFrame
    ? context.routeFrameIds.indexOf(addressedFrame.id)
    : -1;

  const viewportAction: AddressViewportAction = addressedFrame
    ? { kind: "frame", frameId: addressedFrame.id, scale: address.scale }
    : resolvedSlideId
      ? { kind: "slide", slideId: resolvedSlideId, scale: address.scale }
      : address.x !== undefined || address.y !== undefined
        ? { kind: "coordinates", x: address.x, y: address.y, scale: address.scale }
        : { kind: "none" };

  return {
    subjectPatch: {
      ...(resolvedSlideId ? { slideId: resolvedSlideId } : {}),
      ...(sourceDeckId ? { sourceDeckId } : {}),
      ...(addressedFrame ? { frameId: addressedFrame.id } : {}),
      ...(routeIndex >= 0 ? { routeIndex } : {}),
    },
    presentedSlideId:
      address.viewMode === "presentation"
        ? resolvedSlideId ?? context.activeSlideId
        : undefined,
    deckLayoutMode: address.deckLayoutMode,
    viewportAction,
  };
}
```

- [ ] **Step 2: Tests**

`src/app/addressIntent.test.ts` — one shared context, these cases (write each as its own `it`):

```ts
import { describe, expect, it } from "vitest";
import { resolveAddressIntent } from "./addressIntent";

const context = {
  slides: [
    { id: "a1", deckId: "alpha" },
    { id: "a2", deckId: "alpha" },
    { id: "b1", deckId: "beta" },
  ],
  framesById: new Map([["f1", { id: "f1", slideId: "a2" }]]),
  routeFrameIds: ["f1"],
  activeSlideId: "a1",
};

describe("resolveAddressIntent", () => {
  it("slide-only yields a slide focus", () => {
    const intent = resolveAddressIntent({ slideId: "b1" }, context);
    expect(intent.viewportAction).toEqual({ kind: "slide", slideId: "b1", scale: undefined });
    expect(intent.subjectPatch).toEqual({ slideId: "b1", sourceDeckId: "beta" });
  });

  it("slide beats coordinates", () => {
    const intent = resolveAddressIntent({ slideId: "b1", x: 10, y: 20, scale: 2 }, context);
    expect(intent.viewportAction).toEqual({ kind: "slide", slideId: "b1", scale: 2 });
  });

  it("frame beats slide and coordinates, carries route index", () => {
    const intent = resolveAddressIntent({ frameId: "f1", slideId: "b1", x: 1 }, context);
    expect(intent.viewportAction).toEqual({ kind: "frame", frameId: "f1", scale: undefined });
    expect(intent.subjectPatch).toEqual({
      slideId: "a2",
      sourceDeckId: "alpha",
      frameId: "f1",
      routeIndex: 0,
    });
  });

  it("coordinates-only restores the raw viewport", () => {
    expect(resolveAddressIntent({ x: 10, y: 20, scale: 0.5 }, context).viewportAction).toEqual({
      kind: "coordinates",
      x: 10,
      y: 20,
      scale: 0.5,
    });
  });

  it("unknown slide and frame ids fall through to none", () => {
    const intent = resolveAddressIntent({ slideId: "ghost", frameId: "phantom" }, context);
    expect(intent.viewportAction).toEqual({ kind: "none" });
    expect(intent.subjectPatch).toEqual({});
  });

  it("presentation view resolves its slide, falling back to the active slide", () => {
    expect(
      resolveAddressIntent({ viewMode: "presentation", slideId: "b1" }, context).presentedSlideId,
    ).toBe("b1");
    expect(
      resolveAddressIntent({ viewMode: "presentation" }, context).presentedSlideId,
    ).toBe("a1");
  });

  it("layout passes through", () => {
    expect(resolveAddressIntent({ deckLayoutMode: "unstacked" }, context).deckLayoutMode).toBe(
      "unstacked",
    );
  });
});
```

- [ ] **Step 3: Run, commit**

Run: `npx vitest run src/app/addressIntent.test.ts` — expect PASS.

```bash
git add src/app/addressIntent.ts src/app/addressIntent.test.ts
git commit -m "feat(address): pure resolveAddressIntent — semantic targets beat coordinates"
```

---

### Task 3: CanvasScene executes the intent

**Files:**
- Modify: `src/scenes/CanvasScene.tsx` (only the one-shot boot effect, currently ~lines 1740–1844, `useEffect` guarded by `hasAppliedInitialAddress`)
- Modify: `src/App.test.tsx` (addressed-boot describe block, ~lines 375–430)

**Context you need:** the current effect patches subject state, applies `layout=`, then decides the viewport with coordinates winning via early return. `focusSlideById(slideId, scale, { immediate: true })` and `focusFrameById(frameId, scale, { immediate: true })` already exist in the same file and already restack a stacked deck around the target (mounting it). `focusSlideById` clears `presentedSlideId`, which is why the current code re-patches presentation state after focusing — preserve that ordering.

- [ ] **Step 1: Replace the effect body**

```ts
useEffect(() => {
  if (hasAppliedInitialAddress.current) {
    return;
  }

  hasAppliedInitialAddress.current = true;
  const intent = resolveAddressIntent(initialAddress, {
    slides,
    framesById,
    routeFrameIds,
    activeSlideId,
  });
  let nextSlides = slides;

  function restoreAddressViewMode() {
    if (intent.presentedSlideId) {
      patchSubject({ presentedSlideId: intent.presentedSlideId });
    }
  }

  patchSubject(intent.subjectPatch);
  restoreAddressViewMode();

  if (intent.deckLayoutMode) {
    const routeSlideIds = routeFrameIds.flatMap(
      (frameId) => framesById.get(frameId)?.slideId ?? [],
    );

    nextSlides = layoutSlidesForDeckMode({
      slides,
      mode: intent.deckLayoutMode,
      leadSlideId: intent.subjectPatch.slideId,
      orderedSlideIds: routeSlideIds,
    });

    commitLayout(nextSlides);
    if (activeDeck.id === CANVAS_SCENE_ID) {
      setExpandedDeckId(
        intent.deckLayoutMode === "unstacked"
          ? intent.subjectPatch.sourceDeckId ?? null
          : null,
      );
    } else {
      setDeckLayoutMode(intent.deckLayoutMode);
    }
  }

  const action = intent.viewportAction;

  if (action.kind === "coordinates") {
    setViewportImmediately({
      x: action.x ?? viewport.x,
      y: action.y ?? viewport.y,
      scale: action.scale ?? viewport.scale,
    });
    return;
  }

  if (action.kind === "slide" && intent.deckLayoutMode === "stack") {
    const slide = nextSlides.find((candidate) => candidate.id === action.slideId);

    if (slide) {
      setViewportImmediately(
        viewportForSlideAtScale({
          slide,
          scale: action.scale ?? viewport.scale,
          viewportSize: viewportSize(),
        }),
      );
      return;
    }
  }

  if (action.kind === "frame") {
    focusFrameById(action.frameId, action.scale, { immediate: true });
    restoreAddressViewMode();
    return;
  }

  if (action.kind === "slide") {
    focusSlideById(action.slideId, action.scale, { immediate: true });
    restoreAddressViewMode();
  }
}, [
  activeSlideId,
  commitLayout,
  focusFrameById,
  focusSlideById,
  framesById,
  initialAddress,
  patchSubject,
  routeFrameIds,
  slides,
  setViewportImmediately,
  viewport,
]);
```

Import `resolveAddressIntent` from `../app/addressIntent`. Note the two behavior changes vs. the old block, both intended: semantic targets no longer lose to coordinates, and an unknown `slide=`/`frame=` patches nothing (old code set a bogus `slideId`). The old locals (`address`, `addressedFrame`, `nextActiveSlideId`, `nextPresentedSlideId`, `nextRouteIndex`, `addressedSlideDeckId`, the `size` const) disappear entirely. `setExpandedDeckId`/`setDeckLayoutMode` stay as-is (they're stable setters already used by the old code; keep whatever dependency entries the linter state of the file already had for them).

- [ ] **Step 2: Add precedence boot tests to App.test.tsx**

Inside the existing addressed-boot describe block (the one already using `window.history.replaceState(null, "", "?...")` before `render(<App deck={fixtureDeck} />)`, ~line 375), add two tests mirroring its local style — reuse its helpers (`readCanvasPlane`, existing waitFor patterns) and the fixture deck's real slide/frame ids (read `src/decks/__fixtures__/fixtureDeck.ts` first; the existing tests reference slides `data` and `custom`):

1. `"slide address beats stale coordinates"` — boot with `?slide=custom&x=99999&y=99999&scale=1`; assert via `waitFor` that the URL re-reports `slide=custom` and that `readCanvasPlane()` x/y do **not** equal 99999-derived values (i.e., the viewport was computed from the slide, not the coordinates — assert against the same viewport the `?slide=custom` boot in the neighboring test produces, or simply that plane x/y differ from `-99999`).
2. `"a stale slide id degrades to the default boot view"` — boot with `?slide=does-not-exist`; assert the app renders (e.g. `screen.getByLabelText("Shuttle app")`) and the URL sync settles on a real slide id, not `does-not-exist`.

- [ ] **Step 3: Full gate, commit**

Run: `npm run gate` — expect tsc clean and all tests (422 + new) pass. If unrelated App.test assertions break, diagnose whether the new precedence legitimately changed the asserted boot state before touching them; report BLOCKED if a change looks unintended.

```bash
git add src/scenes/CanvasScene.tsx src/App.test.tsx
git commit -m "feat(address): boot applies resolveAddressIntent — semantic wins, stale ids degrade"
```

---

### Task 4: Verify the presentation-scene boot path

**Files:**
- Modify: `src/App.test.tsx` (same addressed-boot block)
- Possibly modify: `src/scenes/CanvasScene.tsx` / `src/scenes/PresentationScene.tsx` (only if verification finds a real defect)

- [ ] **Step 1: Read what exists**

The block at ~line 410 already asserts `view=presentation` appears in the URL after an addressed boot. What the spec requires beyond that: the presentation scene actually **renders the addressed slide's content** on boot. Read `src/scenes/PresentationScene.tsx` to find its container/testid.

- [ ] **Step 2: Add the mount assertion**

New test: boot with `?view=presentation&slide=custom` (fixture ids), then `waitFor` that the presentation scene's container is in the document and contains the `custom` slide's rendered content (query text or testid from the fixture slide), and that the URL keeps `view=presentation&slide=custom`. Also assert Escape (fireEvent.keyDown `Escape`) returns to the canvas scene — that's the round-trip an agent relies on.

- [ ] **Step 3: If it fails, fix the defect**

Likely seams if broken: `restoreAddressViewMode` ordering vs `focusSlideById` clearing `presentedSlideId` (Task 3 preserved the re-patch — check it survived), or the presentation layer needing the canvas viewport centered first (`presentSlideFromCanvas` does `setViewportImmediately` before presenting; the boot path relies on focus having done this). Fix minimally in CanvasScene's boot effect; do not restructure PresentationScene.

- [ ] **Step 4: Gate, commit**

Run: `npm run gate` — expect pass.

```bash
git add src/App.test.tsx src/scenes/CanvasScene.tsx
git commit -m "test(address): presentation-scene boot verified end-to-end"
```

---

### Task 5: The dev probe — `window.__shuttle`

**Files:**
- Create: `src/app/devProbe.ts`
- Create: `src/app/devProbe.test.ts`
- Modify: `src/scenes/CanvasScene.tsx` (add one effect near the `onAddressChange` report effect, ~line 1846)

- [ ] **Step 1: Write the module**

```ts
/**
 * Dev-only automation probe. Installed on window.__shuttle so an agent can
 * read state and mint deep links instead of deriving them. Never present in
 * artifact builds: the installer is a no-op outside dev.
 */
export type ShuttleCensus = {
  scene: "canvas" | "presentation";
  activeSlideId: string;
  activeFrameId: string | null;
  activeDeckId: string;
  layoutMode: string;
  mountedSlideIds: string[];
  viewport: { x: number; y: number; scale: number };
};

export type ShuttleProbe = {
  census(): ShuttleCensus;
  address(): string;
  addressFor(id: string): string | null;
};

declare global {
  interface Window {
    __shuttle?: ShuttleProbe;
  }
}

export function installDevProbe(probe: ShuttleProbe): () => void {
  if (!import.meta.env.DEV) {
    return () => {};
  }

  window.__shuttle = probe;
  return () => {
    if (window.__shuttle === probe) {
      delete window.__shuttle;
    }
  };
}
```

- [ ] **Step 2: Install from CanvasScene**

Next to the address-report effect (~line 1846), add:

```ts
useEffect(
  () =>
    installDevProbe({
      census: () => ({
        scene: presentedSlideId ? "presentation" : "canvas",
        activeSlideId,
        activeFrameId: activeFrameId ?? null,
        activeDeckId: activeSourceDeckId,
        layoutMode: contextualLayoutMode,
        mountedSlideIds: Array.from(
          document.querySelectorAll("article[data-slide-id]"),
        )
          .filter((node) => node.childElementCount > 0)
          .map((node) => node.getAttribute("data-slide-id") ?? ""),
        viewport: { x: viewport.x, y: viewport.y, scale: viewport.scale },
      }),
      address: () =>
        `?${serializeCanvasAddress({
          presentationId: activeDeck.id,
          deckId: activeSourceDeckId,
          slideId: activeSlideId,
          frameId: activeFrameId,
          viewMode: presentedSlideId ? "presentation" : undefined,
          deckLayoutMode: contextualLayoutMode,
          x: viewport.x,
          y: viewport.y,
          scale: viewport.scale,
        })}`,
      addressFor: (id) => {
        if (framesById.has(id)) {
          return `?frame=${encodeURIComponent(id)}`;
        }

        return slides.some((slide) => slide.id === id)
          ? `?slide=${encodeURIComponent(id)}`
          : null;
      },
    }),
  [
    activeDeck.id,
    activeFrameId,
    activeSlideId,
    activeSourceDeckId,
    contextualLayoutMode,
    framesById,
    presentedSlideId,
    slides,
    viewport.scale,
    viewport.x,
    viewport.y,
  ],
);
```

Imports: `installDevProbe` from `../app/devProbe`, `serializeCanvasAddress` from `../app/canvasAddress` (Task 1 landed it). The effect re-installs a fresh closure per state change and uninstalls on unmount — cheap, and `.census()` is always current.

- [ ] **Step 3: Tests**

`src/app/devProbe.test.ts` — vitest runs with `import.meta.env.DEV` true, so exercise install/uninstall semantics:

```ts
import { afterEach, describe, expect, it } from "vitest";
import { installDevProbe, type ShuttleProbe } from "./devProbe";

function stubProbe(overrides: Partial<ShuttleProbe> = {}): ShuttleProbe {
  return {
    census: () => ({
      scene: "canvas",
      activeSlideId: "a1",
      activeFrameId: null,
      activeDeckId: "alpha",
      layoutMode: "stack",
      mountedSlideIds: ["a1"],
      viewport: { x: 0, y: 0, scale: 1 },
    }),
    address: () => "?slide=a1",
    addressFor: () => null,
    ...overrides,
  };
}

describe("installDevProbe", () => {
  afterEach(() => {
    delete window.__shuttle;
  });

  it("installs and uninstalls the probe", () => {
    const uninstall = installDevProbe(stubProbe());
    expect(window.__shuttle?.address()).toBe("?slide=a1");
    uninstall();
    expect(window.__shuttle).toBeUndefined();
  });

  it("a stale uninstall never removes a newer probe", () => {
    const first = installDevProbe(stubProbe());
    installDevProbe(stubProbe({ address: () => "?slide=a2" }));
    first();
    expect(window.__shuttle?.address()).toBe("?slide=a2");
  });
});
```

Plus one integration assertion in `src/App.test.tsx` (in any existing boot test's scope or a small new one): after `render(<App deck={fixtureDeck} />)`, `await waitFor(() => expect(window.__shuttle).toBeDefined())`, then `expect(window.__shuttle!.addressFor("custom")).toBe("?slide=custom")` and `expect(window.__shuttle!.census().mountedSlideIds).toContain(window.__shuttle!.census().activeSlideId)` (use real fixture ids).

- [ ] **Step 4: Gate, commit**

Run: `npm run gate` — expect pass.

```bash
git add src/app/devProbe.ts src/app/devProbe.test.ts src/scenes/CanvasScene.tsx src/App.test.tsx
git commit -m "feat(address): dev-only window.__shuttle probe — census, address, addressFor"
```

---

### Task 6: Documentation — AGENTS.md + taxonomy

**Files:**
- Modify: `AGENTS.md` (the browser-work guidance around lines 22–29)
- Modify: `docs/taxonomy.md` (Canvas Address row, line ~38; Jump row, line ~70)

- [ ] **Step 1: AGENTS.md**

Replace the scattered per-session address advice (keep the presentation-scene-first doctrine sentence) with a compact "Getting anywhere by address" subsection containing: the supported-forms table from `docs/specs/2026-07-21-url-address-contract-spec.md` (condensed to one line per form), the precedence rule (semantic beats coordinates; coordinate params are operator resume-state, never author them), the boot-only/renavigate model, and the probe (`window.__shuttle.census() / .address() / .addressFor(id)`, dev-only) as the standing verification readout — superseding the "install one reusable in-page probe per session" instruction, which should now say to use `window.__shuttle` first and only build ad-hoc probes for what it doesn't cover.

- [ ] **Step 2: taxonomy.md**

Update the Canvas Address row: semantic params win over coordinates; `slide=`/`frame=` center, mount (stack-lead restack) and settle immediately; coordinates are operator resume-state; parsed at boot only (unchanged); pointer to `docs/specs/2026-07-21-url-address-contract-spec.md` and the dev probe. Update the Jump row's parenthetical if it contradicts nothing — otherwise leave.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md docs/taxonomy.md
git commit -m "docs(address): AGENTS.md deep-link contract + taxonomy Canvas Address update"
```

---

### Task 7 (orchestrator): live browser matrix — the review lens

Not a subagent task. Orchestrator boots the dev server (launch.json worktree entries per warp.md) and walks every supported form from the spec table against the real deck set, asserting center (element-anchored `getBoundingClientRect` math, immune to the timeline-freeze quirk), mount (addressed slide's content in DOM via `window.__shuttle.census()`), settle. Record the matrix result for weave.

---

## Live browser matrix — result (2026-07-21, orchestrator)

Dev server `dev-url-address-agent` (:5195), automation pane 1280×720. Discipline: navigate → screenshot (forces the pane to size the 0×0 mount) → probe via `window.__shuttle` + element-anchored rects (immune to the pane's frozen CSS timeline).

| Address form | Result |
|---|---|
| `?slide=spectra-bounce` | PASS — centered (Δ0,0), mounted, fit scale (110%) |
| `?slide=spectra-bounce&x=99999&y=99999&scale=1` | PASS — coordinates ignored, centered at scale 1 |
| `?slide=spectra-bounce&layout=unstacked` | PASS — true row geometry (0/1280/2560 @ y3000), centered, fit 1.0963 |
| `?frame=clockwork-title-frame-001` | PASS — centered on the frame's aim at its target scale (1.0) |
| `?view=presentation&slide=spectra-life` | PASS — presentation scene mounted on the addressed slide |
| `?x=500&y=-200&scale=0.4` (coordinate-only) | PASS — exact viewport restore |
| `?slide=does-not-exist&frame=phantom` | PASS — no crash, default boot view, URL settles on real state, `addressFor("nope")` → null |

Three defects found live and fixed during the matrix (commits `dc2a483`, `c33309c`, `57f3d25`): slide-addressed boots left a foreign boot-default `frame=` in the rewritten URL (reload hijack under frame-beats-slide); the one-shot boot consumed itself in the pane's 0×0 mount (now deferred until the window has size); slide/frame boots inherited the boot zoom instead of fit/target scale.

Known non-blocker: with no applicable address, the *default* boot framing still computes at the pane's 0×0 mount (initial-viewport memo) — pre-existing, O3 resize-staleness territory, not part of the address contract.
