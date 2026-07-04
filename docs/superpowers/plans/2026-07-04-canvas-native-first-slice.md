---
kind: plan
status: living
updated: 2026-07-04
---
# Canvas Native First Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first usable canvas-native control slice: create a scene, frame the current camera, route through frames with named motion, jump by address, and read state from the shared browser surface.

**Architecture:** Keep the domain rules in pure TypeScript so scene, frame, route, and address behavior is testable without React. Wire React to that model through the existing `App`, command catalog, keyboard map, viewport controller, scene renderer, and quiet chrome.

**Tech Stack:** React, TypeScript, Vite, Vitest, Testing Library, CSS custom properties, browser-native pointer and keyboard events.

---

## File Structure

- Create `src/workbench/canvasModel.ts`: scene creation, camera frame derivation, route mutation, address parsing, scale-band naming, and motion presets.
- Create `src/workbench/canvasModel.test.ts`: red-green coverage for the pure model.
- Create `src/app/SummonSurface.tsx`: minimal summoned UI for create scene, set motion, and jump.
- Create `src/app/SummonSurface.test.tsx`: UI contract for accessible summoned controls.
- Modify `src/app/commands.ts`: add canvas-native pilot action command ids and labels.
- Modify `src/app/keymap.ts`: add `N`, `F`, `R`, `M`, `J`, `Esc`, and text-field guard behavior.
- Modify `src/app/WorkbenchChrome.tsx`: show presentation, scene, frame, route position, x, y, scale, motion, and scale band with stable hooks.
- Modify `src/canvas/CanvasPlane.tsx`: allow attention-point clicks from the canvas without breaking pan/zoom.
- Modify `src/renderers/DomSceneRenderer.tsx`: expose active scene/frame state through stable attributes and lightweight markers.
- Modify `src/App.tsx`: own the in-memory presentation state and dispatch pilot actions through visible UI.
- Modify `src/styles/global.css`: style summoned controls, route markers, active scenes, and compact readout.
- Modify `docs/roadmap.md`: record the next active iteration after this slice lands.

## Task 1: Pure Canvas Model

**Files:**
- Create: `src/workbench/canvasModel.ts`
- Create: `src/workbench/canvasModel.test.ts`

- [ ] **Step 1: Write failing tests**

Create tests that expect `createSceneAtAttention`, `frameViewportForScene`, `appendFrameToRoute`, `parseCanvasAddress`, `scaleBandForScale`, and `motionPresetForName` to exist and produce the canvas-language behavior from the spec.

- [ ] **Step 2: Run red test**

Run `npm test -- src/workbench/canvasModel.test.ts`.

Expected: FAIL because `src/workbench/canvasModel.ts` does not exist.

- [ ] **Step 3: Implement the model**

Implement the exported helpers with no React dependencies and reuse `SceneDefinition`, `CameraTarget`, and `ViewportState` types.

- [ ] **Step 4: Run green test**

Run `npm test -- src/workbench/canvasModel.test.ts`.

Expected: PASS.

## Task 2: Command And Hotkey Vocabulary

**Files:**
- Modify: `src/app/commands.ts`
- Modify: `src/app/commands.test.ts`
- Modify: `src/app/keymap.ts`
- Modify: `src/app/keymap.test.ts`

- [ ] **Step 1: Write failing command and keymap expectations**

Add tests for `scene.create.summon`, `scene.frame.current`, `route.append.current`, `motion.summon`, `jump.summon`, `summon.dismiss`, and the text-entry guard.

- [ ] **Step 2: Run red tests**

Run `npm test -- src/app/commands.test.ts src/app/keymap.test.ts`.

Expected: FAIL because the new commands are not cataloged or mapped.

- [ ] **Step 3: Implement commands and keymap**

Add the command definitions and map the hotkeys from the design-system contract.

- [ ] **Step 4: Run green tests**

Run `npm test -- src/app/commands.test.ts src/app/keymap.test.ts`.

Expected: PASS.

## Task 3: Summoned Control Surface

**Files:**
- Create: `src/app/SummonSurface.tsx`
- Create: `src/app/SummonSurface.test.tsx`

- [ ] **Step 1: Write failing UI tests**

Expect accessible dialogs for create scene, set motion, and jump. Verify form submission dispatches visible user choices instead of hidden state.

- [ ] **Step 2: Run red test**

Run `npm test -- src/app/SummonSurface.test.tsx`.

Expected: FAIL because `SummonSurface` does not exist.

- [ ] **Step 3: Implement `SummonSurface`**

Build a small dismissible dialog that renders the active summon type, uses real form controls, and exposes stable `data-testid` hooks.

- [ ] **Step 4: Run green test**

Run `npm test -- src/app/SummonSurface.test.tsx`.

Expected: PASS.

## Task 4: App Wiring And Readout

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/app/WorkbenchChrome.tsx`
- Modify: `src/canvas/CanvasPlane.tsx`
- Modify: `src/renderers/DomSceneRenderer.tsx`
- Modify: `src/styles/global.css`

- [ ] **Step 1: Write focused rendering expectations**

Extend component tests to cover route state readout and active scene markers.

- [ ] **Step 2: Wire the in-memory presentation state**

Use the model helpers to create scenes at the attention point, frame the current scene, append route frames, set motion, jump by scene/frame/address, and sync `scene`/`frame`/`scale` URL params.

- [ ] **Step 3: Add canvas-native styling**

Keep controls minimal and summoned. Preserve the top-down canvas feeling while making active scene and saved frame state visible.

- [ ] **Step 4: Run app-related tests**

Run `npm test -- src/app src/canvas src/renderers src/workbench`.

Expected: PASS.

## Task 5: Verification And Docs

**Files:**
- Modify: `docs/roadmap.md`

- [ ] **Step 1: Run full verification**

Run `npm test`, `npm run build`, and the docs linter.

- [ ] **Step 2: Verify in the browser**

Use the in-app browser against the Vite preview to perform visible pilot actions: create scene, frame this, route next, set motion, jump, route previous/next, zoom, pan, and reset.

- [ ] **Step 3: Update roadmap**

Record the next active idea after the browser evidence loop, keeping the note short and current.

## Spec Coverage Review

- `Create Scene`: Task 1, Task 3, Task 4.
- `Frame This`: Task 1, Task 2, Task 4.
- `Route Next`: Task 1, Task 2, Task 4.
- `Set Motion`: Task 1, Task 2, Task 3, Task 4.
- `Jump`: Task 1, Task 2, Task 3, Task 4.
- URL orientation: Task 1 and Task 4.
- Browser evidence loop: Task 4 and Task 5.
- Deferred items remain deferred: persistence, multi-user collaboration, full route editing, export, and scene internals editing.
