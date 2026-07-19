import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { CommandIndex } from "../app/CommandIndex";
import {
  extractSearchableText,
  filterGlobalSlides,
  SearchPalette,
  type SearchItem,
} from "../app/SearchPalette";
import { ExportPalette } from "../app/ExportPalette";
import { commandForKeyboardEvent } from "../app/keymap";
import { ReadoutDrawer } from "../app/ReadoutDrawer";
import { BottomRail } from "../app/BottomRail";
import { RightRail } from "../app/RightRail";
import { SettingsDrawer } from "../app/SettingsDrawer";
import { clearSearchHighlights, syncSearchHighlights } from "../app/searchHighlights";
import { commandCatalog, type CommandId } from "../app/commands";
import { loadTheme, toggleTheme, type ThemePreference } from "../app/theme";
import { useSurfaces } from "../app/useSurfaces";
import { reducedMotionActive, setStoredMotion, storedMotion, type MotionPreference } from "../canvas/motion";
import { setStoredAttention, storedAttention, type AttentionPreference } from "../canvas/attention";
import {
  AttentionField,
  type AttentionEvent,
  type AttentionSnapshot,
} from "../canvas/attentionField";
import { fetchExportStatus } from "../persistence/exportClient";
import {
  getWriteBackStatus,
  initWriteBack,
  isWriteBackConnected,
  persistDeckLayout,
  subscribeWriteBackStatus,
} from "../persistence/deckWriteBack";
import { serializeDeckLayout } from "../persistence/layoutSidecar";
import { Canvas } from "../canvas/Canvas";
import type { AttentionWell } from "../canvas/AttentionLayer";
import { tokens } from "../styles/tokens";
import { gridForViewport } from "../canvas/grid";
import { focusViewportTarget, zoomAtPoint, type Point } from "../canvas/viewport";
import {
  computeZoomScale,
  GLIDE_TEMPO,
  useViewportController,
  type FocusOptions,
} from "../canvas/useViewportController";
import type { ViewportTarget } from "../canvas/viewport";
import { PresentationScene } from "./PresentationScene";
import { CANVAS_SCENE_ID } from "../decks/canvasScene";
import type { Deck } from "../decks/types";
import type { SlideDefinition } from "../slides/types";
import {
  parseCanvasAddress,
  type CanvasAddress,
  type CanvasViewMode,
} from "../app/canvasAddress";
import {
  arrangeDeckGroupAsRow,
  arrangeDeckGroupAsStack,
  createSlideAtAttention,
  layoutSlidesForDeckMode,
  type DeckLayoutMode,
} from "../canvas/deckLayout";
import { deckCentroids, neighborDeck, type Direction } from "../canvas/deckNeighbors";
import { framesForDeck, framesForSlides, type ViewportFrame } from "../canvas/frames";
import {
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

const DEFAULT_OVERVIEW_SCALE = 0.5;
const APP_CHROME_SAFE_AREA = 200;
/** Hysteresis margin for the gaze leader — a rival must beat the crown by this. */
const GAZE_HYSTERESIS = 0.08;
/** How often the attention field is sampled into React state. */
const ATTENTION_TICK_MS = 140;
/** Per-deck heatmap delta below which a tick does not re-render (storm guard). */
const ATTENTION_EPSILON = 0.015;
/** Field floor: decks below this are pruned from the metaball wells. */
const WELL_FLOOR = 0.02;
/** Minimum screen radius (px) for a deck-bbox well and a slide-rect well. */
const WELL_MIN_RADIUS = 150;
const SLIDE_WELL_MIN_RADIUS = 120;
/** Well glide time constant: a third of the card-glide duration (fluid trailing). */
const WELL_SMOOTH_TAU = parseFloat(tokens.motion.glideDuration) / 3;

/**
 * Whether a fresh attention snapshot differs from the last committed one enough
 * to warrant a re-render: any deck entering/leaving the field, or any value
 * moving by more than {@link ATTENTION_EPSILON}. Keeps the 140ms ticker from
 * flooding React with sub-perceptual decay updates.
 */
function attentionChanged(previous: AttentionSnapshot, next: AttentionSnapshot): boolean {
  if (previous.size !== next.size) {
    return true;
  }

  for (const [deckId, value] of next) {
    if (Math.abs(value - (previous.get(deckId) ?? 0)) > ATTENTION_EPSILON) {
      return true;
    }
  }

  for (const deckId of previous.keys()) {
    if (!next.has(deckId)) {
      return true;
    }
  }

  return false;
}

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
    width: window.innerWidth <= 720 ? window.innerWidth : Math.max(1, window.innerWidth - 480),
    height: Math.max(1, window.innerHeight - APP_CHROME_SAFE_AREA),
  };
}


