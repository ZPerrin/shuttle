import { useCallback, useRef, useState, type ReactNode, type SetStateAction } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { SurfaceId } from "./useSurfaces";
import type { CommandId } from "./commands";
import type { ThemePreference } from "./theme";
import type { DeckArrangement } from "../canvas/deckLayout";
import { ShuttleMark } from "./ShuttleMark";
import {
  ChromeBankRail,
  ChromeControlTab,
  ChromeShelf,
  ChromeStripRail,
  ChromeTab,
  type ChromePanelSize,
  type ChromeStripItem,
} from "../chrome/ChromeSystem";
import type { ChromeLayoutState, ChromeRailSpec } from "../chrome/chromeLayout";
import { ChromeGhost, dockHintStyle, joinHintStyle } from "../chrome/ChromeDragFeedback";
import { useChromeDrag } from "../chrome/useChromeDrag";
import {
  APP_CLOSE_MS,
  APP_DRAG_THRESHOLDS,
  APP_OPEN_EASE,
  APP_OPEN_MS,
  APP_SNAP_BACK_MS,
  APP_CHROME_ITEM_IDS,
  defaultAppChromeLayout,
} from "../chrome/appChromeLayout";
import { loadChromeLayout, saveChromeLayout } from "../chrome/chromeLayoutStore";

/**
 * AppChrome — the graduated chrome: the ChromeSystem primitives rendered from
 * layout data (appChromeLayout), wearing the promoted `--chr-*` token skin
 * (global.css :root). Replaces the pre-graduation BottomRail/RightRail/Shelf.
 *
 * The arrangement is data: a persisted ChromeLayoutState (shuttle.chromeLayout)
 * seeded from defaultAppChromeLayout, mutated only by the drag gesture. Content
 * lives in the item REGISTRY below, keyed by id, with the rail supplying each
 * item's edge at render time — so a dragged tab keeps its function anywhere.
 *
 * Hotkeys stay keymap.ts's job (no ChromeHotkeyScope here, no shelf hotkey
 * props) — the app has exactly one hotkey authority.
 */

type AppChromeProps = {
  activeSurface: SurfaceId | null;
  onToggleSurface: (id: SurfaceId) => void;
  /** Close any open surface (grip-down does this so drawers don't hang open). */
  onDismissSurfaces: () => void;
  zoomPercent: number;
  onCommand: (id: CommandId) => void;
  theme: ThemePreference;
  arrangement: DeckArrangement;
  exportAvailable: boolean;
  /** Grow drag grips at all — the Settings "Movable chrome" preference. */
  movable: boolean;
  commandPanel: ReactNode;
  settingsPanel: ReactNode;
  exportPanel: ReactNode;
  mapPanel: ReactNode;
  searchPanel: ReactNode;
};

