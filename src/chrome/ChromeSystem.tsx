import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type PointerEventHandler,
  type ReactNode,
} from "react";
import "./ChromeSystem.css";

/**
 * ChromeSystem — a small, reusable set of chrome primitives for the bench.
 *
 * A RAIL pins tabs to one EDGE. A TAB is a fixed-thickness lip wearing the
 * chrome skin; it can be the lip of an openable SHELF, a host for inline
 * controls, or a plain action. Rails come in two MODES: a border-merged `bank`
 * and a ride-along `strip`.
 *
 * Cohesion contracts (see ChromeSystem.css for the visual side):
 *   • A tab's thickness is always the token — content never resizes the box.
 *   • `edge` is a free parameter; `mode` is orthogonal to it.
 *   • A rail renders an ordered set, so future reordering / edge-snapping is a
 *     data concern, not a markup rewrite.
 *   • Shelf content never paints outside its panel, and a panel never exceeds
 *     the chrome scope — past that, content scrolls (the tokened thin bar).
 *     Content must render sanely in both drawer geometries (wide-shallow on
 *     top/bottom, narrow-tall on the sides), branching on the rail's
 *     `data-edge`; an item whose content truly can't reflow declares
 *     `allowedEdges` and the drag refuses the rest.
 *
 * Every dimension and motion is a CSS custom property, so a consumer tunes the
 * whole system live by setting the token contract on an ancestor scope.
 */

export type ChromeEdge = "top" | "bottom" | "left" | "right";
export type ChromeRailMode = "bank" | "strip";

/* ── Hotkeys: a first-class part of the system. A SCOPE owns one capture-phase
      window keydown listener and a registry of key → handler; any shelf, tab, or
      control under it binds a key that fires when the scope has focus. The scope's
      `isActive` gate is the consumer's (the bench passes pointer-over-pane, so two
      panes never both answer one press), and the scope fences a handled key from
      the host app's own keymap. Modifier chords and text-entry targets always pass
      through untouched. ──────────────────────────────────────────────────────── */

/** Duplicated from src/app/keymap.ts: plain-letter hotkeys must not fire while a
 *  field is being typed in. Local so the system carries no bench dependency. */
function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

/** The JS half of the reduced-motion seam: the CSS side (the @media block in
 *  ChromeSystem.css) kills the slide animations; this collapses the matching
 *  close-linger timers so a closed drawer unmounts synchronously too. */
function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type ChromeHotkeyRegistry = {
  register: (key: string, handler: () => void) => () => void;
};

const ChromeHotkeyContext = createContext<ChromeHotkeyRegistry | null>(null);

/** Wrap a chrome scope so the tabs under it can bind hotkeys. `isActive` is read
 *  at keydown time (not reactive) — return true when this scope has focus.
 *  `onDismiss` handles Escape and returns whether it consumed the key, so the
 *  scope only fences Escape when there was actually something to dismiss. */
export function ChromeHotkeyScope({
  isActive,
  onDismiss,
  children,
}: {
  isActive: () => boolean;
  onDismiss?: () => boolean;
  children: ReactNode;
}) {
  const handlers = useRef(new Map<string, Set<() => void>>());
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const registry = useRef<ChromeHotkeyRegistry>({
    register: (key, handler) => {
      const k = key.toLowerCase();
      let set = handlers.current.get(k);
      if (!set) {
        set = new Set();
        handlers.current.set(k, set);
      }
      set.add(handler);
      return () => {
        set.delete(handler);
        if (set.size === 0) {
          handlers.current.delete(k);
        }
      };
    },
  }).current;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === "Escape") {
        if (isActiveRef.current() && onDismissRef.current?.()) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTextEntryTarget(event.target)) {
        return;
      }
      const set = handlers.current.get(event.key.toLowerCase());
      if (!set || set.size === 0 || !isActiveRef.current()) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      set.forEach((handler) => handler());
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return <ChromeHotkeyContext.Provider value={registry}>{children}</ChromeHotkeyContext.Provider>;
}

/** Bind `key` to `handler` within the nearest ChromeHotkeyScope. No-ops outside a
 *  scope, so a tab that declares a hotkey is safe to render anywhere. */
export function useChromeHotkey(key: string | undefined, handler: () => void) {
  const registry = useContext(ChromeHotkeyContext);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    if (!registry || !key) {
      return;
    }
    return registry.register(key, () => handlerRef.current());
  }, [registry, key]);
}