/** What has focus on the canvas, and in what mode. */
type CanvasSubject = {
  slideId: string;
  sourceDeckId: string;
  frameId?: string;
  routeIndex: number;
  presentedSlideId: string | null;
  hoveredDeckId: string | null;
};

/**
 * The scene's current address, reported upward on every subject, layout, or
 * viewport change. The host (App) owns turning it into a URL.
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
  const initialLayoutMode: DeckLayoutMode = activeDeck.id === CANVAS_SCENE_ID ? "stack" : "free";
  const initialViewport = useMemo(() => {
    if (activeDeck.id !== CANVAS_SCENE_ID) {
      return undefined;
    }

    const size = canvasViewportSize();

    return focusViewportTarget(
      viewportTargetForSlides({
        slides: activeDeck.slides,
        viewportSize: size,
        id: "canvas-scene-overview",
        padding: 96,
      }),
      size,
    );
  }, [activeDeck]);
  const { viewport, actions, setViewportImmediately } = useViewportController(initialViewport);
  const initialFrames = useMemo(() => framesForDeck(activeDeck), [activeDeck]);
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
  const [attentionPref, setAttentionPref] = useState<AttentionPreference>(storedAttention);
  const [searchQuery, setSearchQuery] = useState("");
  const [deckLayoutMode, setDeckLayoutMode] = useState<DeckLayoutMode>(initialLayoutMode);
  const isSearchOpen = surfaces.active === "search";
  const isExportOpen = surfaces.active === "export";
  const [exportAvailable, setExportAvailable] = useState(false);
  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null);
  // The deck the keyboard is "on" in deck-focus mode (expandedDeckId === null).
  // Seeded to the initial source deck; re-seated by pointer activation and by
  // every setCanvasDeckExpansion, walked spatially by the arrow keys.
  const [focusedDeckId, setFocusedDeckId] = useState<string | null>(() => {
    const initialSlideId = initialFrames[0]?.slideId ?? activeDeck.slides[0].id;

    return (
      activeDeck.slides.find((slide) => slide.id === initialSlideId)?.deckId ?? activeDeck.id
    );
  });
  // The deck whose cards are mid settle-animation after an expand/collapse.
  // Cleared when the animation ends (see onDeckSettleEnd).
  const [settlingDeckId, setSettlingDeckId] = useState<string | null>(null);
  const [subject, setSubject] = useState<CanvasSubject>(() => {
    const initialSlideId = initialFrames[0]?.slideId ?? activeDeck.slides[0].id;

    return {
      slideId: initialSlideId,
      sourceDeckId:
        activeDeck.slides.find((slide) => slide.id === initialSlideId)?.deckId ?? activeDeck.id,
      frameId: initialFrames[0]?.id,
      routeIndex: 0,
      presentedSlideId: null,
      hoveredDeckId: null,
    };
  });
  const {
    slideId: activeSlideId,
    sourceDeckId: activeSourceDeckId,
    frameId: activeFrameId,
    routeIndex: activeRouteIndex,
    presentedSlideId,
    hoveredDeckId,
  } = subject;

  /**
   * The one write path for the subject atom: what has focus, in what mode.
   * A patch lands atomically, so a compound focus move cannot leave the
   * slide, frame, route index, and presentation mode disagreeing.
   */
  const patchSubject = useCallback((patch: Partial<CanvasSubject>) => {
    setSubject((current) => ({ ...current, ...patch }));
  }, []);
  const attentionPointRef = useRef(viewportCenter());
  // The multi-source attention field: keyboard/click spikes and hover sustains
  // decay into a per-deck heatmap. One instance for the scene's lifetime; the
  // model is clock-free, so timestamps come from performance.now() at feed time.
  const attentionFieldRef = useRef(new AttentionField());
  // The deck the pointer is currently sustaining, so hover enter/leave feed the
  // field exactly once per transition (onDeckHover fires on every pointer move).
  const hoveredDeckRef = useRef<string | null>(null);
  const [attentionSnapshot, setAttentionSnapshot] = useState<AttentionSnapshot>(() => new Map());
  const [gazeLeaderDeckId, setGazeLeaderDeckId] = useState<string | null>(null);
  // Optimistic: the GL metaball layer is used until it reports itself unavailable
  // (no WebGL / program failed), which flips this false and keeps the DOM blob.
  const [glAttentionAvailable, setGlAttentionAvailable] = useState(true);
  const handleAttentionUnavailable = useCallback(() => setGlAttentionAvailable(false), []);
  // Smoothed wells from the last sampleWells frame, keyed by deckId, plus the
  // timestamp — so each well eases toward its target and metaball trailing emerges.
  const wellSmoothingRef = useRef<{
    time: number;
    wells: Map<string, { x: number; y: number; radius: number }>;
  }>({ time: 0, wells: new Map() });
  const hasAppliedInitialAddress = useRef(false);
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
  // "Export deck…" command is offered; a static build leaves it absent.
  useEffect(() => {
    if (typeof fetch !== "function") {
      return;
    }

    let cancelled = false;

    void fetchExportStatus(activeDeck.id).then((status) => {
      if (!cancelled) {
        setExportAvailable(status.available);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeDeck.id]);

  const paletteCommands = useMemo(
    () =>
      exportAvailable
        ? commandCatalog
        : commandCatalog.filter((command) => command.id !== "surface.export"),
    [exportAvailable],
  );

  const setAttentionPoint = useCallback((point: { x: number; y: number }) => {
    attentionPointRef.current = point;
  }, []);

  const clearSettlingDeck = useCallback((deckId: string) => {
    // Only the deck that finished settling clears the flag, so a settle for a
    // freshly targeted deck cannot be wiped by a stale animation's end event.
    setSettlingDeckId((current) => (current === deckId ? null : current));
  }, []);

  // One evaluate/leader/commit pass over the field, shared by the decay ticker
  // and every event path. Extracting it lets a fresh spike/sustain/release move
  // the blob the same frame the focus moves, instead of waiting up to a full
  // tick — the interval below is left to drive decay alone.
  const evaluateAttention = useCallback(() => {
    const field = attentionFieldRef.current;
    const now = performance.now();
    const snapshot = field.evaluate(now);

    setGazeLeaderDeckId((current) =>
      field.leader(now, { current, hysteresis: GAZE_HYSTERESIS }),
    );
    setAttentionSnapshot((previous) =>
      attentionChanged(previous, snapshot) ? snapshot : previous,
    );
  }, []);

  // The one write path into the attention field, gated on the A preference: when
  // attention is off the field is never fed (nor read), so nothing to reset. The
  // immediate evaluate makes keyboard/click/hover attention land with no latency.
  const feedAttention = useCallback(
    (event: AttentionEvent) => {
      if (attentionPref !== "on") {
        return;
      }

      attentionFieldRef.current.apply(event);
      evaluateAttention();
    },
    [attentionPref, evaluateAttention],
  );

  const hoverDeck = useCallback(
    (deckId: string | null) => {
      // Sustain on enter, release on leave — one event per hover transition,
      // never once per pointer move. The ref tracks the transition even while
      // attention is off, so re-enabling mid-hover cannot strand a phantom hold.
      if (deckId !== hoveredDeckRef.current) {
        const now = performance.now();

        if (hoveredDeckRef.current) {
          feedAttention({ kind: "release", deckId: hoveredDeckRef.current, at: now });
        }
        if (deckId) {
          feedAttention({ kind: "sustain", deckId, strength: 0.7, at: now });
        }
        hoveredDeckRef.current = deckId;
      }

      patchSubject({ hoveredDeckId: deckId });
    },
    [feedAttention, patchSubject],
  );

  const activateDeck = useCallback(
    (deckId: string) => {
      // Pointer activation is the one pointer path that writes sourceDeckId
      // from a deck under the cursor; the keyboard cursor rides along with it.
      setFocusedDeckId(deckId);
      patchSubject({ sourceDeckId: deckId });
      feedAttention({ kind: "spike", deckId, strength: 1, at: performance.now() });
    },
    [feedAttention, patchSubject],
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

  useEffect(() => {
    if (!isSearchOpen) {
      clearSearchHighlights();
      return;
    }

    syncSearchHighlights(activeSlideId, searchQuery);

    return clearSearchHighlights;
  }, [activeSlideId, searchQuery, isSearchOpen, slides]);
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
        nextSlides = layoutSlidesForDeckMode({ slides, mode: "stack", leadSlideId: slideId });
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
        viewportTargetForSlideFrame({ slide: targetSlide, viewportSize: size, padding: 72 }),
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
      const nextSlides = layoutSlidesForDeckMode({ slides, mode: "stack", leadSlideId });
      const nextSlidesById = commitLayout(nextSlides);

      return { slide: nextSlidesById.get(leadSlideId), size: viewportSize() };
    },
    [commitLayout, slides],
  );

  const setCanvasDeckExpansion = useCallback(
    (
      targetDeckId: string,
      nextExpandedDeckId: string | null,
      opts?: { preserveScale?: boolean; targetSlideIndex?: number },
    ) => {
      let nextSlides = slides;

      if (expandedDeckId) {
        const expandedLeadId = slides.find(
          (slide) => slide.id === activeSlideId && slide.deckId === expandedDeckId,
        )?.id;
        nextSlides = arrangeDeckGroupAsStack({
          slides: nextSlides,
          deckId: expandedDeckId,
          leadSlideId: expandedLeadId,
        });
      }

      if (nextExpandedDeckId) {
        nextSlides = arrangeDeckGroupAsRow({
          slides: nextSlides,
          deckId: nextExpandedDeckId,
          orderedSlideIds: routedSlideIdsByDeck.get(nextExpandedDeckId),
        });
      }

      commitLayout(nextSlides);
      setExpandedDeckId(nextExpandedDeckId);
      // The keyboard cursor lands on the deck this transition frames, and that
      // deck's cards get a one-shot settle animation on both expand and collapse.
      setFocusedDeckId(targetDeckId);
      setSettlingDeckId(targetDeckId);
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

      patchSubject({
        presentedSlideId: null,
        sourceDeckId: targetDeckId,
        hoveredDeckId: null,
        ...(targetSubjectSlide ? { slideId: targetSubjectSlide.id, frameId: targetFrame?.id } : {}),
        ...(targetRouteIndex >= 0 ? { routeIndex: targetRouteIndex } : {}),
      });
      const aimSize = canvasViewportSize();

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
          const target = viewportTargetForSlides({
            slides: focusSlides,
            viewportSize: aimSize,
            id: nextExpandedDeckId ? `${targetDeckId}-hop` : `${targetDeckId}-collapsed`,
            padding: 96,
          });

          // Coupled transition: the camera pan must run the card glide's exact
          // tempo, or the tracked slide's screen path sums two easings → jitter.
          actions.focus({ ...target, scale: viewport.scale }, aimSize, { tempo: GLIDE_TEMPO });
        }
        return;
      }

      const aimSlides = nextExpandedDeckId
        ? nextSlides.filter((slide) => slide.deckId === nextExpandedDeckId)
        : nextSlides;

      actions.focus(
        viewportTargetForSlides({
          slides: aimSlides,
          viewportSize: aimSize,
          id: nextExpandedDeckId ? `${nextExpandedDeckId}-expanded` : "canvas-scene-overview",
          padding: 96,
        }),
        aimSize,
      );
    },
    [
      actions,
      activeSlideId,
      commitLayout,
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
      const normalizedLocalIndex = (
        ((localIndex >= 0 ? localIndex : 0) + delta) % total + total
      ) % total;
      const nextFrameId = navigationFrameIds[normalizedLocalIndex];
      const frame = framesById.get(nextFrameId);

      if (!frame) {
        return;
      }

      const frameDeckId = slides.find((slide) => slide.id === frame.slideId)?.deckId;
      const routeIndex = routeFrameIds.indexOf(nextFrameId);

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
      framesById,
      layoutModeForSlide,
      patchSubject,
      restackAroundSlide,
      routeFrameIds,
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
    const { slide, viewportTarget } = createSlideAtAttention({
      viewport,
      attentionPoint: attentionPointRef.current,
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
      point: attentionPointRef.current,
    });
    const slide = layoutModeForSlide(activeSlideId) === "stack"
      ? activeSlide
      : slideUnderPointer ?? activeSlide;

    if (!slide) {
      return;
    }

    presentSlide(slide);
  }, [
    activeSlideId,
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
    },
    [commitLayout, expandedDeckId, patchSubject, slides],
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

  const dispatchCommand = useCallback(
    (commandId: CommandId) => {
      // A keyboard focus/expansion landing on a deck spikes its attention at
      // full strength — recency then lets a resting pointer reclaim the gaze.
      const spikeDeck = (deckId: string) =>
        feedAttention({ kind: "spike", deckId, strength: 1, at: performance.now() });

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

          actions.focus(
            activeDeck.id === CANVAS_SCENE_ID
              ? viewportTargetForSlides({
                  slides,
                  viewportSize: size,
                  id: "canvas-scene-overview",
                  padding: 96,
                })
              : { id: "canvas-origin", x: size.width / 2, y: size.height / 2, scale: 1 },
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
        case "canvas.overview": {
          const size = activeDeck.id === CANVAS_SCENE_ID ? canvasViewportSize() : viewportSize();

          patchSubject({ presentedSlideId: null });
          actions.focus(
            viewportTargetForSlides({
              slides,
              viewportSize: size,
              id: "deck-overview",
              padding: 96,
            }),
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
        case "surface.readout":
          surfaces.toggle("readout");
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
        case "slide.create":
          surfaces.dismiss();
          createSlide();
          return;
        case "slide.frame.current":
          toggleFrameFocus();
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
            // Slide mode: collapse back to deck-focus mode.
            setCanvasDeckExpansion(expandedDeckId, null);
            spikeDeck(expandedDeckId);
            return;
          }

          // Deck-focus mode: expand the deck the keyboard cursor sits on.
          const target = focusedDeckId ?? activeSourceDeckId;

          if (target) {
            setCanvasDeckExpansion(target, target);
            spikeDeck(target);
          }
          return;
        }
        case "surface.export":
          // Dev-only: absent when the export service did not answer the probe.
          if (!exportAvailable) {
            return;
          }
          surfaces.toggle("export");
          return;
        case "surface.dismiss":
          // Peel one layer per press: the open surface, then the presentation
          // scene, then (on the canvas scene) an expanded deck back to focus mode.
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

          // Canvas deck-focus mode: walk the keyboard cursor between decks —
          // the cue moves, the camera and subject stay put.
          if (
            activeDeck.id === CANVAS_SCENE_ID &&
            !presentedSlideId &&
            expandedDeckId === null
          ) {
            const direction: Direction = delta === 1 ? "right" : "left";
            const next = neighborDeck(
              deckCentroids(slides),
              focusedDeckId ?? activeSourceDeckId,
              direction,
            );

            if (next) {
              setFocusedDeckId(next);
              spikeDeck(next);
            }
            return;
          }

          focusAdjacentRouteFrame(delta);
          return;
        }
        case "nav.up":
        case "nav.down": {
          if (activeDeck.id !== CANVAS_SCENE_ID || presentedSlideId) {
            return;
          }

          const direction: Direction = commandId === "nav.up" ? "up" : "down";

          if (expandedDeckId === null) {
            // Deck-focus mode: move the cue vertically, camera stays.
            const next = neighborDeck(
              deckCentroids(slides),
              focusedDeckId ?? activeSourceDeckId,
              direction,
            );

            if (next) {
              setFocusedDeckId(next);
              spikeDeck(next);
            }
            return;
          }

          // Slide mode: hop to the neighbor deck and expand it in place,
          // preserving zoom (the camera pans along the path, no reframe) and
          // landing on the same slide index in the destination.
          const next = neighborDeck(deckCentroids(slides), expandedDeckId, direction);

          if (next) {
            const currentDeckSlides = slides
              .filter((slide) => slide.deckId === expandedDeckId)
              .sort((first, second) => first.x - second.x || first.y - second.y);
            const currentIndex = Math.max(
              0,
              currentDeckSlides.findIndex((slide) => slide.id === activeSlideId),
            );
            const destLength = slides.filter((slide) => slide.deckId === next).length;
            const targetSlideIndex = Math.min(currentIndex, Math.max(0, destLength - 1));

            setCanvasDeckExpansion(next, next, { preserveScale: true, targetSlideIndex });
            spikeDeck(next);
          }
          return;
        }
        case "chrome.theme.toggle":
          setTheme(toggleTheme());
          return;
        case "chrome.attention.toggle":
          setAttentionPref((current) => {
            const next: AttentionPreference = current === "on" ? "off" : "on";
            setStoredAttention(next);
            return next;
          });
          return;
      }
    },
    [
      actions,
      activeDeck,
      activeSlideId,
      activeSourceDeckId,
      exportAvailable,
      expandedDeckId,
      feedAttention,
      focusAdjacentRouteFrame,
      focusedDeckId,
      initialFrames,
      presentedSlideId,
      setCanvasDeckExpansion,
      surfaces.active,
      surfaces.dismiss,
      surfaces.toggle,
      patchSubject,
      slides,
      toggleDeckStack,
      toggleFrameFocus,
      viewport,
    ],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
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
  }, [dispatchCommand]);

  // The attention ticker: while the A preference is on, sample the field into
  // React state on a coarse clock. The leader (with hysteresis) retargets the
  // gaze blob; the snapshot feeds the per-deck heatmap. The change guard keeps
  // sub-perceptual decay from re-rendering the canvas every 140ms. When off,
  // the state is cleared once so the heatmap glows fade out via their transition.
  useEffect(() => {
    if (attentionPref !== "on") {
      // Drop the field so a hover that was sustaining when attention went off
      // (its release is gated out) can't resurface as a stale glow on re-enable.
      attentionFieldRef.current = new AttentionField();
      hoveredDeckRef.current = null;
      setAttentionSnapshot((current) => (current.size > 0 ? new Map() : current));
      setGazeLeaderDeckId(null);
      return;
    }

    const interval = window.setInterval(evaluateAttention, ATTENTION_TICK_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, [attentionPref, evaluateAttention]);

  // The blob's target deck. In deck-focus mode it follows the field leader and
  // falls back (leader null ⇒ undefined) to Canvas's own focusedDeckId derivation
  // — the exact old behavior when the field is empty. In slide mode it stays on
  // the expanded deck's active slide (Canvas's fallback) unless a DIFFERENT deck
  // leads the field, which pulls the gaze there until the field decays back.
  const gazeDeckId = useMemo<string | undefined>(() => {
    if (attentionPref !== "on") {
      return undefined;
    }

    if (expandedDeckId) {
      return gazeLeaderDeckId && gazeLeaderDeckId !== expandedDeckId
        ? gazeLeaderDeckId
        : undefined;
    }

    return gazeLeaderDeckId ?? undefined;
  }, [attentionPref, expandedDeckId, gazeLeaderDeckId]);

  const glAttentionActive =
    attentionPref === "on" && glAttentionAvailable && !reducedMotionActive();

  /**
   * The metaball layer's per-frame well sampler. It evaluates the LIVE decaying
   * field (not the throttled React snapshot) so the shader renders exactly what
   * the field holds this instant. Each deck ≥ WELL_FLOOR becomes a well at its
   * slide-bbox center projected to screen (world × scale + viewport offset), radius
   * = max(bbox half-diagonal × scale, floor); in slide mode the expanded deck uses
   * its active slide's rect (tighter). The 8 strongest survive, then each well's
   * position/radius glides toward its target (τ = glide/3) so travel stretches the
   * blob; strength is left raw (the field already decays).
   */
  const sampleWells = useCallback(
    (now: number): AttentionWell[] => {
      const snapshot = attentionFieldRef.current.evaluate(now);
      const state = wellSmoothingRef.current;

      if (snapshot.size === 0) {
        state.wells.clear();
        state.time = now;
        return [];
      }

      const { scale, x: ox, y: oy } = viewport;
      const deckBoundingBox = (deckId: string) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        let found = false;

        for (const slide of slides) {
          if (slide.deckId !== deckId) {
            continue;
          }
          found = true;
          minX = Math.min(minX, slide.x);
          minY = Math.min(minY, slide.y);
          maxX = Math.max(maxX, slide.x + slide.width);
          maxY = Math.max(maxY, slide.y + slide.height);
        }

        return found ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null;
      };

      type Target = { deckId: string; x: number; y: number; radius: number; strength: number };
      const targets: Target[] = [];

      for (const [deckId, value] of snapshot) {
        if (value < WELL_FLOOR) {
          continue;
        }

        let rect: { x: number; y: number; width: number; height: number } | null = null;
        let floor = WELL_MIN_RADIUS;

        if (expandedDeckId && deckId === expandedDeckId) {
          // Slide mode: tighten the expanded deck's well onto the active slide.
          const slide = slides.find((candidate) => candidate.id === activeSlideId);
          if (slide && slide.deckId === deckId) {
            rect = { x: slide.x, y: slide.y, width: slide.width, height: slide.height };
            floor = SLIDE_WELL_MIN_RADIUS;
          }
        }
        if (!rect) {
          rect = deckBoundingBox(deckId);
        }
        if (!rect) {
          continue;
        }

        const halfDiag = 0.5 * Math.hypot(rect.width, rect.height);
        targets.push({
          deckId,
          x: (rect.x + rect.width / 2) * scale + ox,
          y: (rect.y + rect.height / 2) * scale + oy,
          radius: Math.max(halfDiag * scale, floor),
          strength: value,
        });
      }

      // Cap at the 8 strongest (the shader carries eight wells).
      targets.sort((a, b) => b.strength - a.strength);
      const capped = targets.slice(0, 8);

      // Exponentially smooth each well toward its target; new wells snap in.
      const dt = state.time > 0 ? Math.max(0, now - state.time) : 0;
      state.time = now;
      const factor = dt > 0 ? 1 - Math.exp(-dt / WELL_SMOOTH_TAU) : 1;
      const nextWells = new Map<string, { x: number; y: number; radius: number }>();
      const out: AttentionWell[] = [];

      for (const target of capped) {
        const prev = state.wells.get(target.deckId);
        const smoothed = prev
          ? {
              x: prev.x + (target.x - prev.x) * factor,
              y: prev.y + (target.y - prev.y) * factor,
              radius: prev.radius + (target.radius - prev.radius) * factor,
            }
          : { x: target.x, y: target.y, radius: target.radius };
        nextWells.set(target.deckId, smoothed);
        out.push({ ...smoothed, strength: target.strength });
      }

      state.wells = nextWells;
      return out;
    },
    [activeSlideId, expandedDeckId, slides, viewport],
  );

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

    hasAppliedInitialAddress.current = true;
    const address = initialAddress;
    const addressedFrame = address.frameId ? framesById.get(address.frameId) : undefined;
    const nextActiveSlideId = addressedFrame?.slideId ?? address.slideId;
    const nextPresentedSlideId =
      address.viewMode === "presentation"
        ? nextActiveSlideId ?? activeSlideId
        : undefined;
    const nextRouteIndex = address.frameId ? routeFrameIds.indexOf(address.frameId) : -1;
    const size = viewportSize();
    let nextSlides = slides;

    const addressedSlideDeckId = nextActiveSlideId
      ? slides.find((slide) => slide.id === nextActiveSlideId)?.deckId
      : undefined;

    function restoreAddressViewMode() {
      if (nextPresentedSlideId) {
        patchSubject({ presentedSlideId: nextPresentedSlideId });
      }
    }

    patchSubject({
      ...(nextActiveSlideId ? { slideId: nextActiveSlideId } : {}),
      ...(addressedSlideDeckId ? { sourceDeckId: addressedSlideDeckId } : {}),
      ...(addressedFrame ? { frameId: addressedFrame.id } : {}),
      ...(nextRouteIndex >= 0 ? { routeIndex: nextRouteIndex } : {}),
    });

    restoreAddressViewMode();

    if (address.deckLayoutMode) {
      const routeSlideIds = routeFrameIds.flatMap(
        (frameId) => framesById.get(frameId)?.slideId ?? [],
      );

      nextSlides = layoutSlidesForDeckMode({
        slides,
        mode: address.deckLayoutMode,
        leadSlideId: nextActiveSlideId,
        orderedSlideIds: routeSlideIds,
      });

      commitLayout(nextSlides);
      if (activeDeck.id === CANVAS_SCENE_ID) {
        setExpandedDeckId(
          address.deckLayoutMode === "unstacked" ? addressedSlideDeckId ?? null : null,
        );
      } else {
        setDeckLayoutMode(address.deckLayoutMode);
      }
    }

    if (address.x !== undefined || address.y !== undefined) {
      setViewportImmediately({
        x: address.x ?? viewport.x,
        y: address.y ?? viewport.y,
        scale: address.scale ?? viewport.scale,
      });
      return;
    }

    if (address.deckLayoutMode === "stack" && nextActiveSlideId) {
      const slide = nextSlides.find((candidate) => candidate.id === nextActiveSlideId);

      if (slide) {
        setViewportImmediately(
          viewportForSlideAtScale({
            slide,
            scale: address.scale ?? viewport.scale,
            viewportSize: size,
          }),
        );
        return;
      }
    }

    if (address.frameId) {
      focusFrameById(address.frameId, address.scale, { immediate: true });
      restoreAddressViewMode();
      return;
    }

    if (address.slideId) {
      focusSlideById(address.slideId, address.scale, { immediate: true });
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

  useEffect(() => {
    onAddressChange({
      presentationId: activeDeck.id,
      deckId: activeSourceDeckId,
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
    activeSourceDeckId,
    activeFrameId,
    activeSlideId,
    contextualLayoutMode,
    onAddressChange,
    presentedSlideId,
    viewport.scale,
    viewport.x,
    viewport.y,
  ]);

  const grid = gridForViewport(viewport);

  return (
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
        gazeDeckId={gazeDeckId}
        attention={attentionPref === "on" ? attentionSnapshot : undefined}
        sampleWells={sampleWells}
        glAttention={glAttentionActive}
        theme={theme}
        onAttentionUnavailable={handleAttentionUnavailable}
        settlingDeckId={settlingDeckId}
        onDeckSettleEnd={clearSettlingDeck}
        onDeckHover={hoverDeck}
        onDeckActivate={activateDeck}
        onSlideClick={presentSlideFromCanvas}
        onAttentionPointChange={setAttentionPoint}
        attentionEnabled={attentionPref === "on"}
        frames={frames}
        routeFrameIds={routeFrameIds}
        onDeckReorder={applyDeckOrder}
        onOrphanSlide={orphanSlide}
        onInsertSlide={insertSlide}
        onSlideReposition={repositionSlide}
      />
      {isChromeVisible && !presentedSlideId ? (
        <>
          <BottomRail
            activeSurface={surfaces.active}
            onToggleSurface={surfaces.toggle}
            zoomPercent={Math.round(viewport.scale * 100)}
            onCommand={dispatchCommand}
            theme={theme}
            commandPanel={
              <CommandIndex commands={paletteCommands} onCommand={handlePaletteCommand} />
            }
            settingsPanel={
              <SettingsDrawer
                theme={theme}
                motion={motionPref}
                attention={attentionPref}
                onCommand={dispatchCommand}
                onToggleMotion={toggleMotionPref}
              />
            }
          />
          <RightRail
            activeSurface={surfaces.active}
            onToggleSurface={surfaces.toggle}
            readoutPanel={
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
              />
            }
          />
        </>
      ) : null}
      <SearchPalette
        isOpen={isSearchOpen}
        slides={searchSlides}
        activeSlideId={activeSlideId}
        onPreview={previewSearchSlide}
        onAccept={() => surfaces.close("search")}
        onQueryChange={updateSearchQuery}
      />
      {isExportOpen ? (
        <ExportPalette
          deckId={activeSourceDeckId}
          onDismiss={() => surfaces.close("export")}
        />
      ) : null}
      <PresentationScene slide={presentedSlide} />
    </main>
  );
}
