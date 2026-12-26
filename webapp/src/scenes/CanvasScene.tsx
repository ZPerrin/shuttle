import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { CommandIndex } from "../app/CommandIndex";
import { DeleteConfirmation } from "../app/DeleteConfirmation";
import {
  extractSearchableText,
  filterGlobalSlides,
  SearchPalette,
  type SearchItem,
} from "../app/SearchPalette";
import type { CreateContext, CreateSubmission } from "../app/CreateSurface";
import { commandForKeyboardEvent } from "../app/keymap";
import { isTextEntryTarget } from "../lib/dom";
import { ReadoutDrawer } from "../app/ReadoutDrawer";
import { postNotice } from "../app/notices";
import { AppChrome } from "../app/AppChrome";
import { useMovableChrome } from "../chrome/movableChrome";
import { useChromeLayout } from "../chrome/useChromeLayout";
import { SettingsDrawer } from "../app/SettingsDrawer";
import { clearSearchHighlights, syncSearchHighlights } from "../app/searchHighlights";
import { commandCatalog, type CommandId } from "../app/commands";
import { loadTheme, toggleTheme, type ThemePreference } from "../app/theme";
import { useSurfaces } from "../app/useSurfaces";
import {
  reducedMotionActive,
  setStoredMotion,
  storedMotion,
  type MotionPreference,
} from "../canvas/motion";
import {
  getWriteBackStatus,
  initWriteBack,
  isWriteBackConnected,
  persistDeckLayout,
  subscribeWriteBackStatus,
} from "../persistence/deckWriteBack";
import type { ScaffoldRequestBody } from "../persistence/scaffoldClient";
import type { DeletePlan, DeleteTarget } from "../persistence/deleteWire";
import { serializeDeckLayout } from "../persistence/layoutSidecar";
import { Canvas } from "../canvas/Canvas";
import { gridForViewport } from "../canvas/grid";
import {
  viewportForTarget,
  zoomAtPoint,
  type Point,
  type ViewportState,
} from "../canvas/viewport";
import {
  computeZoomScale,
  GLIDE_TEMPO,
  useViewportController,
  type FocusOptions,
} from "../canvas/useViewportController";
import type { ViewportTarget } from "../canvas/viewport";
import { PresentationScene } from "./PresentationScene";
import { CANVAS_SCENE_ID } from "../decks/canvasScene";
import { deckHasDrawing } from "../decks/deckDrawings";
import type { Deck } from "../decks/types";
import type { SlideDefinition } from "../slides/types";
import { DrilldownContext } from "../slides/drilldownContext";
import { CommittedDiagramSvgProvider } from "../slides/committedDiagramSvg";
import {
  drilldownKeyAction,
  startDrilldownRun,
  stepDrilldownRun,
  type DrilldownKeyAction,
} from "../slides/drilldownRun";
import {
  serializeCanvasAddress,
  type CanvasAddress,
  type CanvasSceneAddress,
} from "../app/canvasAddress";
import { installDevProbe } from "../app/devProbe";
import { resolveAddressIntent } from "../app/addressIntent";
import {
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  arrangeDecksOnCanvas,
  clearRightNeighborsForExpandedDeck,
  layoutSlidesForDeckMode,
  type DeckArrangement,
} from "../canvas/deckArrangement";
import { CANVAS_SLIDE_SIZE, type DeckLayoutMode } from "../canvas/deckLayout";
import {
  deckAnchors,
  neighborDeckByAnchor,
  type Direction,
} from "../canvas/deckNeighbors";
import { framesForDeck, framesForSlides, type ViewportFrame } from "../canvas/frames";
import {
  FRAME_FIT_PADDING,
  FRAME_FIT_PADDING_WIDE,
  screenPointToCanvasPoint,
  slideAtScreenPoint,
  viewportForSlideAtScale,
  viewportPreservingSlidePosition,
  viewportTargetForSlideFrame,
  viewportTargetForSlides,
  viewportTargetsForEachSlide,
} from "../canvas/projection";
import {
  insertFrameInRoute,
  removeFrameFromRoute,
  replaceFrameGroupInRoute,
  reseatSlidesForOrder,
  routeIndexAfterRemoval,
  routeSlotsForSlides,
} from "../canvas/slideRoute";

// The authoring chrome, folded out of artifacts the way App.tsx folds the
// drawing surface: the DEV ternary lives OUTSIDE the dynamic import, so a
// production build evaluates it to null and never emits the chunk — the
// palette markup, its stylesheet, and the dev-endpoint clients behind it all
// leave the bundle. Both surfaces exist only where a dev server does: the
// Create surface stamps through /__shuttle/scaffold, the Export palette drives
// the export service. What ships is the viewing app.
const CreateSurface = import.meta.env.DEV
  ? lazy(() =>
      import("../app/CreateSurface").then((module) => ({ default: module.CreateSurface })),
    )
  : null;

const ExportPalette = import.meta.env.DEV
  ? lazy(() =>
      import("../app/ExportPalette").then((module) => ({ default: module.ExportPalette })),
    )
  : null;

export const DEFAULT_OVERVIEW_SCALE = 0.5;
const DEFAULT_CANVAS_DECK_ID = "drawn-overview";
const APP_CHROME_SAFE_AREA = 200;

// Matches AppChrome's search-drawer panelSize (`min(30rem, 60vw)`) at the
// default 16px root, so the canvas viewport never miscalculates the space the
// open drawer actually occupies.
const SEARCH_DRAWER_MAX_WIDTH_PX = 480;
// Below this window width, the drawer's fixed 480px cap would leave less
// canvas than the drawer itself gets — at that point the drawer should read
// as full-bleed rather than side-by-side, so fall back to the whole viewport.
const SEARCH_DRAWER_FULL_BLEED_BREAKPOINT_PX = SEARCH_DRAWER_MAX_WIDTH_PX * 1.5;

function viewportCenter() {
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
}

function viewportSize() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function canvasViewportSize() {
  return {
    width: window.innerWidth,
    height: Math.max(1, window.innerHeight - APP_CHROME_SAFE_AREA),
  };
}