/** Declarative form of useChromeHotkey, for binding keys from inside a list/JSX
 *  (e.g. a segmented control's per-option keys). Renders nothing. */
export function ChromeHotkey({ hotkey, onFire }: { hotkey: string; onFire: () => void }) {
  useChromeHotkey(hotkey, onFire);
  return null;
}

/** Underline a hotkey's letter in a text label (its mnemonic) when the label
 *  contains it — so assigning a hotkey also lights up the tab that shows it. */
function mnemonicForHotkey(label: string, hotkey?: string): number | undefined {
  if (!hotkey || hotkey.length !== 1) {
    return undefined;
  }
  const index = label.toLowerCase().indexOf(hotkey.toLowerCase());
  return index >= 0 ? index : undefined;
}

/**
 * The drag AFFORDANCE: a hover-revealed dot-matrix nub at a tab's along-edge
 * leading end, spanning the full thickness. It is the visible nod that tabs are
 * draggable — nothing more. The system owns the grip's LOOK (dots, placement,
 * the `--chr-grip-size` token); it stays agnostic about what a drag DOES, which
 * the consumer wires through `onPointerDown`. Absolutely positioned so it can
 * never inflate the tab's token thickness (the cohesion contract), and it
 * swallows its own click so grabbing it never toggles the tab it rides.
 */
