// src/drawing/DrawingSurface.test.tsx
import { act, render, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DrawingSurface, type EditorControls } from "./DrawingSurface";

// Minimal stand-in for the imperative Excalidraw API surface this component
// touches. Elements are read through a getter so a test can mutate the
// backing array (simulating select-all + delete) between calls.
let sceneElements: { id: string; width: number; height: number; boundElements: null }[] = [];
const fakeApi = {
  getSceneElements: () => sceneElements,
  getAppState: () => ({
    width: 100,
    height: 100,
    zoom: { value: 1 },
    scrollX: 0,
    scrollY: 0,
    selectedElementIds: {},
  }),
  getFiles: () => ({}),
  updateScene: vi.fn(),
  toggleSidebar: vi.fn(),
  scrollToContent: vi.fn(),
};

const exportToSvgMock = vi.fn(async (_args: unknown) => ({
  outerHTML: '<svg viewBox="0 0 100 60"><g></g></svg>',
}));

// @excalidraw/excalidraw pulls in canvas/DOM machinery that isn't the point
// of this suite — DrawingSurface's own save/done branching is. Stand in with
// the minimal shape DrawingSurface + BindingsSidebar actually touch.
vi.mock("@excalidraw/excalidraw", () => {
  const Excalidraw = (props: { excalidrawAPI?: (api: unknown) => void; children?: ReactNode }) => {
    props.excalidrawAPI?.(fakeApi);
    return createElement("div", { "data-testid": "fake-excalidraw" }, props.children);
  };
  const MainMenu = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  MainMenu.DefaultItems = {
    LoadScene: () => null,
    Export: () => null,
    SaveAsImage: () => null,
    ClearCanvas: () => null,
  };
  MainMenu.Item = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  const Sidebar = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  Sidebar.Header = (props: { children?: ReactNode }) => createElement("div", null, props.children);
  return {
    Excalidraw,
    MainMenu,
    Sidebar,
    convertToExcalidrawElements: (skeleton: unknown) => skeleton,
    exportToSvg: (arg: unknown) => exportToSvgMock(arg),
    serializeAsJSON: () => "{}",
    getCommonBounds: () => [0, 0, 0, 0],
  };
});

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as Response;
}

describe("DrawingSurface", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sceneElements = [];
    exportToSvgMock.mockClear();
    fakeApi.updateScene.mockClear();
    fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init) return jsonResponse({ drawing: null });
      return jsonResponse({}, true);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function renderSurface() {
    const onExit = vi.fn();
    const onCommittedSvg = vi.fn();
    const onSaveState = vi.fn();
    let controls: EditorControls | null = null;
    const rendered = render(
      <DrawingSurface
        deckId="drawn-overview"
        onExit={onExit}
        onCommittedSvg={onCommittedSvg}
        onSaveState={onSaveState}
        onControls={(next) => {
          controls = next;
        }}
      />,
    );
    await waitFor(() => expect(controls).not.toBeNull());
    await waitFor(() =>
      expect(rendered.container.querySelector('[data-testid="fake-excalidraw"]')).not.toBeNull(),
    );
    return {
      onExit,
      onCommittedSvg,
      onSaveState,
      getControls: () => controls as unknown as EditorControls,
    };
  }

  it("an empty scene exits cleanly on Done: no export, no write, no error state", async () => {
    sceneElements = [];
    const { onExit, onCommittedSvg, onSaveState, getControls } = await renderSurface();

    await act(async () => {
      await getControls().done();
    });

    // Exits with no handoff — the preview keeps showing the untouched
    // committed svg instead of getting clobbered by a degenerate export.
    expect(onExit).toHaveBeenCalledWith(null);
    expect(onCommittedSvg).not.toHaveBeenCalled();
    expect(exportToSvgMock).not.toHaveBeenCalled();
    // Only the initial GET (load) — never a POST.
    for (const call of fetchMock.mock.calls) {
      expect(call[1]).toBeUndefined();
    }
    expect(onSaveState).not.toHaveBeenCalledWith("error");
  });

  it("a genuine save failure keeps the operator in the editor instead of exiting", async () => {
    sceneElements = [{ id: "a", width: 10, height: 10, boundElements: null }];
    fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init) return jsonResponse({ drawing: null });
      return jsonResponse({}, false); // POST rejected
    });
    vi.stubGlobal("fetch", fetchMock);
    const { onExit, onCommittedSvg, onSaveState, getControls } = await renderSurface();

    await act(async () => {
      await getControls().done();
    });

    // The work is unsaved and still live in the scene — Done must not exit.
    expect(onExit).not.toHaveBeenCalled();
    expect(onCommittedSvg).not.toHaveBeenCalled();
    expect(onSaveState).toHaveBeenCalledWith("error");
  });

  it("publishes the committed SVG before Preview exits", async () => {
    sceneElements = [{ id: "a", width: 10, height: 10, boundElements: null }];
    const { onExit, onCommittedSvg, getControls } = await renderSurface();

    await act(async () => {
      await getControls().done();
    });

    expect(onCommittedSvg).toHaveBeenCalledTimes(1);
    expect(onCommittedSvg).toHaveBeenCalledWith(expect.stringContaining("<svg"));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onExit.mock.invocationCallOrder[0]).toBeGreaterThan(
      onCommittedSvg.mock.invocationCallOrder[0],
    );
  });

  it("publishes a successful Save to deck without exiting", async () => {
    sceneElements = [{ id: "a", width: 10, height: 10, boundElements: null }];
    const { onExit, onCommittedSvg } = await renderSurface();
    const probe = (
      window as unknown as {
        __shuttleDrawing: { save: () => Promise<unknown> };
      }
    ).__shuttleDrawing;

    await act(async () => {
      await probe.save();
    });

    expect(onCommittedSvg).toHaveBeenCalledTimes(1);
    expect(onExit).not.toHaveBeenCalled();
  });
});