/** The four deck arrangements, each a tiny glyph and its hotkey (1–4). */
const ARRANGE_OPTIONS: {
  id: DeckArrangement;
  command: CommandId;
  label: string;
  key: string;
  icon: ReactNode;
}[] = [
  {
    id: "stack",
    command: "arrange.stack",
    label: "Arrange decks in a column",
    key: "1",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="3" y="2" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="5.8" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="9.6" width="8" height="2.4" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "row",
    command: "arrange.row",
    label: "Arrange decks in a row",
    key: "2",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="5.8" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="9.6" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "grid",
    command: "arrange.grid",
    label: "Arrange decks in a grid",
    key: "3",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="2" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "free",
    command: "arrange.free",
    label: "Restore the free (dragged) layout",
    key: "4",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="1.5" y="2.5" width="4" height="4" rx="1" fill="currentColor" />
        <rect x="8" y="1.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="4" y="8" width="5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
];

/** One chrome item: a shelf (opens a surface) or a control tab (inline set). */
type AppChromeItemDef =
  | {
      id: SurfaceId;
      kind: "shelf";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
      mnemonicIndex?: number;
      panelId: string;
      panelLabel: string;
      /** Preferred panel size (system clamps still win) — the per-tab knob for
       *  content that wants more room than its intrinsic size asks for. */
      panelSize?: ChromePanelSize;
      panel: ReactNode;
    }
  | {
      id: string;
      kind: "control";
      label: string;
      className?: string;
      content: ReactNode;
    };

export function AppChrome({
  activeSurface,
  onToggleSurface,
  onDismissSurfaces,
  zoomPercent,
  onCommand,
  theme,
  arrangement,
  exportAvailable,
  movable,
  commandPanel,
  settingsPanel,
  exportPanel,
  mapPanel,
  searchPanel,
}: AppChromeProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  // The persisted arrangement: a valid stored layout wins, else the default.
  // Every change (drag drops land here) writes straight back to storage.
  const [layout, setLayoutState] = useState<ChromeLayoutState>(
    () => loadChromeLayout(APP_CHROME_ITEM_IDS) ?? defaultAppChromeLayout(),
  );
  const setLayout = useCallback((action: SetStateAction<ChromeLayoutState>) => {
    setLayoutState((current) => {
      const next = typeof action === "function" ? action(current) : action;
      saveChromeLayout(next);
      return next;
    });
  }, []);

  const { drag, startDrag } = useChromeDrag({
    paneRef: rootRef,
    setLayout,
    thresholds: APP_DRAG_THRESHOLDS,
    snapBackMs: APP_SNAP_BACK_MS,
    closeSurface: onDismissSurfaces,
  });

  // Movable off: no grip handler is wired, so no grip renders anywhere — the
  // affordance disappears with the capability (and this guard backstops it).
  const gripHandler = movable
    ? (itemId: string, event: ReactPointerEvent) => startDrag(itemId, event)
    : undefined;

  // The registry: every chrome item keyed by id, content from props. Export
  // exists only while available — a layout id with no entry simply doesn't
  // render, so availability never touches the arrangement data.
  const registry: Record<string, AppChromeItemDef> = {
    settings: {
      id: "settings",
      kind: "shelf",
      label: "Settings",
      icon: <ShuttleMark />,
      panelId: "settings-drawer",
      panelLabel: "Settings",
      panel: settingsPanel,
    },
    command: {
      id: "command",
      kind: "shelf",
      label: "COMMAND",
      mnemonicIndex: 0,
      panelId: "command-index",
      panelLabel: "Command index",
      // Sized to hold every group at a glance — the command index is a
      // quick-reference, so scrolling to find a binding defeats it.
      panelSize: { width: "min(46rem, 92vw)", height: "min(24rem, 60vh)" },
      panel: commandPanel,
    },
    ...(exportAvailable
      ? {
          export: {
            id: "export" as const,
            kind: "shelf" as const,
            label: "EXPORT",
            // The mnemonic underlines the hotkey letter — X is the second
            // letter of e·X·port.
            mnemonicIndex: 1,
            panelId: "export-drawer",
            panelLabel: "Export palette",
            panelSize: { width: "min(32rem, 80vw)", height: "min(36rem, 70vh)" },
            panel: exportPanel,
          },
        }
      : {}),
    map: {
      id: "map",
      kind: "shelf",
      label: "MAP",
      mnemonicIndex: 0,
      panelId: "map-drawer",
      panelLabel: "Canvas map",
      // A configured size so the readout content reads at a comfortable width
      // even on the (narrow) side rail, rather than squeezing into the tab-run.
      panelSize: { width: "min(20rem, 44vw)", height: "min(32rem, 66vh)" },
      panel: mapPanel,
    },
    search: {
      id: "search",
      kind: "shelf",
      label: "SEARCH",
      mnemonicIndex: 0,
      panelId: "search-drawer",
      panelLabel: "Global slide search",
      panelSize: { width: "min(30rem, 60vw)", height: "min(36rem, 70vh)" },
      panel: searchPanel,
    },
    arrange: {
      id: "arrange",
      kind: "control",
      label: "Deck arrangement",
      className: "app-chrome-arrange",
      content: (
        <>
          {ARRANGE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className="app-chrome-arrange-button"
              aria-label={`${option.label} (${option.key})`}
              aria-pressed={arrangement === option.id}
              data-active={arrangement === option.id ? "true" : undefined}
              onClick={() => onCommand(option.command)}
            >
              {option.icon}
            </button>
          ))}
        </>
      ),
    },
    cluster: {
      id: "cluster",
      kind: "control",
      label: "View controls",
      className: "app-chrome-cluster",
      content: (
        <>
          <button type="button" aria-label="Zoom out" onClick={() => onCommand("zoom.out")}>
            −
          </button>
          <button
            type="button"
            className="app-chrome-zoom-readout"
            aria-label="Reset zoom"
            onClick={() => onCommand("canvas.reset")}
          >
            {zoomPercent}%
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => onCommand("zoom.in")}>
            +
          </button>
          <button
            type="button"
            aria-label="Toggle dark mode"
            onClick={() => onCommand("chrome.theme.toggle")}
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
        </>
      ),
    },
  };

  const draggedDef = drag ? registry[drag.itemId] : undefined;
  const joinIndexFor = (railId: string): number | null =>
    drag && drag.verdict.kind === "join" && drag.verdict.railId === railId ? drag.verdict.index : null;

  // Render one rail from data: a strip drives the ride-along primitive; a bank
  // generates a shelf / control child per item. Ids missing from the registry
  // (export while unavailable) are skipped, not errored.
  const renderRail = (rail: ChromeRailSpec) => {
    const defs = rail.itemIds
      .map((itemId) => registry[itemId])
      .filter((def): def is AppChromeItemDef => def !== undefined);
    if (defs.length === 0) {
      return null;
    }

    if (rail.mode === "strip") {
      const items: ChromeStripItem[] = defs.map((def) =>
        def.kind === "shelf"
          ? {
              id: def.id,
              kind: "shelf",
              label: def.label,
              icon: def.icon,
              iconScale: def.iconScale,
              mnemonicIndex: def.mnemonicIndex,
              panelLabel: def.panelLabel,
              panelSize: def.panelSize,
              panel: def.panel,
            }
          : {
              id: def.id,
              kind: "control",
              label: def.label,
              className: def.className,
              content: def.content,
            },
      );
      const previewIndex = joinIndexFor(rail.id);
      if (previewIndex !== null && draggedDef) {
        items.splice(previewIndex, 0, {
          id: "__drop-spacer",
          kind: "spacer",
          label: draggedDef.label,
          icon: draggedDef.kind === "shelf" ? draggedDef.icon : undefined,
          iconScale: draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined,
        });
      }
      return (
        <ChromeStripRail
          key={rail.id}
          edge={rail.edge}
          offset={rail.offset}
          railId={rail.id}
          draggingId={drag?.itemId ?? null}
          onItemGripPointerDown={gripHandler}
          items={items}
          openId={activeSurface}
          onToggle={(id) => onToggleSurface(id as SurfaceId)}
          ariaLabel="Chrome rail"
          idPrefix="app-chrome"
          openMs={APP_OPEN_MS}
          closeMs={APP_CLOSE_MS}
          openEase={APP_OPEN_EASE}
        />
      );
    }

    const previewIndex = joinIndexFor(rail.id);
    const children = defs.map((def) => {
      if (def.kind === "shelf") {
        return (
          <ChromeShelf
            key={def.id}
            edge={rail.edge}
            label={def.label}
            icon={def.icon}
            iconScale={def.iconScale}
            mnemonicIndex={def.mnemonicIndex}
            isOpen={activeSurface === def.id}
            onToggle={() => onToggleSurface(def.id)}
            panelId={def.panelId}
            panelLabel={def.panelLabel}
            panelSize={def.panelSize}
            closeMs={APP_CLOSE_MS}
            itemId={def.id}
            dragging={drag?.itemId === def.id}
            onGripPointerDown={gripHandler ? (event) => gripHandler(def.id, event) : undefined}
          >
            {def.panel}
          </ChromeShelf>
        );
      }
      return (
        <ChromeControlTab
          key={def.id}
          edge={rail.edge}
          label={def.label}
          className={def.className}
          itemId={def.id}
          dragging={drag?.itemId === def.id}
          onGripPointerDown={gripHandler ? (event) => gripHandler(def.id, event) : undefined}
        >
          {def.content}
        </ChromeControlTab>
      );
    });
    if (previewIndex !== null && draggedDef) {
      children.splice(
        previewIndex,
        0,
        <ChromeTab
          key="__drop-spacer"
          edge={rail.edge}
          label={draggedDef.label}
          icon={draggedDef.kind === "shelf" ? draggedDef.icon : undefined}
          iconScale={draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined}
          spacer
        />,
      );
    }
    return (
      <ChromeBankRail key={rail.id} edge={rail.edge} offset={rail.offset} railId={rail.id} ariaLabel="Chrome rail">
        {children}
      </ChromeBankRail>
    );
  };

  const dockHint = drag ? dockHintStyle(drag) : null;
  const joinHint = drag ? joinHintStyle(drag) : null;

  return (
    <div className="app-chrome" ref={rootRef}>
      {layout.rails.map(renderRail)}
      {/* Drag feedback, in the chrome root's own coordinate box: dock hint
          outlines a prospective detached rail, join hint lights the target
          rail, the ghost tracks the pointer. Live only mid-drag. */}
      {dockHint ? <div className="chr-drop-hint" style={dockHint} /> : null}
      {joinHint ? <div className="chr-drop-hint" data-kind="join" style={joinHint} /> : null}
      {drag && draggedDef ? (
        <ChromeGhost
          drag={drag}
          content={{
            label: draggedDef.label,
            icon: draggedDef.kind === "shelf" ? draggedDef.icon : undefined,
            iconScale: draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined,
          }}
          snapBackMs={APP_SNAP_BACK_MS}
        />
      ) : null}
    </div>
  );
}