function ChromeGrip({
  edge,
  onPointerDown,
}: {
  edge: ChromeEdge;
  onPointerDown: PointerEventHandler;
}) {
  return (
    <span
      className="chr-grip"
      data-edge={edge}
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

/** A text label with one mnemonic letter underlined in accent. */
function TabLabel({ label, mnemonicIndex }: { label: string; mnemonicIndex?: number }) {
  if (mnemonicIndex === undefined) {
    return <>{label}</>;
  }
  return (
    <>
      {label.slice(0, mnemonicIndex)}
      <span className="chr-tab-mnemonic">{label.slice(mnemonicIndex, mnemonicIndex + 1)}</span>
      {label.slice(mnemonicIndex + 1)}
    </>
  );
}

type ChromeTabProps = {
  edge: ChromeEdge;
  /** Accessible name; used as the visible text unless `icon` is given. */
  label: string;
  /** Icon content; rendered in place of the text label. */
  icon?: ReactNode;
  /** Content-scale for the icon — the tab box stays token-thick regardless. */
  iconScale?: number;
  /** Mnemonic underline index for a text label. */
  mnemonicIndex?: number;
  /** Set for a shelf lip: reflects whether its drawer is open. */
  isOpen?: boolean;
  /** Set for an action tab: reflects a pressed / selected state. */
  active?: boolean;
  onToggle?: () => void;
  /** id of the panel a shelf lip controls (drives aria-expanded/-controls). */
  controlsId?: string;
  /** Render as an inert placeholder reserving the lip's slot in a bank. */
  spacer?: boolean;
  /** Stamp the tab `data-chrome-item` so a drag controller can measure it per
   *  item; the value is the layout's item id. Never set on a spacer. */
  itemId?: string;
  /** Dim the tab as the live drag source (`data-dragging`). */
  dragging?: boolean;
  /** When set, the tab grows a drag grip whose pointer-down runs this handler
   *  (drag policy is the consumer's — the system only draws the grip). */
  onGripPointerDown?: PointerEventHandler;
};

/** The atom: a fixed-thickness lip. Content sizes within a box the token owns. */
export function ChromeTab({
  edge,
  label,
  icon,
  iconScale,
  mnemonicIndex,
  isOpen,
  active,
  onToggle,
  controlsId,
  spacer,
  itemId,
  dragging,
  onGripPointerDown,
}: ChromeTabProps) {
  const isIcon = icon !== undefined;
  const style =
    iconScale && iconScale !== 1 ? ({ "--chr-icon-scale": String(iconScale) } as CSSProperties) : undefined;
  const inner = isIcon ? (
    <span className="chr-tab-icon">{icon}</span>
  ) : (
    <TabLabel label={label} mnemonicIndex={mnemonicIndex} />
  );

  if (spacer) {
    return (
      <span
        className="chr-tab chr-tab-spacer"
        data-edge={edge}
        data-icon={isIcon ? "true" : undefined}
        aria-hidden="true"
        style={style}
      >
        {inner}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="chr-tab"
      data-edge={edge}
      data-icon={isIcon ? "true" : undefined}
      data-chrome-item={itemId}
      data-dragging={dragging ? "true" : undefined}
      aria-label={isIcon ? label : undefined}
      aria-expanded={controlsId ? Boolean(isOpen) : undefined}
      aria-controls={controlsId}
      aria-pressed={active}
      data-active={active ? "true" : undefined}
      onClick={onToggle}
      style={style}
    >
      {onGripPointerDown ? <ChromeGrip edge={edge} onPointerDown={onGripPointerDown} /> : null}
      {inner}
    </button>
  );
}

/** A static tab: the same skin & thickness, hosting inline controls (e.g. a
 *  segmented set) that lay out along the edge. Never opens. An optional
 *  className lets a consumer add content layout or positioning (e.g. floating
 *  the tab to the far end of a bank) without leaving the primitive. */
export function ChromeControlTab({
  edge,
  label,
  className,
  children,
  itemId,
  dragging,
  onGripPointerDown,
}: {
  edge: ChromeEdge;
  label: string;
  className?: string;
  children: ReactNode;
  /** Stamp the tab `data-chrome-item` for per-item drag measurement. */
  itemId?: string;
  /** Dim the tab as the live drag source (`data-dragging`). */
  dragging?: boolean;
  /** When set, the tab grows a drag grip whose pointer-down runs this handler. */
  onGripPointerDown?: PointerEventHandler;
}) {
  return (
    <div
      className={className ? `chr-tab ${className}` : "chr-tab"}
      data-static="true"
      data-edge={edge}
      data-chrome-item={itemId}
      data-dragging={dragging ? "true" : undefined}
      role="group"
      aria-label={label}
    >
      {onGripPointerDown ? <ChromeGrip edge={edge} onPointerDown={onGripPointerDown} /> : null}
      {children}
    </div>
  );
}

/** A shelf's PREFERRED panel size (CSS lengths). Optional per item — content
 *  sizing is the default — and always subordinate to the containment floor:
 *  the panel clamps still win, so a generous preference degrades to scroll,
 *  never to painting outside the scope. A BANK shelf (ChromeShelf) applies it
 *  to the panel directly; a STRIP shelf (ChromeStripRail) maps its depth-axis
 *  dimension (width on side rails, height on top/bottom) onto the drawer depth
 *  and floors the along-axis, so the same tab reads well in either home. */
export type ChromePanelSize = { width?: string; height?: string };

type ChromeShelfProps = {
  edge: ChromeEdge;
  label: string;
  icon?: ReactNode;
  iconScale?: number;
  mnemonicIndex?: number;
  /** A hotkey that toggles this shelf, bound through the nearest
   *  ChromeHotkeyScope. When set (and the label contains the letter), it also
   *  drives the mnemonic underline, so `mnemonicIndex` needn't be given. */
  hotkey?: string;
  isOpen: boolean;
  onToggle: () => void;
  panelId: string;
  panelLabel: string;
  /** How long the set-down lingers before unmount (0 = instant, app-style). */
  closeMs: number;
  /** Which way the panel grows ALONG the rail from the lip: toward the rail's
   *  start (default) or its end. Use "end" for a tab near the far edge so the
   *  panel opens into the available space instead of past the edge. */
  align?: "start" | "end";
  /** Preferred panel size; the containment clamps still win (see the type). */
  panelSize?: ChromePanelSize;
  /** Stamp the lip `data-chrome-item` for per-item drag measurement. */
  itemId?: string;
  /** Dim the lip as the live drag source (`data-dragging`). */
  dragging?: boolean;
  /** When set, the lip grows a drag grip whose pointer-down runs this handler. */
  onGripPointerDown?: PointerEventHandler;
  /** Drawer contents; unmounted while closed. */
  children: ReactNode;
};

/**
 * A bank shelf: a tab that is the lip of a drawer. Open, a slab (lip + body)
 * lifts out of the rail flow and rises so the body clears the edge, while an
 * inert spacer holds the lip's slot so neighbours never shift. On close, the
 * slab stays mounted under `data-closing` for the set-down, then unmounts —
 * which at closeMs 0 collapses to an instant unmount.
 */
export function ChromeShelf({
  edge,
  label,
  icon,
  iconScale,
  mnemonicIndex,
  hotkey,
  isOpen,
  onToggle,
  panelId,
  panelLabel,
  closeMs,
  align = "start",
  panelSize,
  itemId,
  dragging,
  onGripPointerDown,
  children,
}: ChromeShelfProps) {
  // The shelf's hotkey toggles it, bound through the enclosing scope.
  useChromeHotkey(hotkey, onToggle);
  // An explicit mnemonicIndex wins; otherwise the hotkey lights its own letter.
  const mnem = mnemonicIndex ?? mnemonicForHotkey(label, hotkey);

  const [closing, setClosing] = useState(false);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const prev = wasOpen.current;
    wasOpen.current = isOpen;
    if (isOpen) {
      setClosing(false);
      return;
    }
    if (prev && closeMs > 0 && !reducedMotion()) {
      setClosing(true);
      const timer = window.setTimeout(() => setClosing(false), closeMs);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, closeMs]);

  const lip = (
    <ChromeTab
      edge={edge}
      label={label}
      icon={icon}
      iconScale={iconScale}
      mnemonicIndex={mnem}
      isOpen={isOpen}
      controlsId={panelId}
      onToggle={onToggle}
      itemId={itemId}
      dragging={dragging}
      onGripPointerDown={onGripPointerDown}
    />
  );

  // The containment floor's MEASURED clamp: the rail-offset-derived CSS
  // fallback can't see items earlier in a multi-shelf rail, so a shelf partway
  // down a bank would over-allow its panel past the scope. Measure the shelf's
  // real remaining run (scope extent minus the shelf's resting position) once
  // per open — settled, in-flow geometry — and hand it to the CSS clamp as
  // `--chr-shelf-remaining`.
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const [remainingPx, setRemainingPx] = useState<number | null>(null);
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const shelfEl = shelfRef.current;
    const railEl = shelfEl?.parentElement;
    const scopeEl = railEl?.offsetParent as HTMLElement | null;
    if (!shelfEl || !railEl || !scopeEl) {
      setRemainingPx(null);
      return;
    }
    const along =
      edge === "left" || edge === "right"
        ? scopeEl.clientHeight - (railEl.offsetTop + shelfEl.offsetTop)
        : scopeEl.clientWidth - (railEl.offsetLeft + shelfEl.offsetLeft);
    setRemainingPx(Number.isFinite(along) && along > 0 ? along : null);
  }, [isOpen, edge]);
  const slabStyle =
    remainingPx !== null
      ? ({ "--chr-shelf-remaining": `${remainingPx}px` } as CSSProperties)
      : undefined;

  return (
    <div className="chr-shelf" data-edge={edge} ref={shelfRef}>
      {isOpen || closing ? (
        <>
          <ChromeTab
            edge={edge}
            label={label}
            icon={icon}
            iconScale={iconScale}
            mnemonicIndex={mnem}
            spacer
          />
          <div
            className="chr-shelf-slab"
            data-edge={edge}
            data-align={align === "end" ? "end" : undefined}
            data-closing={closing && !isOpen ? "true" : undefined}
            style={slabStyle}
          >
            {lip}
            <section
              className="chr-shelf-panel"
              data-edge={edge}
              id={panelId}
              role="dialog"
              aria-modal="false"
              aria-label={panelLabel}
              style={
                panelSize
                  ? { width: panelSize.width, height: panelSize.height }
                  : undefined
              }
            >
              {children}
            </section>
          </div>
        </>
      ) : (
        lip
      )}
    </div>
  );
}