function searchPreviewViewportSize() {
  return {
    width:
      window.innerWidth <= SEARCH_DRAWER_FULL_BLEED_BREAKPOINT_PX
        ? window.innerWidth
        : Math.max(1, window.innerWidth - SEARCH_DRAWER_MAX_WIDTH_PX),
    height: Math.max(1, window.innerHeight - APP_CHROME_SAFE_AREA),
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * Mint a fresh, contentless slide centered on a cursor point (screen px),
 * projected into canvas space by the live viewport. Folded in from
 * `deckLayout.ts` (review C5) — `createSlide` below is its only caller.
 */
export function createSlideAtPoint({
  viewport,
  point,
}: {
  viewport: ViewportState;
  point: Point;
}): { slide: SlideDefinition; viewportTarget: ViewportTarget } {
  const center = screenPointToCanvasPoint({ viewport, point });
  // Slides carry no human-facing name: the id only needs to be unique, and
  // the content is authored later (usually by an agent) directly in code.
  const id = `slide-${crypto.randomUUID()}`;

  return {
    slide: {
      id,
      x: center.x - CANVAS_SLIDE_SIZE.width / 2,
      y: center.y - CANVAS_SLIDE_SIZE.height / 2,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
    },
    viewportTarget: {
      id,
      x: center.x,
      y: center.y,
      scale: 0.9,
    },
  };
}

/**
 * Where a fresh stamp lands (P5a, ratified: no stamp auto-enters anything).
 * Every stamp — new deck or new slide, whatever template — resolves to the
 * same shape: an overview-scale `?slide=` address. That leaves the operator
 * on the canvas scene with the new card promoted to stack lead instead of
 * diving into a fit-scale presentation of it (`?slide=<id>`'s own default),
 * and — since it is the one post-stamp address, full stop — never into the
 * retired `?draw=` route.
 */
export function postStampAddress(stamped: { slideId: string }): string {
  return `?slide=${stamped.slideId}&layout=stack&scale=${DEFAULT_OVERVIEW_SCALE}`;
}

/**
 * The collision a drill-down run creates with the general keymap: Escape
 * already dispatches to `surface.dismiss` and the arrow keys to
 * `nav.left`/`nav.right`/`nav.up`/`nav.down` — none of which know about a
 * run. While a run is active it takes precedence over all five —
 * Escape means "pop out of the run" rather than peeling a surface,
 * left/right walk the corridor instead of the deck
 * cursor or a slide's own route, and up/down are blocked outright: a
 * corridor is a corridor, with no vertical navigation of its own, so they
 * must not leak through to their ordinary meaning (which used to present a
 * foreign deck's slide mid-run — P6 review defect 3, matching the artifact
 * host's always-inert default via the shared `drilldownKeyAction`). X is
 * deliberately NOT here: it opens the export palette everywhere, and a
 * corridor is not a reason to take that away. Every other command
 * dispatches normally; a run does not intercept the whole keymap, just
 * these five collisions. Pulled out as a pure function (rather
 * than inlined per `case`) so the precedence is pinned by a direct test
 * instead of only by exercising the full dispatch switch.
 */
export function drilldownCommandOverride(commandId: CommandId): DrilldownKeyAction | null {
  switch (commandId) {
    case "surface.dismiss":
      return { kind: "exit" };
    case "nav.right":
      return { kind: "walk", delta: 1 };
    case "nav.left":
      return { kind: "walk", delta: -1 };
    case "nav.up":
    case "nav.down":
      return { kind: "block" };
    default:
      return null;
  }
}

/**
 * A diagram drill-down in progress: the bound run being traversed, the
 * current position in it, and the diagram slide to return to when the run
 * ends (forward past the last slide, backward past the first, X, or
 * Escape). Lives on the subject rather than on `DiagramSlide` because the
 * diagram itself unmounts while a run's target slide presents.
 *
 * `returnToPresentation` records whether `returnSlideId` was already being
 * presented when the run started (a click inside an active presentation)
 * versus a click on a small, unpresented canvas card: exiting must land
 * back in whichever scene the run actually started from — re-presenting
 * the diagram in the first case, but clearing `presentedSlideId` in the
 * second, so a card-started run pops out to the card in one Escape instead
 * of leaving the operator in the presentation scene over it (P6 review
 * defect 5).
 */
type DrilldownSubject = {
  runSlideIds: string[];
  index: number;
  returnSlideId: string;
  returnToPresentation: boolean;
};

/** What has focus on the canvas, and in what mode. */
type CanvasSubject = {
  slideId: string;
  sourceDeckId: string;
  frameId?: string;
  routeIndex: number;
  presentedSlideId: string | null;
  hoveredDeckId: string | null;
  drilldown: DrilldownSubject | null;
};

/**
 * `patchSubject`'s reconciliation choke point: a patch that changes
 * `presentedSlideId` without also specifying `drilldown` ends any active
 * run. `[`/`0`/search and every other command that changes or tears down
 * what's presented patch the subject through here, and none of them know
 * about a run, so a run left alive behind a torn-down presentation would
 * outlive it and hijack the next arrow key (P6 review defect 2). The run's
 * own bookkeeping (`presentSlide` followed by a patch that sets `drilldown`
 * to the new step) is exempt because it always carries `drilldown` in its
 * own, later patch — two batched updates land in call order, so the run's
 * patch re-establishes it after this one's `presentedSlideId` change
 * momentarily clears it. Pulled out as a pure function, like
 * `drilldownCommandOverride`, so this reconciliation is pinned by a direct
 * test instead of only by exercising every command that presents or
 * un-presents something.
 */
export function reconcileDrilldownOnPatch(
  patch: Partial<CanvasSubject>,
): Partial<CanvasSubject> {
  const endsRun = "presentedSlideId" in patch && !("drilldown" in patch);

  return endsRun ? { ...patch, drilldown: null } : patch;
}

/**
 * The scene's current address, reported upward on every subject, layout, or
 * viewport change. The host (App) owns turning it into a URL.
 */
export type { CanvasSceneAddress } from "../app/canvasAddress";

type CanvasSceneProps = {
  deck: Deck;
  registeredDecks: Deck[];
  /** Parsed once at boot by the host; the scene applies it after mount. */
  initialAddress: CanvasAddress;
  onAddressChange: (address: CanvasSceneAddress) => void;
};

export function CanvasScene({
  deck: activeDeck,
  registeredDecks,
  initialAddress,
  onAddressChange,
}: CanvasSceneProps) {
  const canvasShellRef = useRef<HTMLElement | null>(null);
  const presentationRootRef = useRef<HTMLElement | null>(null);
  const focusBeforePresentationRef = useRef<HTMLElement | null>(null);
  const presentationOriginSlideIdRef = useRef<string | null>(null);
  const wasPresentationOpenRef = useRef(false);
  const initialLayoutMode: DeckLayoutMode = activeDeck.id === CANVAS_SCENE_ID ? "stack" : "free";
  // The real addressless-boot framing (grid arrangement, fit-all overview) —
  // and an addressed boot's framing — both need a real window size, so both
  // are computed in the deferred boot effect below rather than here; seeding
  // synchronously at mount would compute degenerate values in a 0x0
  // automation mount. This is just the controller's own default until that
  // effect can run.
  const { viewport, actions, setViewportImmediately } = useViewportController();
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
  const initialSubjectFrame =
    activeDeck.id === CANVAS_SCENE_ID
      ? initialFrames.find(
          (frame) =>
            activeDeck.slides.find((slide) => slide.id === frame.slideId)?.deckId ===
            DEFAULT_CANVAS_DECK_ID,
        ) ?? initialFrames[0]
      : initialFrames[0];
  const initialSubjectSlideId = initialSubjectFrame?.slideId ?? activeDeck.slides[0].id;
  const initialSubjectRouteIndex = Math.max(
    0,
    activeDeck.slideRoute.indexOf(initialSubjectSlideId),
  );
  const [slides, setSlides] = useState(activeDeck.slides);
  const [viewportTargets, setViewportTargets] = useState(activeDeck.viewportTargets);
  const [frames, setFrames] = useState(initialFrames);
  const [routeFrameIds, setRouteFrameIds] = useState(() => {
    const routedSlideIds = new Set(activeDeck.slideRoute);

    return initialFrames
      .filter((frame) => routedSlideIds.has(frame.slideId))
      .map((frame) => frame.id);
  });
  const [isChromeVisible, setChromeVisible] = useState(true);
  const surfaces = useSurfaces();
  const { movable: movableChrome, toggleMovable: toggleMovableChrome } = useMovableChrome();
  const { layout: chromeLayout, setLayout: setChromeLayout, resetLayout: resetChromeLayout } =
    useChromeLayout();
  // App applies the persisted theme in its own mount effect, which — since
  // child effects run before parent effects — fires after this scene's first
  // render. Seed from loadTheme() (the same source App reads) rather than
  // currentTheme() (the DOM), which would still read the pre-App default.
  const [theme, setTheme] = useState<ThemePreference>(loadTheme);
  const [motionPref, setMotionPref] = useState<MotionPreference>(storedMotion);
  const toggleMotionPref = useCallback(() => {
    setMotionPref((current) => {
      const next: MotionPreference = current === "reduced" ? "full" : "reduced";
      setStoredMotion(next);
      return next;
    });
  }, []);
  const [searchQuery, setSearchQuery] = useState("");
  const [deckLayoutMode, setDeckLayoutMode] = useState<DeckLayoutMode>(initialLayoutMode);
  // How the collapsed source decks are spread across the canvas (column / row /
  // grid / free). "free" restores the last dragged layout from freeLayoutRef.
  const [deckArrangement, setDeckArrangementState] = useState<DeckArrangement>("column");
  const freeLayoutRef = useRef<Map<string, Point> | null>(null);
  const coupledLayoutFrameRef = useRef<number | null>(null);
  const isSearchOpen = surfaces.active === "search";
  const [exportAvailable, setExportAvailable] = useState(false);
  // The scaffold endpoint decides which N this is: with it, N opens the
  // Create surface and stamps real files; without it (a static build), N
  // keeps minting the ephemeral in-memory slide.
  const [scaffoldAvailable, setScaffoldAvailable] = useState(false);
  const [deleteAvailable, setDeleteAvailable] = useState(false);
  const [createContext, setCreateContext] = useState<CreateContext | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    plan: DeletePlan;
    pending: boolean;
    error: string | null;
  } | null>(null);
  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null);
  // The deck the keyboard is "on" in deck-focus mode (expandedDeckId === null).
  // Seeded to the initial source deck; re-seated by pointer activation and by
  // every setCanvasDeckExpansion, walked spatially by the arrow keys.
  const [focusedDeckId, setFocusedDeckId] = useState<string | null>(() => {
    return (
      activeDeck.slides.find((slide) => slide.id === initialSubjectSlideId)?.deckId ??
      activeDeck.id
    );
  });
  // The deck whose cards are mid settle-animation after an expand/collapse.
  // Cleared when the animation ends (see onDeckSettleEnd).
  const [settlingDeckId, setSettlingDeckId] = useState<string | null>(null);
  const [subject, setSubject] = useState<CanvasSubject>(() => {
    return {
      slideId: initialSubjectSlideId,
      sourceDeckId:
        activeDeck.slides.find((slide) => slide.id === initialSubjectSlideId)?.deckId ??
        activeDeck.id,
      frameId: initialSubjectFrame?.id,
      routeIndex: initialSubjectRouteIndex,
      presentedSlideId: null,
      hoveredDeckId: null,
      drilldown: null,
    };
  });
  const {
    slideId: activeSlideId,
    sourceDeckId: activeSourceDeckId,
    frameId: activeFrameId,
    routeIndex: activeRouteIndex,
    presentedSlideId,
    hoveredDeckId,
    drilldown,
  } = subject;

  useEffect(
    () => () => {
      if (coupledLayoutFrameRef.current !== null) {
        cancelAnimationFrame(coupledLayoutFrameRef.current);
      }
    },
    [],
  );

  // Directional navigation follows the global deck arrangement, not the
  // temporary geometry produced by expanding a deck into a row. Normalize
  // the standard layouts back to collapsed cells; for free layout, restore
  // its remembered positions and collapse the active row before reading each
  // deck's stable top-left anchor.
  const navigationDeckAnchors = useMemo(() => {
    let navigationSlides = slides;

    if (activeDeck.id === CANVAS_SCENE_ID) {
      if (deckArrangement === "free") {
        const snapshot = freeLayoutRef.current;
        navigationSlides = snapshot
          ? slides.map((slide) => {
              const position = snapshot.get(slide.id);
              return position ? { ...slide, x: position.x, y: position.y } : slide;
            })
          : slides;

        if (expandedDeckId) {
          navigationSlides = arrangeDeckGroupAsStack({
            slides: navigationSlides,
            deckId: expandedDeckId,
            leadSlideId: activeSlideId,
          });
        }
      } else {
        navigationSlides = arrangeDecksOnCanvas({
          slides,
          arrangement: deckArrangement,
          leadSlideId: activeSlideId,
        });
      }
    }

    return deckAnchors(navigationSlides);
  }, [
    activeDeck.id,
    activeSlideId,
    deckArrangement,
    expandedDeckId,
    slides,
  ]);

  /**
   * The one write path for the subject atom: what has focus, in what mode.
   * A patch lands atomically, so a compound focus move cannot leave the
   * slide, frame, route index, and presentation mode disagreeing.
   */
  const patchSubject = useCallback((patch: Partial<CanvasSubject>) => {
    setSubject((current) => ({ ...current, ...reconcileDrilldownOnPatch(patch) }));
  }, []);
  // The last cursor position (screen px) — where a newly created slide lands.
  const pointRef = useRef(viewportCenter());
  const hasAppliedInitialAddress = useRef(false);
  // Bumped by the boot effect when it declines to apply the address into a
  // zero-size window, so the sized retry re-runs it.
  const [bootSizeTick, setBootSizeTick] = useState(0);
  const previousOverviewScaleRef = useRef<number | null>(null);
  const persistStatus = useSyncExternalStore(subscribeWriteBackStatus, getWriteBackStatus);
  // deckId -> serialized layout at connect time or last handed to the writer,
  // so an unedited deck never gains a sidecar.
  const lastQueuedLayoutsRef = useRef(new Map<string, string>());
  const persistableDecks = useMemo(
    () => (activeDeck.id === CANVAS_SCENE_ID ? registeredDecks : [activeDeck]),
    [activeDeck, registeredDecks],
  );

  /**
   * The single write-back fan-out: every route commit hands its next route
   * here; each deck whose sidecar projection changed goes to the debounced
   * writer. Frames never change slide identity, so current frames are safe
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

  // Probe the dev server once at mount: served by the app dev server
  // means persistence is on from the first frame; a static build stays
  // view-only. The baseline is the loaded composition, so what is already
  // on the canvas is not an edit and unedited decks never gain sidecars.
  useEffect(() => {
    let cancelled = false;

    // Same one-shot handshake for the scaffold endpoint — it gates whether N
    // opens the Create surface at all. The client is imported dynamically
    // inside the DEV branch so the endpoint path and its client leave the
    // production bundle with the surface they serve.
    if (CreateSurface !== null) {
      void import("../persistence/scaffoldClient").then(({ initScaffold }) =>
        initScaffold().then((enabled) => {
          if (!cancelled) {
            setScaffoldAvailable(enabled);
          }
        }),
      );
      void import("../persistence/deleteClient").then(({ initDelete }) =>
        initDelete().then((enabled) => {
          if (!cancelled) {
            setDeleteAvailable(enabled);
          }
        }),
      );
    }

    void initWriteBack().then((enabled) => {
      if (!enabled || cancelled) {
        return;
      }

      lastQueuedLayoutsRef.current = new Map(
        persistableDecks.map((deck) => [
          deck.id,
          JSON.stringify(serializeDeckLayout({ deck, frames, routeFrameIds })),
        ]),
      );
    });

    return () => {
      cancelled = true;
    };
    // Mount-only: the closure's frames/routeFrameIds are the loaded state,
    // which is exactly what the baseline should capture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Probe the dev export service once: served by the app dev server means the
  // "Export deck…" command is offered; a static build leaves it absent — and
  // with the palette folded out of that build there is nothing to open, so the
  // probe (and its client) never load there either.
  useEffect(() => {
    // `ExportPalette` is null in a folded build, so this returns before the
    // dynamic import — which is why the client is imported here rather than at
    // module scope: a static import would pin the export endpoints into every
    // artifact whether or not the palette that uses them shipped.
    if (ExportPalette === null || typeof fetch !== "function") {
      return;
    }

    let cancelled = false;

    void import("../persistence/exportClient").then(({ fetchExportStatus }) =>
      fetchExportStatus(activeDeck.id).then((status) => {
        if (!cancelled) {
          setExportAvailable(status.available);
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [activeDeck.id]);

  // One truth for "the export drawer can open": the palette shipped in this
  // build AND the service answered. Everything export-facing (command index,
  // rail tab, X) reads this, so no path can summon an empty drawer.
  const exportSurfaceReady = ExportPalette !== null && exportAvailable;
  const paletteCommands = useMemo(
    () => {
      let commands = commandCatalog;

      if (!exportSurfaceReady) {
        commands = commands.filter((command) => command.id !== "surface.export");
      }
      if (!deleteAvailable) {
        commands = commands.filter((command) => command.id !== "content.delete");
      }

      return commands;
    },
    [deleteAvailable, exportSurfaceReady],
  );

  const setPoint = useCallback((point: { x: number; y: number }) => {
    pointRef.current = point;
  }, []);

  const clearSettlingDeck = useCallback((deckId: string) => {
    // Only the deck that finished settling clears the flag, so a settle for a
    // freshly targeted deck cannot be wiped by a stale animation's end event.
    setSettlingDeckId((current) => (current === deckId ? null : current));
  }, []);

  const hoverDeck = useCallback(
    (deckId: string | null) => {
      patchSubject({ hoveredDeckId: deckId });
    },
    [patchSubject],
  );

  const activateDeck = useCallback(
    (deckId: string) => {
      // Pointer activation is the one pointer path that writes sourceDeckId
      // from a deck under the cursor; the keyboard cursor rides along with it.
      setFocusedDeckId(deckId);
      patchSubject({ sourceDeckId: deckId });
    },
    [patchSubject],
  );

  /**
   * The one write path for the layout atom: slides move, and the derived
   * per-slide viewport targets and frame targets are recomputed in the same
   * commit so the trio can never drift. Returns the next slides-by-id index
   * for callers that need to look up a re-seated slide.
   */
  const commitLayout = useCallback((nextSlides: SlideDefinition[]) => {
    const nextSlidesById = new Map(nextSlides.map((slide) => [slide.id, slide]));
    const size = viewportSize();

    setSlides(nextSlides);
    setViewportTargets(viewportTargetsForEachSlide(nextSlides, size));
    setFrames((current) => framesForSlides(current, nextSlidesById, size));

    return nextSlidesById;
  }, []);

  const viewportTargetsById = useMemo(() => {
    return new Map(viewportTargets.map((target) => [target.id, target] satisfies [string, ViewportTarget]));
  }, [viewportTargets]);

  const framesById = useMemo(() => {
    return new Map(frames.map((frame) => [frame.id, frame] satisfies [string, ViewportFrame]));
  }, [frames]);

  const routedSlideIdsByDeck = useMemo(() => {
    const ordered = new Map<string, string[]>();

    for (const frameId of routeFrameIds) {
      const slideId = framesById.get(frameId)?.slideId;
      const deckId = slideId ? slides.find((slide) => slide.id === slideId)?.deckId : undefined;

      if (slideId && deckId) {
        ordered.set(deckId, [...(ordered.get(deckId) ?? []), slideId]);
      }
    }

    return ordered;
  }, [framesById, routeFrameIds, slides]);

  const framedSlideIds = useMemo(() => {
    return Array.from(new Set(frames.map((frame) => frame.slideId)));
  }, [frames]);

  const framesBySlideId = useMemo(() => {
    return new Map(frames.map((frame) => [frame.slideId, frame] satisfies [string, ViewportFrame]));
  }, [frames]);

  const presentedSlide = useMemo(() => {
    return presentedSlideId
      ? slides.find((slide) => slide.id === presentedSlideId)
      : undefined;
  }, [slides, presentedSlideId]);

  useLayoutEffect(() => {
    const isPresentationOpen = presentedSlideId !== null;

    if (isPresentationOpen && !wasPresentationOpenRef.current) {
      const activeElement = document.activeElement;

      focusBeforePresentationRef.current =
        activeElement instanceof HTMLElement &&
        activeElement !== document.body &&
        activeElement !== document.documentElement
          ? activeElement
          : null;
      presentationOriginSlideIdRef.current ??=
        drilldown && !drilldown.returnToPresentation
          ? drilldown.returnSlideId
          : presentedSlideId;
      presentationRootRef.current?.focus({ preventScroll: true });
    } else if (!isPresentationOpen && wasPresentationOpenRef.current) {
      const priorFocus = focusBeforePresentationRef.current;
      const originSlideId = presentationOriginSlideIdRef.current;
      const originSlide = Array.from(
        document.querySelectorAll<HTMLElement>("article[data-slide-id]"),
      ).find((node) => node.dataset.slideId === originSlideId);
      const restoreTarget =
        priorFocus?.isConnected === true
          ? priorFocus
          : originSlide?.isConnected === true
            ? originSlide
            : canvasShellRef.current;

      restoreTarget?.focus({ preventScroll: true });
      // A drill-down started from an SVG hotspot is driven by a native
      // delegated click. Some browsers finish that native gesture by
      // returning focus to the body after React's layout effects. Retry in
      // the next microtask only when focus was lost and no presentation has
      // reopened; ordinary successful restoration is untouched.
      queueMicrotask(() => {
        if (
          restoreTarget?.isConnected &&
          document.activeElement === document.body &&
          presentationRootRef.current === null
        ) {
          restoreTarget.focus({ preventScroll: true });
        }
      });
      focusBeforePresentationRef.current = null;
      presentationOriginSlideIdRef.current = null;
    }

    wasPresentationOpenRef.current = isPresentationOpen;
  }, [drilldown, presentedSlideId]);

  useEffect(() => {
    if (!isSearchOpen) {
      clearSearchHighlights();
      // The drawer unmounts SearchPalette on close, so its own query reset never
      // fires; clear the query here so a reopen never replays a stale filter.
      setSearchQuery("");
      return;
    }

    syncSearchHighlights(activeSlideId, searchQuery);

    return clearSearchHighlights;
  }, [activeSlideId, searchQuery, isSearchOpen, slides]);

  // Stash the pre-search zoom whenever search opens (via the S key OR the tab),
  // so a later zoom-out restores it after a preview has raised the scale.
  useEffect(() => {
    if (isSearchOpen) {
      previousOverviewScaleRef.current = viewport.scale;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSearchOpen]);
  const contextualDeckId = hoveredDeckId ?? activeSourceDeckId;
  const contextualDeck = useMemo(
    () => registeredDecks.find((deck) => deck.id === contextualDeckId),
    [contextualDeckId, registeredDecks],
  );
  const contextualSlides = useMemo(
    () => slides.filter((slide) => (slide.deckId ?? activeDeck.id) === contextualDeckId),
    [activeDeck.id, contextualDeckId, slides],
  );
  const contextualSlideIndex = Math.max(
    0,
    contextualSlides.findIndex((slide) => slide.id === activeSlideId),
  );
  const contextualLayoutMode: DeckLayoutMode = activeDeck.id === CANVAS_SCENE_ID
    ? expandedDeckId === contextualDeckId
      ? "unstacked"
      : "stack"
    : deckLayoutMode;
  const deleteTarget = useMemo<DeleteTarget | null>(() => {
    if (presentedSlideId || drilldown) {
      return null;
    }

    const activeDeleteDeckId = activeDeck.id === CANVAS_SCENE_ID ? activeSourceDeckId : activeDeck.id;
    const activeDeleteDeckSlideCount = slides.filter(
      (slide) => (slide.deckId ?? activeDeck.id) === activeDeleteDeckId,
    ).length;

    if (activeDeck.id === CANVAS_SCENE_ID && expandedDeckId === null) {
      const deckId = focusedDeckId ?? activeSourceDeckId;

      return deckId ? { kind: "deck", deckId } : null;
    }

    if (activeDeleteDeckId && activeDeleteDeckSlideCount <= 1) {
      return { kind: "deck", deckId: activeDeleteDeckId };
    }

    return activeSlideId && activeDeleteDeckId
      ? { kind: "slide", deckId: activeDeleteDeckId, slideId: activeSlideId }
      : null;
  }, [
    activeDeck.id,
    activeSlideId,
    activeSourceDeckId,
    drilldown,
    expandedDeckId,
    focusedDeckId,
    presentedSlideId,
    slides,
  ]);
  const deleteLabel = deleteTarget?.kind === "deck" ? "Delete deck" : "Delete slide";
  const searchSlides = useMemo<SearchItem[]>(() => {
    const sourceDecks = activeDeck.id === CANVAS_SCENE_ID ? registeredDecks : [activeDeck];

    return slides.map((slide) => {
      const sourceDeck = sourceDecks.find((deck) => deck.id === (slide.deckId ?? activeDeck.id));
      const sourceSlides = sourceDeck?.slides ?? slides;
      const sourceIndex = sourceSlides.findIndex((candidate) => candidate.id === slide.id);

      return {
        slideId: slide.id,
        title: slide.id,
        deckId: sourceDeck?.id ?? slide.deckId ?? activeDeck.id,
        deckTitle: sourceDeck?.title ?? activeDeck.title,
        slideIndex: sourceIndex >= 0 ? sourceIndex : 0,
        slideTotal: sourceSlides.length,
        searchableText: [
          extractSearchableText(slide.content),
          slide.searchText,
        ].join(" "),
      };
    });
  }, [activeDeck, registeredDecks, slides]);
  const searchHasMatches = useMemo(
    () => filterGlobalSlides(searchSlides, searchQuery).length > 0,
    [searchQuery, searchSlides],
  );
  const canvasActiveSlideId =
    isSearchOpen && searchQuery.trim() && !searchHasMatches
      ? undefined
      : activeSlideId;

  const layoutModeForSlide = useCallback(
    (slideId: string): DeckLayoutMode => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide?.deckId || activeDeck.id !== CANVAS_SCENE_ID) {
        return deckLayoutMode;
      }

      return expandedDeckId === slide.deckId ? "unstacked" : "stack";
    },
    [activeDeck.id, deckLayoutMode, expandedDeckId, slides],
  );

  const previewSearchSlide = useCallback(
    (slideId: string) => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide) {
        return;
      }

      const size = searchPreviewViewportSize();
      let nextSlides = slides;

      if (activeDeck.id === CANVAS_SCENE_ID && slide.deckId) {
        if (expandedDeckId && expandedDeckId !== slide.deckId) {
          const priorLeadId = slides.find(
            (candidate) => candidate.id === activeSlideId && candidate.deckId === expandedDeckId,
          )?.id;
          nextSlides = arrangeDeckGroupAsStack({
            slides: nextSlides,
            deckId: expandedDeckId,
            leadSlideId: priorLeadId,
          });
        }

        if (expandedDeckId !== slide.deckId) {
          nextSlides = arrangeDeckGroupAsRow({
            slides: nextSlides,
            deckId: slide.deckId,
            orderedSlideIds: routedSlideIdsByDeck.get(slide.deckId),
          });
        }

        setExpandedDeckId(slide.deckId);
      } else if (layoutModeForSlide(slideId) === "stack") {
        nextSlides = layoutSlidesForDeckMode({
          slides,
          mode: "stack",
          isCanvasScene: activeDeck.id === CANVAS_SCENE_ID,
          leadSlideId: slideId,
        });
      }
      const targetSlide = nextSlides.find((candidate) => candidate.id === slideId) ?? slide;
      const frame = framesBySlideId.get(slideId);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      if (nextSlides !== slides) {
        commitLayout(nextSlides);
      }

      patchSubject({
        presentedSlideId: null,
        hoveredDeckId: null,
        slideId,
        sourceDeckId: slide.deckId ?? activeDeck.id,
        frameId: frame?.id,
        ...(routeIndex >= 0 ? { routeIndex } : {}),
      });

      actions.focus(
        viewportTargetForSlideFrame({ slide: targetSlide, viewportSize: size, padding: FRAME_FIT_PADDING_WIDE }),
        size,
      );
    },
    [
      actions,
      activeDeck.id,
      activeSlideId,
      commitLayout,
      expandedDeckId,
      framesBySlideId,
      layoutModeForSlide,
      patchSubject,
      routeFrameIds,
      routedSlideIdsByDeck,
      slides,
    ],
  );

  const updateSearchQuery = useCallback((query: string) => {
    // Clear synchronously so a zero-result edit cannot leave the previous
    // browser highlight painted until another slide preview occurs.
    clearSearchHighlights();
    setSearchQuery(query);
  }, []);

  /**
   * Re-arrange the deck stack around a lead slide and sync slides, viewport
   * targets, and frames to the new arrangement. Returns the rearranged lead
   * slide so callers can reframe the viewport on it.
   */
  const restackAroundSlide = useCallback(
    (leadSlideId: string) => {
      const nextSlides = layoutSlidesForDeckMode({
        slides,
        mode: "stack",
        isCanvasScene: activeDeck.id === CANVAS_SCENE_ID,
        leadSlideId,
      });
      const nextSlidesById = commitLayout(nextSlides);

      return { slide: nextSlidesById.get(leadSlideId), size: viewportSize() };
    },
    [activeDeck.id, commitLayout, slides],
  );

  const setCanvasDeckExpansion = useCallback(
    (
      targetDeckId: string,
      nextExpandedDeckId: string | null,
      opts?: { preserveScale?: boolean; targetSlideIndex?: number },
    ) => {
      if (coupledLayoutFrameRef.current !== null) {
        cancelAnimationFrame(coupledLayoutFrameRef.current);
        coupledLayoutFrameRef.current = null;
      }

      // Rebuild from the arrangement base so any decks pushed aside by a prior
      // expansion return home; then row out the target deck and push its
      // right-hand band neighbours clear so a wide deck never occludes them.
      let baseSlides: SlideDefinition[];
      if (deckArrangement === "free") {
        const snapshot = freeLayoutRef.current;
        baseSlides = snapshot
          ? slides.map((slide) => {
              const position = snapshot.get(slide.id);
              return position ? { ...slide, x: position.x, y: position.y } : slide;
            })
          : slides;
        if (expandedDeckId) {
          baseSlides = arrangeDeckGroupAsStack({ slides: baseSlides, deckId: expandedDeckId });
        }
      } else {
        baseSlides = arrangeDecksOnCanvas({
          slides,
          arrangement: deckArrangement,
          leadSlideId: activeSlideId,
        });
      }

      let nextSlides = baseSlides;

      if (nextExpandedDeckId) {
        nextSlides = arrangeDeckGroupAsRow({
          slides: nextSlides,
          deckId: nextExpandedDeckId,
          orderedSlideIds: routedSlideIdsByDeck.get(nextExpandedDeckId),
        });
        nextSlides = clearRightNeighborsForExpandedDeck(nextSlides, nextExpandedDeckId);
      }

      // Post-arrangement x-order (then y) IS the deck's slide index order. With
      // targetSlideIndex the subject lands on the same-index slide (the vertical
      // hop's index-preserving landing); otherwise on the front slide.
      const targetDeckSlides = nextSlides
        .filter((slide) => slide.deckId === targetDeckId)
        .sort((first, second) => first.x - second.x || first.y - second.y);
      const targetSubjectSlide =
        opts?.targetSlideIndex !== undefined && targetDeckSlides.length > 0
          ? targetDeckSlides[Math.min(opts.targetSlideIndex, targetDeckSlides.length - 1)]
          : targetDeckSlides[0];
      const targetFrame = targetSubjectSlide
        ? framesBySlideId.get(targetSubjectSlide.id)
        : undefined;
      const targetRouteIndex = targetFrame ? routeFrameIds.indexOf(targetFrame.id) : -1;

      const commitExpansionState = () => {
        setExpandedDeckId(nextExpandedDeckId);
        // The keyboard cursor lands on the deck this transition frames, and that
        // deck's cards get a one-shot settle animation on both expand and collapse.
        setFocusedDeckId(targetDeckId);
        setSettlingDeckId(targetDeckId);
        patchSubject({
          presentedSlideId: null,
          sourceDeckId: targetDeckId,
          hoveredDeckId: null,
          ...(targetSubjectSlide
            ? { slideId: targetSubjectSlide.id, frameId: targetFrame?.id }
            : {}),
          ...(targetRouteIndex >= 0 ? { routeIndex: targetRouteIndex } : {}),
        });
      };
      const commitExpansion = () => {
        commitLayout(nextSlides);
        commitExpansionState();
      };
      const aimSize = canvasViewportSize();
      // The cards glide on the layout transition's clock, so the camera must
      // too: on its own shorter ease-in-out it lags the opening row, lets it
      // shoot offscreen, then snaps after it.
      const flyWithLayout = (target: ViewportTarget) => {
        if (reducedMotionActive() || typeof requestAnimationFrame !== "function") {
          commitExpansion();
          actions.focus(target, aimSize, { tempo: GLIDE_TEMPO });
          return;
        }

        // Subject/deck state remains synchronous for keyboard semantics.
        // On the next rAF, the position atom commits and establishes the
        // CSS transition at that paint boundary. Focus queues its t=0
        // callback for the following frame, after the browser has registered
        // the card glide; starting both in the event frame lets the camera
        // paint first and briefly nudges the destination the wrong way.
        commitExpansionState();
        coupledLayoutFrameRef.current = requestAnimationFrame(() => {
          coupledLayoutFrameRef.current = null;
          flushSync(() => commitLayout(nextSlides));
          actions.focus(target, aimSize, { tempo: GLIDE_TEMPO });
        });
      };

      if (opts?.preserveScale) {
        // Follow the path, don't reframe: pan the camera to the landed slide
        // (or the target deck's group centroid when collapsing) at the CURRENT
        // scale, so blob and camera tween together on their shared clock and the
        // arrow hop never jars with a zoom-out.
        const focusSlides =
          nextExpandedDeckId && targetSubjectSlide
            ? [targetSubjectSlide]
            : nextSlides.filter((slide) => slide.deckId === targetDeckId);

        if (focusSlides.length > 0) {
          flyWithLayout({
            ...viewportTargetForSlides({
              slides: focusSlides,
              viewportSize: aimSize,
              id: nextExpandedDeckId ? `${targetDeckId}-hop` : `${targetDeckId}-collapsed`,
              padding: 96,
            }),
            scale: viewport.scale,
          });
        } else {
          commitExpansion();
        }
        return;
      }

      const aimSlides = nextExpandedDeckId
        ? nextSlides.filter((slide) => slide.deckId === nextExpandedDeckId)
        : nextSlides;

      flyWithLayout(
        viewportTargetForSlides({
          slides: aimSlides,
          viewportSize: aimSize,
          id: nextExpandedDeckId ? `${nextExpandedDeckId}-expanded` : "canvas-scene-overview",
          padding: 96,
        }),
      );
    },
    [
      actions,
      activeSlideId,
      commitLayout,
      deckArrangement,
      expandedDeckId,
      framesBySlideId,
      patchSubject,
      routeFrameIds,
      routedSlideIdsByDeck,
      slides,
      viewport.scale,
    ],
  );

  const presentSlide = useCallback(
    (slide: SlideDefinition) => {
      const frame = frames.find((candidate) => candidate.slideId === slide.id);
      const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

      patchSubject({
        slideId: slide.id,
        sourceDeckId: slide.deckId ?? activeDeck.id,
        frameId: frame?.id,
        presentedSlideId: slide.id,
        ...(routeIndex >= 0 ? { routeIndex } : {}),
      });
    },
    [activeDeck.id, frames, patchSubject, routeFrameIds],
  );

  /**
   * Pop a drill-down run back out to the diagram it started from — X,
   * Escape, or either end of the corridor (see `stepDrilldownRun`/
   * `walkDrilldownRun` below). A run started from an active presentation
   * re-presents the diagram through the same `presentSlide` path a run's
   * own slides go through — ordinary presentation, not a bespoke close.
   * A run started from an unpresented canvas card instead clears
   * `presentedSlideId` and lands the subject back on the card: the
   * viewport is already sitting there (whatever framed the click before
   * the run began), so this is bookkeeping, not a camera move (P6 review
   * defect 5 — re-presenting unconditionally took two Escapes to get back
   * to a card-started run's actual origin).
   */
  const exitDrilldownRun = useCallback(() => {
    if (!drilldown) {
      return;
    }

    const returnSlide = slides.find((slide) => slide.id === drilldown.returnSlideId);

    if (!returnSlide) {
      // No presentedSlideId change here for patchSubject's choke point (see
      // its own comment) to auto-clear the run through, so clear it directly.
      patchSubject({ drilldown: null });
      return;
    }

    if (drilldown.returnToPresentation) {
      presentSlide(returnSlide);
      return;
    }

    const frame = frames.find((candidate) => candidate.slideId === returnSlide.id);
    const routeIndex = frame ? routeFrameIds.indexOf(frame.id) : -1;

    patchSubject({
      slideId: returnSlide.id,
      sourceDeckId: returnSlide.deckId ?? activeDeck.id,
      frameId: frame?.id,
      presentedSlideId: null,
      ...(routeIndex >= 0 ? { routeIndex } : {}),
    });
  }, [activeDeck.id, drilldown, frames, patchSubject, presentSlide, routeFrameIds, slides]);

  /** Walk the active run by `delta` (arrow keys, Space, PageUp/PageDown —
   *  whichever host key mapped here). `stepDrilldownRun` reports "exit" for
   *  a step past either end; a run slide id that no longer resolves (e.g. a
   *  deleted slide) exits the same way rather than stranding the corridor. */
  const walkDrilldownRun = useCallback(
    (delta: number) => {
      if (!drilldown) {
        return;
      }

      const step = stepDrilldownRun(drilldown, delta);

      if (step.kind === "exit") {
        exitDrilldownRun();
        return;
      }

      const nextSlide = slides.find(
        (slide) => slide.id === drilldown.runSlideIds[step.index],
      );

      if (!nextSlide) {
        exitDrilldownRun();
        return;
      }

      presentSlide(nextSlide);
      patchSubject({ drilldown: { ...drilldown, index: step.index } });
    },
    [drilldown, exitDrilldownRun, patchSubject, presentSlide, slides],
  );

  /** The `DrilldownContext` channel `DiagramSlide` calls on a bound-element
   *  click: `DiagramSlide` forwards the raw bound ids unresolved (P6 defect
   *  4 — a binding may name a slide in another deck, which its own
   *  deck-local `slides` prop can't see), so resolve them here against this
   *  scene's own slide census — `slides`, the full composed canvas across
   *  every registered deck in the real dev app — dropping whatever doesn't
   *  exist there, then present the run's first survivor. Remembers the
   *  diagram slide currently presented (or active, for a small-card click)
   *  as where a pop-out returns to, and whether it was already being
   *  presented — a card-started run pops back to the card, not into the
   *  presentation scene (P6 defect 5). */
  const beginDrilldownRun = useCallback(
    (runSlideIds: string[]) => {
      const slideIds = new Set(slides.map((slide) => slide.id));
      const resolvedIds = runSlideIds.filter((id) => slideIds.has(id));
      const state = startDrilldownRun(resolvedIds);

      if (!state) {
        return;
      }

      const targetSlide = slides.find((slide) => slide.id === state.runSlideIds[state.index]);

      if (!targetSlide) {
        return;
      }

      const returnToPresentation = presentedSlideId !== null;
      const returnSlideId = presentedSlideId ?? activeSlideId;

      if (!returnToPresentation) {
        // The native diagram hotspot may commit `presentSlide` before the
        // drilldown state in a separate render. Capture the actual canvas
        // origin before either update so exit focus cannot drift to the
        // run's first target.
        presentationOriginSlideIdRef.current = returnSlideId;
      }

      presentSlide(targetSlide);
      patchSubject({ drilldown: { ...state, returnSlideId, returnToPresentation } });
    },
    [activeSlideId, patchSubject, presentSlide, presentedSlideId, slides],
  );

  const drilldownContextValue = useMemo(
    () => ({ startRun: beginDrilldownRun }),
    [beginDrilldownRun],
  );

  const presentSlideFromCanvas = useCallback(
    (slideId: string) => {
      const slide = slides.find((candidate) => candidate.id === slideId);

      if (!slide) {
        return;
      }

      if (
        activeDeck.id === CANVAS_SCENE_ID &&
        slide.deckId &&
        expandedDeckId !== slide.deckId
      ) {
        setCanvasDeckExpansion(slide.deckId, slide.deckId);
        return;
      }

      // Keep the map scale the user chose, but center the viewport behind the
      // presentation scene so dismissing it returns to this card in context.
      setViewportImmediately(
        viewportForSlideAtScale({
          slide,
          scale: viewport.scale,
          viewportSize: viewportSize(),
        }),
      );
      presentSlide(slide);
    },
    [
      activeDeck.id,
      expandedDeckId,
      presentSlide,
      setCanvasDeckExpansion,
      setViewportImmediately,
      slides,
      viewport.scale,
    ],
  );

  const focusAdjacentRouteFrame = useCallback(
    (delta: -1 | 1) => {
      const navigationFrameIds = activeDeck.id === CANVAS_SCENE_ID
        ? routeFrameIds.filter((frameId) => {
            const slideId = framesById.get(frameId)?.slideId;

            return slides.find((slide) => slide.id === slideId)?.deckId === activeSourceDeckId;
          })
        : routeFrameIds;
      const total = navigationFrameIds.length;

      if (total === 0) {
        return;
      }

      const localIndex = activeFrameId ? navigationFrameIds.indexOf(activeFrameId) : -1;
      const nextLocalIndex = (localIndex >= 0 ? localIndex : 0) + delta;

      // At a deck's route end, cross into the spatial neighbor deck in the arrow
      // direction rather than cycling; with no neighbor there, clamp (stay put).
      if (nextLocalIndex < 0 || nextLocalIndex >= total) {
        const neighbor = neighborDeckByAnchor(
          navigationDeckAnchors,
          activeSourceDeckId,
          delta === 1 ? "right" : "left",
        );

        if (!neighbor) {
          return;
        }

        const neighborFrameIds = routeFrameIds.filter(
          (frameId) =>
            slides.find((slide) => slide.id === framesById.get(frameId)?.slideId)?.deckId ===
            neighbor,
        );
        // Enter at the near edge: moving right lands on the neighbor's first
        // slide, moving left on its last.
        const entryFrameId =
          delta === 1 ? neighborFrameIds[0] : neighborFrameIds[neighborFrameIds.length - 1];
        const entrySlideId = entryFrameId ? framesById.get(entryFrameId)?.slideId : undefined;

        if (!entrySlideId) {
          return;
        }

        if (presentedSlideId) {
          const entrySlide = slides.find((slide) => slide.id === entrySlideId);

          if (entrySlide) {
            presentSlide(entrySlide);
          }
          return;
        }

        const destLength = slides.filter((slide) => slide.deckId === neighbor).length;
        setCanvasDeckExpansion(neighbor, neighbor, {
          preserveScale: true,
          targetSlideIndex: delta === 1 ? 0 : Math.max(0, destLength - 1),
        });
        return;
      }

      const nextFrameId = navigationFrameIds[nextLocalIndex];
      const frame = framesById.get(nextFrameId);

      if (!frame) {
        return;
      }

      const frameDeckId = slides.find((slide) => slide.id === frame.slideId)?.deckId;
      const routeIndex = routeFrameIds.indexOf(nextFrameId);

      // A collapsed deck still has a route. The first arrow gesture makes the
      // move legible by expanding that deck and landing on the requested
      // routed slide, rather than silently changing a buried stack lead.
      if (
        activeDeck.id === CANVAS_SCENE_ID &&
        !presentedSlideId &&
        expandedDeckId === null &&
        frameDeckId
      ) {
        setCanvasDeckExpansion(frameDeckId, frameDeckId, {
          preserveScale: true,
          targetSlideIndex: nextLocalIndex,
        });
        return;
      }

      patchSubject({
        routeIndex,
        frameId: frame.id,
        slideId: frame.slideId,
        ...(frameDeckId ? { sourceDeckId: frameDeckId } : {}),
        ...(presentedSlideId ? { presentedSlideId: frame.slideId } : {}),
      });

      if (layoutModeForSlide(frame.slideId) === "stack") {
        const { slide, size } = restackAroundSlide(frame.slideId);

        if (presentedSlideId && slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
              scale: viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus({ ...frame.target, scale: viewport.scale }, viewportSize());
    },
    [
      actions,
      activeDeck.id,
      activeFrameId,
      activeSourceDeckId,
      expandedDeckId,
      framesById,
      layoutModeForSlide,
      navigationDeckAnchors,
      patchSubject,
      presentSlide,
      restackAroundSlide,
      routeFrameIds,
      setCanvasDeckExpansion,
      slides,
      setViewportImmediately,
      presentedSlideId,
      viewport.scale,
    ],
  );

  const focusSlideById = useCallback(
    (slideId: string, scale?: number, focusOptions?: FocusOptions) => {
      const target = viewportTargetsById.get(slideId);

      if (!target) {
        return;
      }

      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;

      patchSubject({
        presentedSlideId: null,
        slideId,
        ...(sourceDeckId ? { sourceDeckId } : {}),
        frameId: undefined,
      });

      if (layoutModeForSlide(slideId) === "stack") {
        const { slide, size } = restackAroundSlide(slideId);

        if (slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
              scale: scale ?? viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus({ ...target, scale: scale ?? target.scale }, viewportSize(), focusOptions);
    },
    [
      actions,
      viewportTargetsById,
      layoutModeForSlide,
      patchSubject,
      restackAroundSlide,
      slides,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const focusFrameById = useCallback(
    (frameId: string, scale?: number, focusOptions?: FocusOptions) => {
      const frame = framesById.get(frameId);

      if (!frame) {
        return;
      }

      const routeIndex = routeFrameIds.indexOf(frameId);

      const sourceDeckId = slides.find((slide) => slide.id === frame.slideId)?.deckId;

      patchSubject({
        presentedSlideId: null,
        slideId: frame.slideId,
        ...(sourceDeckId ? { sourceDeckId } : {}),
        frameId: frame.id,
        ...(routeIndex >= 0 ? { routeIndex } : {}),
      });

      if (layoutModeForSlide(frame.slideId) === "stack") {
        const { slide, size } = restackAroundSlide(frame.slideId);

        if (slide) {
          setViewportImmediately(
            viewportForSlideAtScale({
              slide,
              scale: scale ?? viewport.scale,
              viewportSize: size,
            }),
          );
        }
        return;
      }

      actions.focus(
        {
          ...frame.target,
          scale: scale ?? frame.target.scale,
        },
        viewportSize(),
        focusOptions,
      );
    },
    [
      actions,
      framesById,
      layoutModeForSlide,
      patchSubject,
      restackAroundSlide,
      routeFrameIds,
      slides,
      setViewportImmediately,
      viewport.scale,
    ],
  );

  const createSlide = useCallback(() => {
    const { slide, viewportTarget } = createSlideAtPoint({
      viewport,
      point: pointRef.current,
    });

    setSlides((current) => [...current, slide]);
    setViewportTargets((current) => [...current, viewportTarget]);
    patchSubject({
      presentedSlideId: null,
      slideId: slide.id,
      frameId: undefined,
    });
    setDeckLayoutMode("free");
    actions.focus(viewportTarget, viewportSize());
  }, [actions, patchSubject, viewport]);

  const toggleFrameFocus = useCallback(() => {
    if (presentedSlideId) {
      patchSubject({ presentedSlideId: null });
      return;
    }

    const activeSlide = slides.find((candidate) => candidate.id === activeSlideId);
    const slideUnderPointer = slideAtScreenPoint({
      slides,
      viewport,
      point: pointRef.current,
    });
    // Hover redirects F to a DIFFERENT deck (present its front slide); within the
    // active deck the current-slide rule holds — a stacked deck presents its
    // active slide, an expanded one the slide physically under the pointer.
    const slide =
      hoveredDeckId && hoveredDeckId !== activeSourceDeckId
        ? slides
            .filter((candidate) => candidate.deckId === hoveredDeckId)
            .sort((first, second) => first.x - second.x || first.y - second.y)[0] ??
          slideUnderPointer ??
          activeSlide
        : layoutModeForSlide(activeSlideId) === "stack"
          ? activeSlide
          : slideUnderPointer ?? activeSlide;

    if (!slide) {
      return;
    }

    presentSlide(slide);
  }, [
    activeSlideId,
    activeSourceDeckId,
    hoveredDeckId,
    layoutModeForSlide,
    patchSubject,
    slides,
    presentSlide,
    presentedSlideId,
    viewport,
  ]);

  /**
   * The one reorder path: permute the route, re-seat every routed slide onto
   * the slot matching its new index, recompute targets and frames, and keep
   * the active frame's identity. the viewport never moves on a reorder.
   */
  const applyRouteFrameOrder = useCallback(
    (nextRouteFrameIds: string[]) => {
      if (
        nextRouteFrameIds.length === routeFrameIds.length &&
        nextRouteFrameIds.every((frameId, index) => frameId === routeFrameIds[index])
      ) {
        return;
      }

      const slideIdForFrame = (frameId: string) => framesById.get(frameId)?.slideId;
      const currentSlideOrder = routeFrameIds.flatMap((frameId) => slideIdForFrame(frameId) ?? []);
      const nextSlideOrder = nextRouteFrameIds.flatMap((frameId) => slideIdForFrame(frameId) ?? []);
      const slots = routeSlotsForSlides({ slides, routeSlideIds: currentSlideOrder });
      const nextSlides = reseatSlidesForOrder({ slides, slots, orderedSlideIds: nextSlideOrder });

      commitLayout(nextSlides);
      setRouteFrameIds(nextRouteFrameIds);
      syncDeckLayouts(nextRouteFrameIds);

      const activeStopId =
        activeFrameId && nextRouteFrameIds.includes(activeFrameId)
          ? activeFrameId
          : routeFrameIds[activeRouteIndex];
      const nextActiveIndex = activeStopId ? nextRouteFrameIds.indexOf(activeStopId) : -1;

      if (nextActiveIndex >= 0) {
        patchSubject({ routeIndex: nextActiveIndex });
      }
    },
    [activeFrameId, activeRouteIndex, commitLayout, framesById, patchSubject, routeFrameIds, slides, syncDeckLayouts],
  );

  const applyDeckOrder = useCallback(
    (orderedSlideIds: string[]) => {
      const sourceDeckId = slides.find((slide) => slide.id === orderedSlideIds[0])?.deckId;

      if (sourceDeckId) {
        const currentSlideOrder = routeFrameIds.flatMap((frameId) => {
          const slideId = framesById.get(frameId)?.slideId;

          return slideId && slides.find((slide) => slide.id === slideId)?.deckId === sourceDeckId
            ? [slideId]
            : [];
        });
        const currentGroupFrameIds = currentSlideOrder.flatMap(
          (slideId) => framesBySlideId.get(slideId)?.id ?? [],
        );
        const nextGroupFrameIds = orderedSlideIds.flatMap(
          (slideId) => framesBySlideId.get(slideId)?.id ?? [],
        );
        const slots = routeSlotsForSlides({ slides, routeSlideIds: currentSlideOrder });
        const nextSlides = reseatSlidesForOrder({ slides, slots, orderedSlideIds });
        const nextRoute = replaceFrameGroupInRoute(
          routeFrameIds,
          currentGroupFrameIds,
          nextGroupFrameIds,
        );

        commitLayout(nextSlides);
        setRouteFrameIds(nextRoute);
        syncDeckLayouts(nextRoute);

        if (activeFrameId) {
          patchSubject({ routeIndex: Math.max(0, nextRoute.indexOf(activeFrameId)) });
        }
        return;
      }

      applyRouteFrameOrder(
        orderedSlideIds.flatMap((slideId) => framesBySlideId.get(slideId)?.id ?? []),
      );
    },
    [
      activeFrameId,
      applyRouteFrameOrder,
      commitLayout,
      framesById,
      framesBySlideId,
      routeFrameIds,
      slides,
      syncDeckLayouts,
    ],
  );

  const repositionSlide = useCallback(
    (slideId: string, position: Point) => {
      const movedSlide = slides.find((slide) => slide.id === slideId);

      if (!movedSlide) {
        return;
      }

      const movesCollapsedDeck = Boolean(
        movedSlide.deckId && expandedDeckId !== movedSlide.deckId,
      );
      const dx = position.x - movedSlide.x;
      const dy = position.y - movedSlide.y;
      const nextSlides = slides.map((slide) => {
        if (movesCollapsedDeck && slide.deckId === movedSlide.deckId) {
          return { ...slide, x: slide.x + dx, y: slide.y + dy };
        }

        return slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide;
      });

      commitLayout(nextSlides);
      if (movedSlide.deckId) {
        patchSubject({ sourceDeckId: movedSlide.deckId });
      }
      // Dragging a collapsed deck defines the "free" layout: remember every
      // deck's position and switch the arrangement to free so it persists and
      // is restored when the operator toggles back to it.
      if (movesCollapsedDeck) {
        freeLayoutRef.current = new Map(
          nextSlides.map((slide) => [slide.id, { x: slide.x, y: slide.y }] satisfies [string, Point]),
        );
        setDeckArrangementState("free");
      }
    },
    [commitLayout, expandedDeckId, patchSubject, slides],
  );

  /**
   * Spread the collapsed source decks into one of the whole-canvas arrangements
   * (column / row / grid / free), collapse any expanded deck, and fly the camera
   * to fit the new layout so the operator sees the result. "free" restores the
   * last dragged positions.
   */
  const setDeckArrangement = useCallback(
    (arrangement: DeckArrangement) => {
      if (activeDeck.id !== CANVAS_SCENE_ID) {
        return;
      }
      setDeckArrangementState(arrangement);

      let nextSlides: SlideDefinition[];
      if (arrangement === "free") {
        const snapshot = freeLayoutRef.current;
        nextSlides = snapshot
          ? slides.map((slide) => {
              const position = snapshot.get(slide.id);
              return position ? { ...slide, x: position.x, y: position.y } : slide;
            })
          : slides;
      } else {
        nextSlides = arrangeDecksOnCanvas({ slides, arrangement, leadSlideId: activeSlideId });
      }

      commitLayout(nextSlides);
      setExpandedDeckId(null);
      patchSubject({ presentedSlideId: null });

      const aimSize = canvasViewportSize();
      actions.focus(
        viewportTargetForSlides({
          slides: nextSlides,
          viewportSize: aimSize,
          id: `arrange-${arrangement}`,
          padding: 96,
        }),
        aimSize,
      );
    },
    [actions, activeDeck.id, activeSlideId, commitLayout, patchSubject, slides],
  );

  /**
   * The subject patch for a route losing a stop. When the removed stop was
   * the active one, hand the active frame to the survivor so the readout
   * and the graph highlight agree on the current frame; an emptied route
   * leaves the slide as an unframed subject.
   */
  const subjectAfterRouteRemoval = useCallback(
    (nextRoute: string[], removedIndex: number): Partial<CanvasSubject> => {
      const nextActive = routeIndexAfterRemoval(removedIndex, activeRouteIndex, nextRoute.length);

      if (removedIndex !== activeRouteIndex) {
        return { routeIndex: nextActive };
      }

      const survivingFrame = framesById.get(nextRoute[nextActive] ?? "");

      return {
        routeIndex: nextActive,
        frameId: survivingFrame?.id,
        ...(survivingFrame ? { slideId: survivingFrame.slideId } : {}),
      };
    },
    [activeRouteIndex, framesById],
  );

  /**
   * Break a card out of the chain: it leaves the route and stays where it
   * was dropped while the remaining chain closes ranks onto the leading
   * slots. the viewport never moves.
   */
  const orphanSlide = useCallback(
    (slideId: string, position: Point) => {
      const frameId = framesBySlideId.get(slideId)?.id;

      if (!frameId) {
        return;
      }

      const nextRoute = removeFrameFromRoute(routeFrameIds, frameId);

      if (nextRoute === routeFrameIds) {
        return;
      }

      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;
      const currentOrder = routeFrameIds.flatMap((routedId) => {
        const routedSlideId = framesById.get(routedId)?.slideId;
        const isSameDeck = !sourceDeckId || slides.find(
          (slide) => slide.id === routedSlideId,
        )?.deckId === sourceDeckId;

        return routedSlideId && isSameDeck ? [routedSlideId] : [];
      });
      const slots = routeSlotsForSlides({ slides, routeSlideIds: currentOrder });
      const remainingOrder = currentOrder.filter((routedId) => routedId !== slideId);
      const closed = reseatSlidesForOrder({ slides, slots, orderedSlideIds: remainingOrder });
      const nextSlides = closed.map((slide) =>
        slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide,
      );

      commitLayout(nextSlides);
      setRouteFrameIds(nextRoute);
      syncDeckLayouts(nextRoute);
      patchSubject(subjectAfterRouteRemoval(nextRoute, routeFrameIds.indexOf(frameId)));
    },
    [commitLayout, framesById, framesBySlideId, patchSubject, routeFrameIds, slides, subjectAfterRouteRemoval, syncDeckLayouts],
  );

  /**
   * Splice a framed orphan into the chain where it was dropped: the route
   * gains its frame at the given index and the chain bends through the drop
   * point — nobody re-seats.
   */
  const insertSlide = useCallback(
    (slideId: string, index: number, position: Point) => {
      const frameId = framesBySlideId.get(slideId)?.id;

      if (!frameId) {
        return;
      }

      const sourceDeckId = slides.find((slide) => slide.id === slideId)?.deckId;
      const currentGroupFrameIds = sourceDeckId
        ? routeFrameIds.filter((routedFrameId) => {
            const routedSlideId = framesById.get(routedFrameId)?.slideId;

            return slides.find((slide) => slide.id === routedSlideId)?.deckId === sourceDeckId;
          })
        : routeFrameIds;
      const nextGroupFrameIds = insertFrameInRoute(currentGroupFrameIds, frameId, index);
      const nextRoute = sourceDeckId
        ? replaceFrameGroupInRoute(routeFrameIds, currentGroupFrameIds, nextGroupFrameIds)
        : nextGroupFrameIds;

      if (nextRoute === routeFrameIds) {
        return;
      }

      const nextSlides = slides.map((slide) =>
        slide.id === slideId ? { ...slide, x: position.x, y: position.y } : slide,
      );

      commitLayout(nextSlides);
      setRouteFrameIds(nextRoute);
      syncDeckLayouts(nextRoute);

      const activeInNext = activeFrameId ? nextRoute.indexOf(activeFrameId) : -1;

      if (activeInNext >= 0) {
        patchSubject({ routeIndex: activeInNext });
      } else if (index <= activeRouteIndex) {
        patchSubject({ routeIndex: activeRouteIndex + 1 });
      }
    },
    [
      activeFrameId,
      activeRouteIndex,
      commitLayout,
      framesById,
      framesBySlideId,
      patchSubject,
      routeFrameIds,
      slides,
      syncDeckLayouts,
    ],
  );

  const toggleDeckStack = useCallback(
    () => {
      const size = viewportSize();

      if (activeDeck.id === CANVAS_SCENE_ID) {
        const targetDeckId = contextualDeckId;
        const nextExpandedDeckId = expandedDeckId === targetDeckId ? null : targetDeckId;
        setCanvasDeckExpansion(targetDeckId, nextExpandedDeckId);
        return;
      }

      const nextMode: Exclude<DeckLayoutMode, "free"> =
        deckLayoutMode === "stack" ? "unstacked" : "stack";
      const beforeSlide = slides.find((slide) => slide.id === activeSlideId);
      const nextSlides = layoutSlidesForDeckMode({
        slides,
        mode: nextMode,
        // Only reachable when activeDeck.id !== CANVAS_SCENE_ID (early return
        // above), so this is always the single-deck scene.
        isCanvasScene: false,
        leadSlideId: activeSlideId,
      });
      const afterSlide = commitLayout(nextSlides).get(activeSlideId);

      setDeckLayoutMode(nextMode);
      patchSubject({ presentedSlideId: null });

      if (nextMode === "stack" && afterSlide) {
        setViewportImmediately(
          viewportForSlideAtScale({
            slide: afterSlide,
            scale: viewport.scale,
            viewportSize: size,
          }),
        );
        return;
      }

      setViewportImmediately(
        viewportPreservingSlidePosition({
          beforeSlide,
          afterSlide,
          viewport,
        }),
      );
    },
    [
      activeDeck.id,
      activeSlideId,
      actions,
      commitLayout,
      deckLayoutMode,
      expandedDeckId,
      patchSubject,
      contextualDeckId,
      setCanvasDeckExpansion,
      slides,
      setViewportImmediately,
      viewport,
    ],
  );

  const requestDeleteConfirmation = useCallback(() => {
    if (!deleteAvailable) {
      postNotice("Deletion requires the Shuttle dev server.");
      return;
    }
    if (!deleteTarget) {
      postNotice("Nothing deletable is selected.");
      return;
    }

    surfaces.dismiss();
    void import("../persistence/deleteClient")
      .then(({ requestDeletePlan }) => requestDeletePlan(deleteTarget))
      .then((plan) => setDeleteConfirmation({ plan, pending: false, error: null }))
      .catch((error) => postNotice(errorMessage(error)));
  }, [deleteAvailable, deleteTarget, surfaces.dismiss]);

  const cancelDeleteConfirmation = useCallback(() => {
    setDeleteConfirmation(null);
  }, []);

  const confirmDelete = useCallback(() => {
    if (!deleteConfirmation || deleteConfirmation.pending) {
      return;
    }

    const target = deleteConfirmation.plan.target;
    setDeleteConfirmation((current) =>
      current ? { ...current, pending: true, error: null } : current,
    );

    void import("../persistence/deleteClient")
      .then(({ executeDelete }) => executeDelete(target))
      .then((plan) => {
        window.location.assign(plan.nextAddress);
      })
      .catch((error) => {
        setDeleteConfirmation((current) =>
          current ? { ...current, pending: false, error: errorMessage(error) } : current,
        );
      });
  }, [deleteConfirmation]);

  const dispatchCommand = useCallback(
    (commandId: CommandId) => {
      // A drill-down run wins the X/Escape/arrow collision with their
      // ordinary meanings (export, dismiss, deck nav) — see
      // `drilldownCommandOverride`. Every other command falls through to
      // the switch below unaffected, run or no run.
      if (drilldown) {
        const override = drilldownCommandOverride(commandId);

        if (override?.kind === "exit") {
          exitDrilldownRun();
          return;
        }

        if (override?.kind === "walk") {
          walkDrilldownRun(override.delta);
          return;
        }

        if (override?.kind === "block") {
          return;
        }
      }

      switch (commandId) {
        case "zoom.in":
          previousOverviewScaleRef.current = viewport.scale;
          setViewportImmediately(
            zoomAtPoint(viewport, { point: viewportCenter(), nextScale: computeZoomScale(viewport.scale, "in") }),
          );
          return;
        case "zoom.out":
          if (viewport.scale > (previousOverviewScaleRef.current ?? DEFAULT_OVERVIEW_SCALE)) {
            setViewportImmediately(
              zoomAtPoint(viewport, { point: viewportCenter(), nextScale: previousOverviewScaleRef.current ?? DEFAULT_OVERVIEW_SCALE }),
            );
            return;
          }

          setViewportImmediately(
            zoomAtPoint(viewport, { point: viewportCenter(), nextScale: computeZoomScale(viewport.scale, "out") }),
          );
          return;
        case "canvas.reset": {
          const size = activeDeck.id === CANVAS_SCENE_ID ? canvasViewportSize() : viewportSize();

          if (activeDeck.id === CANVAS_SCENE_ID) {
            // Reset restores the same two independent decisions as a fresh
            // composed-canvas boot: Drawn Overview owns the keyboard subject,
            // while the camera fits the complete canonical two-row grid.
            const resetSlides = arrangeDecksOnCanvas({
              slides,
              arrangement: "grid",
              leadSlideId: initialSubjectSlideId,
              groupOrder: "insertion",
            });
            const sourceDeckId =
              resetSlides.find((slide) => slide.id === initialSubjectSlideId)?.deckId ??
              DEFAULT_CANVAS_DECK_ID;

            commitLayout(resetSlides);
            setDeckArrangementState("grid");
            setExpandedDeckId(null);
            setFocusedDeckId(sourceDeckId);
            patchSubject({
              presentedSlideId: null,
              routeIndex: initialSubjectRouteIndex,
              frameId: initialSubjectFrame?.id,
              slideId: initialSubjectSlideId,
              sourceDeckId,
            });
            actions.focus(
              viewportTargetForSlides({
                slides: resetSlides,
                viewportSize: size,
                id: "canvas-scene-overview",
                padding: 96,
              }),
              size,
            );
            return;
          }

          actions.focus(
            { id: "canvas-origin", x: size.width / 2, y: size.height / 2, scale: 1 },
            size,
          );
          patchSubject({
            presentedSlideId: null,
            routeIndex: 0,
            frameId: initialFrames[0]?.id,
            slideId: initialFrames[0]?.slideId ?? activeDeck.slides[0].id,
          });
          return;
        }
        case "canvas.focus.slide": {
          const size = activeDeck.id === CANVAS_SCENE_ID ? canvasViewportSize() : viewportSize();
          const activeSlide = slides.find((slide) => slide.id === activeSlideId);

          if (!activeSlide) {
            return;
          }

          patchSubject({ presentedSlideId: null });

          if (layoutModeForSlide(activeSlideId) === "stack") {
            const { slide } = restackAroundSlide(activeSlideId);
            const targetSlide = slide ?? activeSlide;

            setViewportImmediately(
              viewportForTarget(
                {
                  ...viewportTargetForSlideFrame({
                    slide: targetSlide,
                    viewportSize: size,
                    padding: FRAME_FIT_PADDING,
                  }),
                  id: `${activeSlideId}-focus`,
                },
                size,
              ),
            );
            return;
          }

          actions.focus(
            {
              ...viewportTargetForSlideFrame({
                slide: activeSlide,
                viewportSize: size,
                padding: FRAME_FIT_PADDING,
              }),
              id: `${activeSlideId}-focus`,
            },
            size,
          );
          return;
        }
        case "chrome.toggle":
          setChromeVisible((current) => !current);
          return;
        case "surface.command":
          surfaces.toggle("command");
          return;
        case "surface.map":
          surfaces.toggle("map");
          return;
        case "surface.settings":
          surfaces.toggle("settings");
          return;
        case "surface.search":
          if (surfaces.active === "search") {
            surfaces.dismiss();
            return;
          }

          previousOverviewScaleRef.current = viewport.scale;
          surfaces.toggle("search");
          patchSubject({ presentedSlideId: null });
          return;
        case "slide.create": {
          if (CreateSurface === null || !scaffoldAvailable) {
            // Static host: today's ephemeral slide, unchanged.
            surfaces.dismiss();
            createSlide();
            return;
          }

          // Target rule: only the hovered deck/slide means "append here".
          // Empty canvas wins over expanded/focused context so `N` can stamp
          // a new deck without forcing the operator to collapse first.
          const targetDeckId =
            hoveredDeckId ??
            (activeDeck.id !== CANVAS_SCENE_ID ? activeSourceDeckId : null);

          setCreateContext({
            deckId: targetDeckId,
            hasDrawing: targetDeckId ? deckHasDrawing(targetDeckId) : false,
          });
          surfaces.toggle("create");
          return;
        }
        case "slide.frame.current":
          toggleFrameFocus();
          return;
        case "content.delete":
          requestDeleteConfirmation();
          return;
        case "deck.expand.toggle": {
          if (activeDeck.id !== CANVAS_SCENE_ID) {
            toggleDeckStack();
            return;
          }

          // Enter must not re-arrange decks behind the presentation overlay.
          if (presentedSlideId) {
            return;
          }

          if (expandedDeckId !== null) {
            // Hover redirects E to the surface under the pointer: hovering a
            // DIFFERENT deck switches to it; hovering this one (or nothing)
            // collapses back to deck-focus mode.
            if (hoveredDeckId && hoveredDeckId !== expandedDeckId) {
              setCanvasDeckExpansion(hoveredDeckId, hoveredDeckId);
              return;
            }
            setCanvasDeckExpansion(expandedDeckId, null);
            return;
          }

          // Deck-focus mode: the hover state redirects the hotkey — expand the
          // hovered deck, else the keyboard cursor's deck, else the active source.
          const target = hoveredDeckId ?? focusedDeckId ?? activeSourceDeckId;

          if (target) {
            setCanvasDeckExpansion(target, target);
          }
          return;
        }
        case "arrange.column":
          setDeckArrangement("column");
          return;
        case "arrange.row":
          setDeckArrangement("row");
          return;
        case "arrange.grid":
          setDeckArrangement("grid");
          return;
        case "arrange.free":
          setDeckArrangement("free");
          return;
        case "surface.export":
          // Dev-only twice over: the palette is folded out of production
          // builds, and even in dev it stays shut until the export service
          // answers the probe. Either way X must never open an empty drawer.
          if (!exportSurfaceReady) {
            return;
          }
          // Export lives on the bottom rail (canvas scene); leave any presentation
          // so the drawer is reachable — X always lands on export.
          surfaces.toggle("export");
          patchSubject({ presentedSlideId: null });
          return;
        case "surface.dismiss":
          // Peel one layer per press: the open surface, then the presentation
          // scene, then (on the canvas scene) an expanded deck back to focus mode.
          // (A drill-down run peels first — see the drilldownCommandOverride
          // guard above this switch, which returns before this case runs.)
          if (deleteConfirmation) {
            setDeleteConfirmation(null);
            return;
          }
          if (surfaces.active) {
            surfaces.dismiss();
            return;
          }
          if (presentedSlideId) {
            patchSubject({ presentedSlideId: null });
            return;
          }
          if (activeDeck.id === CANVAS_SCENE_ID && expandedDeckId !== null) {
            setCanvasDeckExpansion(expandedDeckId, null);
          }
          return;
        case "nav.right":
        case "nav.left": {
          const delta = commandId === "nav.right" ? 1 : -1;

          focusAdjacentRouteFrame(delta);
          return;
        }
        case "nav.up":
        case "nav.down": {
          if (activeDeck.id !== CANVAS_SCENE_ID) {
            return;
          }

          const direction: Direction = commandId === "nav.up" ? "up" : "down";

          // Presentation: cross to the vertical-neighbor deck and present its
          // matching-index slide (positional, non-cyclic — stay if there is none).
          if (presentedSlideId && activeSourceDeckId) {
            const next = neighborDeckByAnchor(
              navigationDeckAnchors,
              activeSourceDeckId,
              direction,
            );

            if (next) {
              const orderedByX = (deckId: string) =>
                slides
                  .filter((slide) => slide.deckId === deckId)
                  .sort((first, second) => first.x - second.x || first.y - second.y);
              const currentIndex = Math.max(
                0,
                orderedByX(activeSourceDeckId).findIndex((slide) => slide.id === activeSlideId),
              );
              const destSlides = orderedByX(next);
              const entrySlide = destSlides[Math.min(currentIndex, destSlides.length - 1)];

              if (entrySlide) {
                presentSlide(entrySlide);
              }
            }
            return;
          }

          // Whether the source is expanded or collapsed, a vertical arrow
          // enters the spatial neighbor as an expanded deck so the indexed
          // slide it selects is visible immediately.
          const sourceDeckId = expandedDeckId ?? activeSourceDeckId;
          const next = neighborDeckByAnchor(navigationDeckAnchors, sourceDeckId, direction);

          if (next) {
            const currentDeckSlides = slides
              .filter((slide) => slide.deckId === sourceDeckId)
              .sort((first, second) => first.x - second.x || first.y - second.y);
            const currentIndex = Math.max(
              0,
              currentDeckSlides.findIndex((slide) => slide.id === activeSlideId),
            );
            const destLength = slides.filter((slide) => slide.deckId === next).length;
            const targetSlideIndex = Math.min(currentIndex, Math.max(0, destLength - 1));

            setCanvasDeckExpansion(next, next, { preserveScale: true, targetSlideIndex });
          }
          return;
        }
        case "chrome.theme.toggle":
          setTheme(toggleTheme());
          return;
      }
    },
    [
      actions,
      activeDeck,
      activeSlideId,
      activeSourceDeckId,
      deleteConfirmation,
      drilldown,
      exitDrilldownRun,
      exportSurfaceReady,
      expandedDeckId,
      focusAdjacentRouteFrame,
      focusedDeckId,
      hoveredDeckId,
      initialFrames,
      initialSubjectFrame,
      initialSubjectRouteIndex,
      initialSubjectSlideId,
      layoutModeForSlide,
      navigationDeckAnchors,
      presentedSlideId,
      presentSlide,
      requestDeleteConfirmation,
      restackAroundSlide,
      scaffoldAvailable,
      setCanvasDeckExpansion,
      setDeckArrangement,
      setViewportImmediately,
      surfaces.active,
      surfaces.dismiss,
      surfaces.toggle,
      walkDrilldownRun,
      patchSubject,
      slides,
      toggleDeckStack,
      toggleFrameFocus,
      viewport,
    ],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      // A drill-down run owns a wider key set than the general canvas keymap
      // binds — Space and PageUp/PageDown/Home/End have no canvas-scene
      // command at all (see commands.ts) — but ONLY while a run is active,
      // so an idle canvas never gains a global Space/PageDown binding (the
      // artifact host binds these unconditionally; matching that here would
      // change unrelated scrolling/paging behavior outside a run). Arrow
      // keys, X, and Escape stay on the general keymap below — they already
      // have canvas-scene meanings, and dispatchCommand branches on an
      // active run for each via `drilldownCommandOverride`, which shares
      // this same `drilldownKeyAction` table so the two paths can't
      // disagree. isTextEntryTarget mirrors the modal's own exemption:
      // typing inside a bound slide's own input/textarea keeps its own
      // arrow/Home/End handling.
      if (drilldown && !isTextEntryTarget(event.target)) {
        switch (event.key) {
          case " ":
          case "PageDown":
          case "PageUp":
          case "Home":
          case "End": {
            const action = drilldownKeyAction(event.key, event.shiftKey);

            event.preventDefault();

            if (action?.kind === "walk") {
              walkDrilldownRun(action.delta);
            }
            return;
          }
        }
      }

      const commandId = commandForKeyboardEvent(event);

      if (!commandId) {
        return;
      }

      event.preventDefault();
      dispatchCommand(commandId);
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dispatchCommand, drilldown, walkDrilldownRun]);

  const handlePaletteCommand = useCallback(
    (commandId: CommandId) => {
      dispatchCommand(commandId);
      surfaces.close("command");
    },
    [dispatchCommand, surfaces.close],
  );

  useEffect(() => {
    if (hasAppliedInitialAddress.current) {
      return;
    }

    // Automation panes can mount the app before the window has laid out;
    // consuming the one-shot at zero size would center the address into a
    // degenerate viewport. Hold the shot until the first real resize.
    if (viewportSize().width <= 1 || viewportSize().height <= 1) {
      const nudge = () => setBootSizeTick((tick) => tick + 1);

      window.addEventListener("resize", nudge, { once: true });
      return () => window.removeEventListener("resize", nudge);
    }

    hasAppliedInitialAddress.current = true;
    const intent = resolveAddressIntent(initialAddress, {
      slides,
      framesById,
      routeFrameIds,
      activeSlideId,
    });
    const isComposedCanvas = activeDeck.id === CANVAS_SCENE_ID;
    let nextSlides = slides;

    function restoreAddressViewMode() {
      if (intent.presentedSlideId) {
        patchSubject({ presentedSlideId: intent.presentedSlideId });
      }
    }

    patchSubject(intent.subjectPatch);
    restoreAddressViewMode();

    // The grid is the canvas scene's arrangement, not just its addressless
    // boot's: every composed-canvas boot lands its collapsed decks on the
    // grid — addressless, a bare `?layout=`, or an addressed slide/frame —
    // and only the ADDRESS then decides where the camera looks (below). A
    // single-deck scene has no whole-canvas arrangement to apply.
    if (isComposedCanvas) {
      nextSlides = arrangeDecksOnCanvas({
        slides: nextSlides,
        arrangement: "grid",
        leadSlideId: intent.subjectPatch.slideId ?? activeSlideId,
      });
    }

    if (intent.deckLayoutMode) {
      const routeSlideIds = routeFrameIds.flatMap(
        (frameId) => framesById.get(frameId)?.slideId ?? [],
      );

      nextSlides = layoutSlidesForDeckMode({
        slides: nextSlides,
        mode: intent.deckLayoutMode,
        isCanvasScene: isComposedCanvas,
        leadSlideId: intent.subjectPatch.slideId,
        orderedSlideIds: routeSlideIds,
      });

      // A deck rows out to the RIGHT of its anchor, further than one grid
      // column is wide, so an addressed unstack has to push its neighbours
      // clear exactly as the interactive expand does — otherwise the deck to
      // the right paints over the very slide the address centered.
      const expandedDeckId =
        intent.deckLayoutMode === "unstacked" ? intent.subjectPatch.sourceDeckId : undefined;

      if (isComposedCanvas && expandedDeckId) {
        nextSlides = clearRightNeighborsForExpandedDeck(nextSlides, expandedDeckId);
      }
    }

    if (nextSlides !== slides) {
      commitLayout(nextSlides);

      if (isComposedCanvas) {
        setDeckArrangementState("grid");
        setExpandedDeckId(
          intent.deckLayoutMode === "unstacked"
            ? intent.subjectPatch.sourceDeckId ?? null
            : null,
        );
      } else if (intent.deckLayoutMode) {
        setDeckLayoutMode(intent.deckLayoutMode);
      }
    }

    const action = intent.viewportAction;

    // Nothing camera-targeting in the address (addressless, a bare
    // `?layout=`, or an unknown/stale id): use the same fit-all overview
    // framing as reset, over however the canvas is now arranged above —
    // count-intelligent rather than a fixed column/row count.
    if (action.kind === "none" && isComposedCanvas) {
      const size = canvasViewportSize();

      setViewportImmediately(
        viewportForTarget(
          viewportTargetForSlides({
            slides: nextSlides,
            viewportSize: size,
            id: "boot-grid-overview",
            padding: 96,
          }),
          size,
        ),
      );
      return;
    }

    if (action.kind === "coordinates") {
      setViewportImmediately({
        x: action.x ?? viewport.x,
        y: action.y ?? viewport.y,
        scale: action.scale ?? viewport.scale,
      });
      return;
    }

    // The arrangement above already moved slides off their pre-effect
    // positions: every focus helper's closure (targets, frames, layout mode)
    // predates that commit, and focusSlideById would restack the stale
    // slides over it. Derive the viewport from nextSlides directly whenever
    // this effect actually changed the layout.
    if (action.kind === "slide" && nextSlides !== slides) {
      const slide = nextSlides.find((candidate) => candidate.id === action.slideId);

      if (slide) {
        const size = viewportSize();
        // The contract centers an addressed slide at fit scale unless the
        // address says otherwise; "stack" keeps the current zoom instead,
        // same rule as the un-rearranged fallback below.
        setViewportImmediately(
          action.scale !== undefined || intent.deckLayoutMode === "stack"
            ? viewportForSlideAtScale({
                slide,
                scale: action.scale ?? viewport.scale,
                viewportSize: size,
              })
            : viewportForTarget(
                {
                  ...viewportTargetForSlideFrame({ slide, viewportSize: size, padding: FRAME_FIT_PADDING }),
                  id: slide.id,
                },
                size,
              ),
        );
        restoreAddressViewMode();
        return;
      }
    }

    // Same rearranged-position problem as the slide branch above, but a
    // frame's own target SCALE (author-declared, or already-committed) is
    // the contract default here, not a freshly fit-computed one — only the
    // CENTER needs to follow the slide to its just-arranged position.
    if (action.kind === "frame" && nextSlides !== slides) {
      const frame = framesById.get(action.frameId);
      const slide = frame ? nextSlides.find((candidate) => candidate.id === frame.slideId) : undefined;

      if (frame && slide) {
        setViewportImmediately(
          viewportForSlideAtScale({
            slide,
            scale: action.scale ?? frame.target.scale,
            viewportSize: viewportSize(),
          }),
        );
        restoreAddressViewMode();
        return;
      }
    }

    if (action.kind === "frame") {
      // Same contract default as slides below: an addressed frame lands at
      // its target's fit scale unless the address says otherwise —
      // focusFrameById's stack path would keep the boot viewport's zoom.
      const frameScale = action.scale ?? framesById.get(action.frameId)?.target.scale;

      focusFrameById(action.frameId, frameScale, { immediate: true });
      restoreAddressViewMode();
      return;
    }

    if (action.kind === "slide") {
      const addressedSlide = slides.find((candidate) => candidate.id === action.slideId);
      // The contract centers an addressed slide at fit scale unless the
      // address says otherwise; focusSlideById's stack path would keep the
      // boot viewport's zoom instead.
      const scale =
        action.scale ??
        (addressedSlide
          ? viewportTargetForSlideFrame({
              slide: addressedSlide,
              viewportSize: viewportSize(),
              padding: FRAME_FIT_PADDING,
            }).scale
          : undefined);

      focusSlideById(action.slideId, scale, { immediate: true });
      restoreAddressViewMode();
    }
  }, [
    activeDeck,
    activeSlideId,
    bootSizeTick,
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

  useEffect(() => {
    onAddressChange({
      presentationId: activeDeck.id,
      slideId: activeSlideId,
      frameId: activeFrameId,
      viewMode: presentedSlideId ? "presentation" : undefined,
      deckLayoutMode: contextualLayoutMode,
      x: viewport.x,
      y: viewport.y,
      scale: viewport.scale,
    });
  }, [
    activeDeck,
    activeFrameId,
    activeSlideId,
    contextualLayoutMode,
    onAddressChange,
    presentedSlideId,
    viewport.scale,
    viewport.x,
    viewport.y,
  ]);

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

  const grid = gridForViewport(viewport);

  return (
    <CommittedDiagramSvgProvider>
      <DrilldownContext.Provider value={drilldownContextValue}>
        <main
          className="app-shell"
          aria-label="Shuttle app"
          style={
            {
              "--canvas-grid-step": `${grid.step}px`,
              "--canvas-grid-x": `${grid.x}px`,
              "--canvas-grid-y": `${grid.y}px`,
            } as CSSProperties
          }
        >
        <Canvas
          ref={canvasShellRef}
          slides={slides}
          viewport={viewport}
          gestureActions={actions}
          activeSlideId={canvasActiveSlideId}
          activeDeckId={activeSourceDeckId}
          framedSlideIds={framedSlideIds}
          deckLayoutMode={deckLayoutMode}
          expandedDeckId={expandedDeckId}
          focusedDeckId={
            activeDeck.id === CANVAS_SCENE_ID && expandedDeckId === null ? focusedDeckId : null
          }
          settlingDeckId={settlingDeckId}
          onDeckSettleEnd={clearSettlingDeck}
          onDeckHover={hoverDeck}
          onDeckActivate={activateDeck}
          onSlideClick={presentSlideFromCanvas}
          onPointerTrack={setPoint}
          frames={frames}
          routeFrameIds={routeFrameIds}
          onDeckReorder={applyDeckOrder}
          onOrphanSlide={orphanSlide}
          onInsertSlide={insertSlide}
          onSlideReposition={repositionSlide}
          isActive={presentedSlideId === null}
        />
        {/* Rails also show when a surface is active, so opening one (e.g. S) while
            chrome is hidden isn't an invisible no-op. */}
        {(isChromeVisible || surfaces.active !== null) && !presentedSlideId ? (
          <AppChrome
            activeSurface={surfaces.active}
            onToggleSurface={surfaces.toggle}
            onDismissSurfaces={surfaces.dismiss}
            zoomPercent={Math.round(viewport.scale * 100)}
            onCommand={dispatchCommand}
            theme={theme}
            arrangement={deckArrangement}
            exportAvailable={exportSurfaceReady}
            movable={movableChrome}
            layout={chromeLayout}
            setLayout={setChromeLayout}
            commandPanel={
              <CommandIndex commands={paletteCommands} onCommand={handlePaletteCommand} />
            }
            settingsPanel={
              <SettingsDrawer
                motion={motionPref}
                onToggleMotion={toggleMotionPref}
                movableChrome={movableChrome}
                onToggleMovableChrome={toggleMovableChrome}
                onResetChrome={resetChromeLayout}
              />
            }
            exportPanel={
              ExportPalette ? (
                <Suspense fallback={null}>
                  <ExportPalette deckId={activeSourceDeckId} />
                </Suspense>
              ) : null
            }
            mapPanel={
              <ReadoutDrawer
                presentationId={activeDeck.id}
                activeDeckId={contextualDeckId}
                activeDeckTitle={contextualDeck?.title ?? activeDeck.title}
                activeDeckSlideIndex={contextualSlideIndex}
                activeDeckSlideTotal={contextualSlides.length}
                isDeckHoverContext={Boolean(hoveredDeckId)}
                activeSlideId={activeSlideId}
                activeFrameId={activeFrameId}
                routeIndex={activeRouteIndex}
                routeTotal={routeFrameIds.length}
                deckLayoutMode={contextualLayoutMode}
                viewport={viewport}
                persistStatus={persistStatus}
                deleteAvailable={deleteAvailable && deleteTarget !== null}
                deleteLabel={deleteLabel}
                onDelete={requestDeleteConfirmation}
              />
            }
            searchPanel={
              <SearchPalette
                isOpen={isSearchOpen}
                slides={searchSlides}
                activeSlideId={activeSlideId}
                onPreview={previewSearchSlide}
                onAccept={() => surfaces.close("search")}
                onQueryChange={updateSearchQuery}
              />
            }
          />
        ) : null}
        {/* The Create surface has no rail tab of its own: it is summoned by N,
            stamps, and the page navigates to what it stamped. */}
        {CreateSurface && surfaces.active === "create" && createContext ? (
          <Suspense fallback={null}>
            <CreateSurface
              context={createContext}
              onDismiss={surfaces.dismiss}
              onCreate={async (submission: CreateSubmission) => {
                const { requestScaffold } = await import("../persistence/scaffoldClient");
                const stamped = await requestScaffold(submission as ScaffoldRequestBody);
                // A full reload boots on the new slide's semantic address — the
                // registry is a build-time glob, so the stamped deck only exists
                // for the app after the module graph reloads.
                window.location.replace(postStampAddress(stamped));
              }}
            />
          </Suspense>
        ) : null}
        {deleteConfirmation ? (
          <DeleteConfirmation
            plan={deleteConfirmation.plan}
            pending={deleteConfirmation.pending}
            error={deleteConfirmation.error}
            onCancel={cancelDeleteConfirmation}
            onConfirm={confirmDelete}
          />
        ) : null}
        <PresentationScene
          ref={presentationRootRef}
          slide={presentedSlide}
          isActive={presentedSlide !== undefined}
        />
        </main>
      </DrilldownContext.Provider>
    </CommittedDiagramSvgProvider>
  );
}