/** An offset rail carries its along-edge fraction as an inline custom property;
 *  the CSS turns it into a `top`/`left` position (see the `[data-offset]` rules).
 *  A null/absent offset writes nothing, so the edge's default position stands. */
function railOffsetStyle(offset: number | null | undefined): CSSProperties | undefined {
  if (offset == null) {
    return undefined;
  }
  return { "--chr-rail-offset": String(offset) } as CSSProperties;
}

/** A border-merged run of tabs/shelves/controls along one edge. Children are
 *  ordered — reordering is a data concern the consumer owns. An optional
 *  className lets a consumer place the run along its edge (e.g. justify it to the
 *  far end) without leaving the primitive. An optional `offset` (0..1 along the
 *  edge) detaches the rail from its edge default; null keeps the default. */
export function ChromeBankRail({
  edge,
  ariaLabel,
  className,
  offset,
  railId,
  onPointerDown,
  children,
}: {
  edge: ChromeEdge;
  ariaLabel: string;
  className?: string;
  offset?: number | null;
  /** Stamp the rail `data-rail-id` so a drag controller can group and measure
   *  its items, and address it as a `join` target. */
  railId?: string;
  onPointerDown?: PointerEventHandler;
  children: ReactNode;
}) {
  return (
    <nav
      className={className ? `chr-rail ${className}` : "chr-rail"}
      data-edge={edge}
      data-mode="bank"
      data-offset={offset != null ? "true" : undefined}
      data-rail-id={railId}
      style={railOffsetStyle(offset)}
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
    >
      {children}
    </nav>
  );
}

/** One item in a strip: a shelf (opens a drawer) or a control tab (static). */
export type ChromeStripItem =
  | {
      id: string;
      kind: "shelf";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
      mnemonicIndex?: number;
      /** A hotkey that toggles this shelf (bound through the enclosing scope);
       *  also lights the mnemonic when the label contains its letter. */
      hotkey?: string;
      panelLabel: string;
      /** Preferred panel size; the depth-axis dimension re-drives the strip's
       *  drawer depth while this shelf is open (see ChromePanelSize). */
      panelSize?: ChromePanelSize;
      panel: ReactNode;
    }
  | {
      id: string;
      kind: "control";
      label: string;
      /** Optional content-layout class the control tab wears (e.g. the cluster),
       *  so a control carried into a strip keeps the skin the bank path gave it. */
      className?: string;
      content: ReactNode;
    }
  | {
      /** An inert placeholder the consumer splices in to preview a drop's landing
       *  slot — reserves a dragged tab's gap in the run without a control of its
       *  own. Never draggable, never measured. */
      id: string;
      kind: "spacer";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
    };

/**
 * The ride-along strip: the connected tabs are one always-visible strip;
 * opening a shelf rolls its drawer out of the edge while the whole strip slides
 * inward to sit at the drawer's lip, so no tab is occluded. Only the opened
 * shelf's contents show. Motion is direction-aware: rise on the open ease over
 * openMs, set down on ease-in over closeMs.
 */
export function ChromeStripRail({
  edge,
  items,
  openId,
  onToggle,
  ariaLabel,
  idPrefix,
  offset,
  railId,
  draggingId,
  onItemGripPointerDown,
  openMs,
  closeMs,
  openEase,
  onPointerDown,
}: {
  edge: ChromeEdge;
  items: ChromeStripItem[];
  openId: string | null;
  onToggle: (id: string) => void;
  ariaLabel: string;
  idPrefix: string;
  /** Optional 0..1 along-edge fraction; null/absent keeps the edge default. */
  offset?: number | null;
  /** Stamp the rail `data-rail-id` for drag grouping / `join` addressing. */
  railId?: string;
  /** The item id currently being dragged out of this rail, dimmed in place. */
  draggingId?: string | null;
  /** Start a drag from an item's grip (the id is the item's, drag policy the
   *  consumer's). When absent, the strip's tabs grow no grips. */
  onItemGripPointerDown?: (id: string, event: ReactPointerEvent) => void;
  openMs: number;
  closeMs: number;
  openEase: string;
  onPointerDown?: PointerEventHandler;
}) {
  const openShelf = items.find((it) => it.id === openId && it.kind === "shelf") as
    | Extract<ChromeStripItem, { kind: "shelf" }>
    | undefined;
  const isOpen = Boolean(openShelf);

  // Keep the closing shelf's panel mounted through the set-down slide so the
  // drawer doesn't blank before it finishes rolling away.
  const [shown, setShown] = useState<typeof openShelf>(openShelf);
  useEffect(() => {
    if (openShelf) {
      setShown(openShelf);
      return;
    }
    if (closeMs > 0 && !reducedMotion()) {
      const timer = window.setTimeout(() => setShown(undefined), closeMs);
      return () => window.clearTimeout(timer);
    }
    setShown(undefined);
  }, [openShelf, closeMs]);

  // Two-frame PRIME. A shelf's panelSize re-drives the drawer DEPTH
  // (--chr-drawer), which sizes the drawer AND the ride-along translate. If the
  // depth changed in the same frame the slide starts, the transform would
  // animate from the STALE depth (the shelf lagging the tabs). So when a new
  // shelf becomes the open target, frame 1 positions the drawer OFF-SCREEN at
  // the new depth with the transition suppressed (an invisible instant jump —
  // no width animation, so content never reflows), then frame 2 arms the slide.
  const openTargetId = openShelf?.id ?? null;
  const [slideArmed, setSlideArmed] = useState(true);
  const primedForRef = useRef(openTargetId);
  useLayoutEffect(() => {
    if (openTargetId !== null && openTargetId !== primedForRef.current && !reducedMotion()) {
      setSlideArmed(false);
      const raf = window.requestAnimationFrame(() => setSlideArmed(true));
      primedForRef.current = openTargetId;
      return () => window.cancelAnimationFrame(raf);
    }
    primedForRef.current = openTargetId;
  }, [openTargetId]);
  // Priming: the open target is set but the slide isn't armed yet — sit closed,
  // off-screen at the new depth, with no transition (instant reposition).
  const priming = isOpen && !slideArmed;
  const sliding = isOpen && slideArmed;

  // The drawer's depth follows `openShelf ?? shown`: on open, openShelf is
  // defined synchronously so the depth is set before the (armed) slide; on
  // close, openShelf clears but `shown` lingers through the set-down, so the
  // depth holds until the drawer has rolled fully away. The along-axis
  // dimension floors the drawer's run; the containment clamps still cap both.
  const activeShelf = openShelf ?? shown;
  const sideEdge = edge === "left" || edge === "right";
  const depthSize = activeShelf?.panelSize
    ? sideEdge
      ? activeShelf.panelSize.width
      : activeShelf.panelSize.height
    : undefined;
  const alongSize = activeShelf?.panelSize
    ? sideEdge
      ? activeShelf.panelSize.height
      : activeShelf.panelSize.width
    : undefined;
  const railStyle: CSSProperties | undefined =
    depthSize !== undefined
      ? ({ ...railOffsetStyle(offset), "--chr-drawer": depthSize } as CSSProperties)
      : railOffsetStyle(offset);

  // Transition is off while priming (the invisible reposition) AND once the
  // drawer is fully closed (no active shelf): otherwise the set-down's tail —
  // where the lingering content clears and --chr-drawer reverts to the token
  // depth — would animate the now-empty drawer to a shorter closed spot, whose
  // shadow grazed the edge as a flashing "lip" after the tabs had already shut.
  const motion = {
    transitionDuration: priming || !activeShelf ? "0ms" : `${isOpen ? openMs : closeMs}ms`,
    transitionTimingFunction: isOpen ? openEase : "ease-in",
  } as CSSProperties;
  const drawerStyle: CSSProperties = alongSize
    ? { ...motion, ...(sideEdge ? { minHeight: alongSize } : { minWidth: alongSize }) }
    : motion;

  return (
    <nav
      className="chr-rail"
      data-edge={edge}
      data-mode="strip"
      data-open={sliding ? "true" : undefined}
      data-offset={offset != null ? "true" : undefined}
      data-rail-id={railId}
      style={railStyle}
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
    >
      <div
        className="chr-drawer"
        style={drawerStyle}
        id={activeShelf ? `${idPrefix}-${activeShelf.id}` : undefined}
        role="dialog"
        aria-modal="false"
        aria-label={activeShelf?.panelLabel}
        aria-hidden={isOpen ? undefined : "true"}
      >
        {activeShelf?.panel}
      </div>
      {/* Each shelf item's hotkey toggles it, bound through the enclosing scope. */}
      {items.map((it) =>
        it.kind === "shelf" && it.hotkey ? (
          <ChromeHotkey key={`hk-${it.id}`} hotkey={it.hotkey} onFire={() => onToggle(it.id)} />
        ) : null,
      )}
      <div className="chr-strip" style={motion}>
        {items.map((it) => {
          // A drop-preview spacer: an inert lip reserving the landing slot.
          if (it.kind === "spacer") {
            return (
              <ChromeTab key={it.id} edge={edge} label={it.label} icon={it.icon} iconScale={it.iconScale} spacer />
            );
          }
          const grip = onItemGripPointerDown
            ? (event: ReactPointerEvent) => onItemGripPointerDown(it.id, event)
            : undefined;
          if (it.kind === "shelf") {
            return (
              <ChromeTab
                key={it.id}
                edge={edge}
                label={it.label}
                icon={it.icon}
                iconScale={it.iconScale}
                mnemonicIndex={it.mnemonicIndex ?? mnemonicForHotkey(it.label, it.hotkey)}
                isOpen={openId === it.id}
                controlsId={`${idPrefix}-${it.id}`}
                onToggle={() => onToggle(it.id)}
                itemId={it.id}
                dragging={draggingId === it.id}
                onGripPointerDown={grip}
              />
            );
          }
          return (
            <ChromeControlTab
              key={it.id}
              edge={edge}
              label={it.label}
              className={it.className}
              itemId={it.id}
              dragging={draggingId === it.id}
              onGripPointerDown={grip}
            >
              {it.content}
            </ChromeControlTab>
          );
        })}
      </div>
    </nav>
  );
}
