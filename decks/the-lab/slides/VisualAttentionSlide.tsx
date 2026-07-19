import { useCallback, useEffect, useRef, useState } from "react";
import { AttentionField } from "./attentionField";
import {
  AttentionLayer,
  type AttentionBox,
  type AttentionSegment,
  type AttentionWell,
} from "./AttentionLayer";
import { clientPointInLayout, descendantRectInLayout, fenceGesture } from "./interaction";
import "./the-lab.css";

/**
 * Visual Attention Prototype — a two-pane A/B testbed for the generalized
 * attention field, ported from the dev lab into a shareable deck slide. Both
 * panes run the real AttentionField + AttentionLayer with independent live
 * tuning; a per-pane control drawer opens OVER the opposing pane, so the bed
 * you are not tuning is occluded while the one you are stays fully visible and
 * interactable. Reach for this slide when prototyping any visual material.
 *
 * The field model itself (comet tail, contour-hugging box lobes, temperature
 * color, pond-style waves) lives in src/canvas; this slide is the harness — a
 * worked example of iterating on a slide with the agent.
 */

type Variant = "capsule" | "ribbon";

type Tuning = {
  headHalfLifeMs: number;
  enterSeed: number;
  headRadius: number;
  attackMs: number;
  tailMs: number;
  tailMaxPx: number;
  tailEndRadius: number;
  tailEndStrength: number;
  tailStrengthScale: number;
  joints: number;
  objectSustain: number;
  objectGlow: number;
  reachPx: number;
  bridgeMs: number;
  waveFreq: number;
  waveSpeed: number;
  waveAmp: number;
  waveReach: number;
  hotPhase: number;
  heat: number;
  shimmer: number;
  coolDist: number;
  coolPeriod: number;
  solidity: number;
};

const DEFAULT_TUNING: Tuning = {
  headHalfLifeMs: 1600,
  enterSeed: 0.85,
  headRadius: 56,
  attackMs: 160,
  tailMs: 650,
  tailMaxPx: 340,
  tailEndRadius: 0.55,
  tailEndStrength: 0.12,
  tailStrengthScale: 1,
  joints: 9,
  objectSustain: 0.7,
  objectGlow: 70,
  reachPx: 170,
  bridgeMs: 350,
  waveFreq: 3.5,
  waveSpeed: 2.6,
  waveAmp: 0.45,
  waveReach: 2.5,
  // Fixed hue ramp: red (hot) → orange → yellow → green → blue (cool).
  hotPhase: 0.05,
  heat: -0.65,
  shimmer: 0,
  coolDist: 1.2,
  coolPeriod: 3,
  solidity: 1,
};

const SLIDERS: { key: keyof Tuning; label: string; min: number; max: number; step: number }[] = [
  { key: "solidity", label: "solidity", min: 0, max: 1, step: 0.05 },
  { key: "coolDist", label: "cool dist", min: 0.3, max: 3, step: 0.05 },
  { key: "coolPeriod", label: "cool period s", min: 0.5, max: 10, step: 0.25 },
  { key: "waveReach", label: "wave reach", min: 0.5, max: 20, step: 0.5 },
  { key: "waveSpeed", label: "wave speed", min: 0, max: 8, step: 0.1 },
  { key: "waveFreq", label: "wave freq", min: 2, max: 20, step: 0.5 },
  { key: "waveAmp", label: "wave amp", min: 0, max: 1.2, step: 0.05 },
  { key: "shimmer", label: "shimmer", min: 0, max: 0.4, step: 0.01 },
  { key: "objectGlow", label: "object glow px", min: 20, max: 160, step: 5 },
  { key: "headRadius", label: "head radius", min: 16, max: 140, step: 2 },
  { key: "headHalfLifeMs", label: "half-life ms", min: 200, max: 4000, step: 50 },
  { key: "enterSeed", label: "enter seed", min: 0, max: 1, step: 0.05 },
  { key: "attackMs", label: "attack ms", min: 0, max: 500, step: 10 },
  { key: "tailMs", label: "tail ms", min: 100, max: 2500, step: 50 },
  { key: "tailMaxPx", label: "tail max px", min: 60, max: 800, step: 10 },
  { key: "tailEndRadius", label: "end radius ×", min: 0.1, max: 1, step: 0.05 },
  { key: "tailEndStrength", label: "end strength ×", min: 0, max: 1, step: 0.02 },
  { key: "tailStrengthScale", label: "strength ×", min: 0.2, max: 1.5, step: 0.05 },
  { key: "joints", label: "joints", min: 2, max: 9, step: 1 },
  { key: "objectSustain", label: "hover sustain", min: 0, max: 1, step: 0.05 },
  { key: "reachPx", label: "reach px", min: 0, max: 300, step: 10 },
  { key: "bridgeMs", label: "bridge ms", min: 50, max: 1200, step: 25 },
];

/** Persistent focus holds this level — kept off the slider bank on purpose. */
const ACTIVE_SUSTAIN = 1;
const OBJECT_CORNER_RADIUS = 10;
const MAX_WELLS = 24;

/** Identical object scatter in both panes so tunings compare fairly. */
const OBJECTS = [
  { id: "alpha", x: 0.2, y: 0.26, w: 130, h: 80 },
  { id: "beta", x: 0.66, y: 0.18, w: 104, h: 64 },
  { id: "gamma", x: 0.78, y: 0.64, w: 138, h: 86 },
  { id: "delta", x: 0.3, y: 0.74, w: 96, h: 60 },
  { id: "epsilon", x: 0.52, y: 0.46, w: 78, h: 78 },
];

/** Stable wobble seeds: objects get golden-angle steps (1-based — the sign of a
 *  seed carries the charging flag, so zero is unusable); the tail one shared
 *  seed per pane so the whole goop breathes as a single body. */
const OBJECT_SEED = new Map(OBJECTS.map((object, i) => [object.id, (i + 1) * 2.4]));
const TAIL_SEED = 17.3;

/** Stubbed chrome — edge-anchored shelf tabs (like the app's Rail & Shelf), to
 *  test the field on non-card elements: thin, edge-hugging, expanding into a
 *  drawer, triggerable by hotkey with no pointer. Attention follows onto the
 *  expanded surface — the "primary attention" shift. */
const RAIL_TABS = [
  { id: "rail:command", label: "COMMAND", hotkey: "c", seed: 31.4 },
  { id: "rail:readout", label: "READOUT", hotkey: "r", seed: 47.2 },
];

/** Exponential decay from `level` stamped at `at`. */
const decayed = (level: number, at: number, now: number, halfLife: number) =>
  level * Math.pow(2, -(now - at) / halfLife);

type PathPoint = { x: number; y: number; t: number };

/** Trim the pointer path to the tail window (time and arc length), newest last;
 *  returns total retained arc length. */
function trimPath(path: PathPoint[], now: number, tuning: Tuning): number {
  const cutoff = now - tuning.tailMs;
  while (path.length > 1 && path[0].t < cutoff) {
    path.shift();
  }
  let length = 0;
  for (let i = path.length - 1; i > 0; i -= 1) {
    length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    if (length > tuning.tailMaxPx) {
      path.splice(0, i - 1);
      return tuning.tailMaxPx;
    }
  }
  return length;
}

/** Taper curves along the tail: 0 at the head, 1 at the end. */
const taperRadius = (tuning: Tuning, u: number) => 1 - (1 - tuning.tailEndRadius) * u;
const taperStrength = (tuning: Tuning, u: number) =>
  (1 - (1 - tuning.tailEndStrength) * Math.pow(u, 1.2)) * tuning.tailStrengthScale;

/** Track the app's current data-theme so the layer retunes its alpha on flip. */
function useDocumentTheme(): string {
  const [theme, setTheme] = useState(() =>
    typeof document === "undefined" ? "dark" : document.documentElement.dataset.theme ?? "light",
  );
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.dataset.theme ?? "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

type LabPaneProps = {
  label: string;
  tuning: Tuning;
  variant: Variant;
  theme: string;
  onToggleTune: () => void;
  tuningOpen: boolean;
};

function LabPane({ label, tuning, variant, theme, onToggleTune, tuningOpen }: LabPaneProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const sizeRef = useRef({ width: 1, height: 1 });
  // Object attention rides the real field model — the canvas's exact physics.
  const fieldRef = useRef(new AttentionField());
  // Mouse source: attack ramp toward `to`, then half-life decay from it.
  const headRef = useRef({ from: 0, to: 0, at: 0 });
  const pathRef = useRef<PathPoint[]>([]);
  // The capsule tail as FROZEN LINKS: geometry is immutable once a link is born,
  // and each link fades in place on its own constant timer — a stopped trail
  // burns down where it lies instead of retracting toward the cursor.
  const linksRef = useRef<{ x1: number; y1: number; x2: number; y2: number; bornAt: number }[]>([]);
  const headStartRef = useRef<{ x: number; y: number } | null>(null);
  // Per-target reach stamps: when a charged object entered the bridge's reach,
  // so the tendril can GROW across the gap instead of spanning it instantly.
  const reachSinceRef = useRef(new Map<string, number>());
  // Per-object bloom anchors: where a fresh charge was first touched, so its
  // glow wraps the element from the approach side.
  const bloomRef = useRef(new Map<string, { x: number; y: number; at: number }>());
  // Per-object attack ramps. `base` carries the fraction already reached; a
  // leave freezes it (release decay rides the frozen value); an ACTIVE object
  // ignores leave — persistent focus always completes its attack.
  const hoverRampRef = useRef(new Map<string, { base: number; enterAt: number; leaveAt?: number }>());
  const lastMoveRef = useRef(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  // Stub chrome: which shelf is expanded, plus DOM refs for the edge tabs and
  // open drawers so the field can measure their real rects each frame.
  const [openTab, setOpenTab] = useState<string | null>(null);
  const openTabRef = useRef<string | null>(null);
  openTabRef.current = openTab;
  const tabElsRef = useRef(new Map<string, HTMLElement>());
  const drawerElsRef = useRef(new Map<string, HTMLElement>());
  const pointerInsideRef = useRef(false);
  // Sliders update live: the sample closures read this mirror every frame.
  const tuningRef = useRef(tuning);
  tuningRef.current = tuning;
  const variantRef = useRef(variant);
  variantRef.current = variant;
  // Bumped when the pane re-engages after idling — a sample-fn identity change
  // is the layer's wake signal (its sleep poll alone lags 300ms).
  const [wakeTick, setWakeTick] = useState(0);

  // A tuning/variant change must also wake a sleeping layer to show its effect.
  useEffect(() => {
    setWakeTick((tick) => tick + 1);
  }, [tuning, variant]);

  const headLevel = useCallback((now: number) => {
    const head = headRef.current;
    const t = tuningRef.current;
    const attack = Math.max(1, t.attackMs);
    const a = Math.min(1, (now - head.at) / attack);
    if (a < 1) {
      return head.from + (head.to - head.from) * a;
    }
    return decayed(head.to, head.at + attack, now, t.headHalfLifeMs);
  }, []);

  const hoverRamp = useCallback((id: string, now: number) => {
    const entry = hoverRampRef.current.get(id);
    if (!entry) {
      return 1;
    }
    const attack = Math.max(1, tuningRef.current.attackMs);
    const holding = activeRef.current === id || entry.leaveAt === undefined;
    const end = holding ? now : (entry.leaveAt as number);
    return Math.min(1, entry.base + Math.max(0, end - entry.enterAt) / attack);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const size = () => {
      // The canvas scene zooms the whole slide with one outer transform. Keep
      // the field model in the slide's own fixed layout box.
      sizeRef.current = { width: root.clientWidth, height: root.clientHeight };
    };
    size();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(size);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const refreshHead = useCallback(
    (to: number) => {
      const now = performance.now();
      const head = headRef.current;
      const current = headLevel(now);
      if (current < 0.05 && to > current) {
        // Re-ignition: drop the stale trail so the comet grows from the cursor
        // instead of snapping in at the accumulated full length.
        const path = pathRef.current;
        const cutoff = now - 140;
        while (path.length > 0 && path[0].t < cutoff) {
          path.shift();
        }
        linksRef.current.length = 0;
        headStartRef.current = null;
      }
      head.from = current;
      head.to = Math.max(current, to);
      head.at = now;
    },
    [headLevel],
  );

  const handlePointerEnter = useCallback(() => {
    pointerInsideRef.current = true; // gates this pane's mnemonic hotkeys
    refreshHead(tuningRef.current.enterSeed);
    setWakeTick((tick) => tick + 1);
  }, [refreshHead]);

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const now = performance.now();
    const { x, y } = clientPointInLayout(root, { x: event.clientX, y: event.clientY });
    // Movement only extends the path — it never refreshes the source's charge.
    pathRef.current.push({ x, y, t: now });
    if (pathRef.current.length > 400) {
      pathRef.current.splice(0, 200);
    }

    // Freeze a tail link every linkLen px of travel; its geometry never changes
    // again. Budget = joints-1 links; the oldest fall off the end.
    const t = tuningRef.current;
    const maxLinks = Math.max(1, Math.round(t.joints) - 1);
    const linkLen = Math.max(12, t.tailMaxPx / maxLinks);
    const start = headStartRef.current ?? { x, y };
    if (Math.hypot(x - start.x, y - start.y) >= linkLen) {
      const links = linksRef.current;
      links.push({ x1: start.x, y1: start.y, x2: x, y2: y, bornAt: now });
      if (links.length > maxLinks) {
        links.splice(0, links.length - maxLinks);
      }
      headStartRef.current = { x, y };
    } else if (!headStartRef.current) {
      headStartRef.current = start;
    }

    if (now - lastMoveRef.current > 500) {
      setWakeTick((tick) => tick + 1);
    }
    lastMoveRef.current = now;
  }, []);

  const objectEnter = useCallback(
    (id: string) => {
      const now = performance.now();
      // A FRESH charge blooms from the touch point; an already-lit object keeps
      // its full glow (never regress an established halo to a dot).
      const prior = fieldRef.current.evaluate(now).get(id) ?? 0;
      if (prior < 0.08) {
        const object = OBJECTS.find((candidate) => candidate.id === id);
        const cursor = pathRef.current[pathRef.current.length - 1];
        if (object) {
          const { width, height } = sizeRef.current;
          const cx = object.x * width;
          const cy = object.y * height;
          bloomRef.current.set(id, {
            x: cursor ? Math.max(cx - object.w / 2, Math.min(cursor.x, cx + object.w / 2)) : cx,
            y: cursor ? Math.max(cy - object.h / 2, Math.min(cursor.y, cy + object.h / 2)) : cy,
            at: now,
          });
        }
      }
      const base = hoverRampRef.current.has(id) ? hoverRamp(id, now) : 0;
      hoverRampRef.current.set(id, { base, enterAt: now });
      if (id !== activeRef.current) {
        fieldRef.current.apply({
          kind: "sustain",
          deckId: id,
          strength: tuningRef.current.objectSustain,
          at: now,
        });
      }
      refreshHead(1);
      setWakeTick((tick) => tick + 1);
    },
    [hoverRamp, refreshHead],
  );

  const objectLeave = useCallback((id: string) => {
    const now = performance.now();
    const entry = hoverRampRef.current.get(id);
    if (entry && entry.leaveAt === undefined) {
      entry.leaveAt = now;
    }
    // An active object holds its sustain; a mere hover decays on release.
    if (id !== activeRef.current) {
      fieldRef.current.apply({ kind: "release", deckId: id, at: now });
    }
  }, []);

  const activate = useCallback(
    (id: string | null) => {
      const previous = activeRef.current;
      const now = performance.now();
      if (previous && previous !== id) {
        fieldRef.current.apply({ kind: "release", deckId: previous, at: now });
      }
      if (id) {
        fieldRef.current.apply({ kind: "sustain", deckId: id, strength: ACTIVE_SUSTAIN, at: now });
        const base = hoverRampRef.current.has(id) ? hoverRamp(id, now) : 0;
        hoverRampRef.current.set(id, { base, enterAt: now });
        refreshHead(1);
      }
      activeRef.current = id;
      setActiveId(id);
      setWakeTick((tick) => tick + 1);
    },
    [hoverRamp, refreshHead],
  );

  // Expand/collapse a shelf: opening focuses it (attention follows onto the
  // larger drawer), closing releases focus. Toggled by tab click or hotkey.
  const toggleTab = useCallback(
    (id: string) => {
      const next = openTabRef.current === id ? null : id;
      openTabRef.current = next;
      setOpenTab(next);
      activate(next);
    },
    [activate],
  );

  // Mnemonic hotkeys: only the pane the pointer is over responds. The keyboard→
  // attention path — a pulse with no pointer involved.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!pointerInsideRef.current || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const tab = RAIL_TABS.find((candidate) => candidate.hotkey === event.key.toLowerCase());
      if (tab) {
        event.preventDefault();
        toggleTab(tab.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleTab]);

  /** Objects as contour-hugging rounded-box lobes; only the pointer is round. */
  const sampleBoxes = useCallback(
    (now: number): AttentionBox[] => {
      void wakeTick;
      const t = tuningRef.current;
      const { width, height } = sizeRef.current;
      const snapshot = fieldRef.current.evaluate(now);
      const boxes: AttentionBox[] = [];

      // One box lobe from any interactable's geometry (screen px, pane space),
      // shared by the cards and the measured chrome.
      const buildBox = (
        id: string,
        cx: number,
        cy: number,
        halfW: number,
        halfH: number,
        corner: number,
        seed: number,
      ) => {
        const strength = snapshot.get(id);
        if (!strength) {
          return;
        }
        const ramp = hoverRamp(id, now);
        const rampEntry = hoverRampRef.current.get(id);
        const held = activeRef.current === id || rampEntry?.leaveAt === undefined;
        const age = held || !rampEntry?.leaveAt ? 0 : Math.max(0, now - rampEntry.leaveAt) / 1000;
        const focused = activeRef.current === id && ramp >= 1;
        let bloom: AttentionBox["bloom"];
        const bloomState = bloomRef.current.get(id);
        if (bloomState) {
          const progress = (now - bloomState.at) / Math.max(1, t.bridgeMs);
          if (progress >= 1) {
            bloomRef.current.delete(id);
          } else {
            const eased = progress * progress * (3 - 2 * progress);
            const cover = Math.hypot(halfW + t.objectGlow, halfH + t.objectGlow) + t.objectGlow;
            bloom = { x: bloomState.x, y: bloomState.y, radius: 14 + eased * cover };
          }
        }
        boxes.push({
          x: cx,
          y: cy,
          halfWidth: halfW,
          halfHeight: halfH,
          cornerRadius: corner,
          radius: t.objectGlow,
          strength: strength * ramp,
          seed: ramp < 1 ? -seed : focused ? seed + 1000 : seed,
          bloom,
          age,
        });
      };

      for (const object of OBJECTS) {
        buildBox(
          object.id,
          object.x * width,
          object.y * height,
          object.w / 2,
          object.h / 2,
          OBJECT_CORNER_RADIUS,
          OBJECT_SEED.get(object.id) as number,
        );
      }

      // Chrome sources measured live from the DOM: a closed tab uses its own
      // (thin, edge-hugging) rect; an open shelf uses the larger drawer rect, so
      // attention visibly grows onto the expanded surface.
      const root = rootRef.current;
      if (root) {
        for (const tab of RAIL_TABS) {
          const el =
            openTabRef.current === tab.id
              ? drawerElsRef.current.get(tab.id)
              : tabElsRef.current.get(tab.id);
          if (!el) {
            continue;
          }
          const rect = descendantRectInLayout(root, el);
          buildBox(
            tab.id,
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
            rect.width / 2,
            rect.height / 2,
            8,
            tab.seed,
          );
        }
      }

      return boxes;
    },
    [hoverRamp, wakeTick],
  );

  /** The proximity bridge: cursor and the nearest charged object reach for each
   *  other — a capsule from the cursor to the nearest point on the object's
   *  contour, riding proximity until hover welds them. */
  const bridgeSegment = useCallback(
    (now: number, level: number): AttentionSegment | null => {
      const t = tuningRef.current;
      const reachStamps = reachSinceRef.current;
      const cursor = pathRef.current[pathRef.current.length - 1];
      if (!cursor || level <= 0.03 || t.reachPx <= 0) {
        reachStamps.clear();
        return null;
      }
      const { width, height } = sizeRef.current;
      const snapshot = fieldRef.current.evaluate(now);
      const inReach = new Set<string>();
      let best: { id: string; nx: number; ny: number; strength: number } | null = null;
      for (const object of OBJECTS) {
        const raw = snapshot.get(object.id);
        if (!raw || raw < 0.03) {
          continue;
        }
        const cx = object.x * width;
        const cy = object.y * height;
        const nx = Math.max(cx - object.w / 2, Math.min(cursor.x, cx + object.w / 2));
        const ny = Math.max(cy - object.h / 2, Math.min(cursor.y, cy + object.h / 2));
        const distance = Math.hypot(cursor.x - nx, cursor.y - ny);
        if (distance > t.reachPx) {
          continue;
        }
        inReach.add(object.id);
        if (!reachStamps.has(object.id)) {
          reachStamps.set(object.id, now);
        }
        const proximity = Math.pow(1 - distance / t.reachPx, 1.5);
        const strength = level * raw * hoverRamp(object.id, now) * proximity * t.tailStrengthScale;
        if (!best || strength > best.strength) {
          best = { id: object.id, nx, ny, strength };
        }
      }
      for (const id of reachStamps.keys()) {
        if (!inReach.has(id)) {
          reachStamps.delete(id);
        }
      }
      if (!best) {
        return null;
      }
      // The tendril GROWS across the gap: its tip eases from the cursor toward
      // the target over bridgeMs, strength swelling with it — no pop-in span.
      const since = reachStamps.get(best.id) as number;
      const progress = Math.min(1, (now - since) / Math.max(1, t.bridgeMs));
      const eased = progress * progress * (3 - 2 * progress);
      return {
        x1: cursor.x,
        y1: cursor.y,
        x2: cursor.x + (best.nx - cursor.x) * eased,
        y2: cursor.y + (best.ny - cursor.y) * eased,
        radius: t.headRadius * 0.65,
        strength: best.strength * eased,
        seed: TAIL_SEED,
      };
    },
    [hoverRamp],
  );

  const sampleWells = useCallback(
    (now: number): AttentionWell[] => {
      void wakeTick;
      if (variantRef.current !== "ribbon") {
        return [];
      }
      const t = tuningRef.current;
      const wells: AttentionWell[] = [];
      const level = headLevel(now);
      const path = pathRef.current;

      if (path.length > 0 && level > 0.02) {
        const tailLength = trimPath(path, now, t);
        const spacing = Math.max(8, t.headRadius * 0.4);
        const head = path[path.length - 1];
        wells.push({ x: head.x, y: head.y, radius: t.headRadius, strength: level, seed: TAIL_SEED });
        let travelled = 0;
        let sinceBead = 0;
        for (let i = path.length - 1; i > 0; i -= 1) {
          const a = path[i];
          const b = path[i - 1];
          const step = Math.hypot(b.x - a.x, b.y - a.y);
          travelled += step;
          sinceBead += step;
          if (sinceBead >= spacing) {
            sinceBead = 0;
            const u = Math.min(1, travelled / Math.max(tailLength, 1));
            wells.push({
              x: b.x,
              y: b.y,
              radius: t.headRadius * taperRadius(t, u),
              strength: level * taperStrength(t, u),
              seed: TAIL_SEED,
            });
          }
        }
      }

      wells.sort((a, b) => b.strength - a.strength);
      return wells.slice(0, MAX_WELLS);
    },
    [headLevel, wakeTick],
  );

  const sampleSegments = useCallback(
    (now: number): AttentionSegment[] => {
      void wakeTick;
      const t = tuningRef.current;
      const level = headLevel(now);
      const segments: AttentionSegment[] = [];
      const path = pathRef.current;
      // The mouse source's age since its last interaction refresh (attack window
      // counts as held) — every mouse-borne lobe shares it, so the whole comet's
      // wave color grades together.
      const sourceAge = Math.max(0, now - headRef.current.at - t.attackMs) / 1000;

      if (variantRef.current === "capsule" && path.length > 0 && level > 0.02) {
        const head = path[path.length - 1];

        // The head is an explicit always-on point lobe, so presence never dips.
        segments.push({
          x1: head.x,
          y1: head.y,
          x2: head.x,
          y2: head.y,
          radius: t.headRadius,
          strength: level * t.tailStrengthScale,
          seed: TAIL_SEED,
          age: sourceAge,
        });

        // Frozen links, constant persistence: each link keeps its geometry and
        // fades in place over exactly tailMs — a stopped trail burns down where
        // it lies (oldest end first) instead of retracting toward the cursor.
        const links = linksRef.current;
        while (links.length > 0 && now - links[0].bornAt > t.tailMs) {
          links.shift();
        }
        const maxLinks = Math.max(1, Math.round(t.joints) - 1);

        // The live head link: from the last frozen end to the cursor.
        const start = headStartRef.current;
        if (start) {
          const headLen = Math.hypot(head.x - start.x, head.y - start.y);
          const headCoverage = Math.min(1, headLen / (0.75 * t.headRadius));
          if (headCoverage > 0.01) {
            segments.push({
              x1: start.x,
              y1: start.y,
              x2: head.x,
              y2: head.y,
              radius: t.headRadius * taperRadius(t, 0.5 / Math.max(1, maxLinks)),
              strength: level * taperStrength(t, 0.5 / Math.max(1, maxLinks)) * headCoverage,
              seed: TAIL_SEED,
              age: sourceAge,
            });
          }
        }

        for (let i = links.length - 1; i >= 0; i -= 1) {
          const link = links[i];
          const u = (links.length - i + 0.5) / Math.max(1, maxLinks);
          const ageFade = Math.pow(Math.max(0, 1 - (now - link.bornAt) / t.tailMs), 1.2);
          const strength = level * taperStrength(t, Math.min(1, u)) * ageFade;
          if (strength <= 0.01) {
            continue;
          }
          segments.push({
            x1: link.x1,
            y1: link.y1,
            x2: link.x2,
            y2: link.y2,
            radius: t.headRadius * taperRadius(t, Math.min(1, u)),
            strength,
            seed: TAIL_SEED,
            age: sourceAge,
          });
        }
      }

      const bridge = bridgeSegment(now, level);
      if (bridge) {
        bridge.age = sourceAge;
        segments.push(bridge);
      }
      return segments;
    },
    [bridgeSegment, headLevel, wakeTick],
  );

  return (
    <section
      className="tl-pane"
      ref={rootRef}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={() => {
        pointerInsideRef.current = false;
      }}
      onPointerMove={handlePointerMove}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          activate(null);
        }
      }}
    >
      <AttentionLayer
        sampleWells={sampleWells}
        sampleSegments={sampleSegments}
        sampleBoxes={sampleBoxes}
        theme={theme}
        enabled
        maxWells={MAX_WELLS}
        material={{
          waveFreq: tuning.waveFreq,
          waveSpeed: tuning.waveSpeed,
          waveAmp: tuning.waveAmp,
          waveReach: tuning.waveReach,
          hotPhase: tuning.hotPhase,
          heat: tuning.heat,
          shimmer: tuning.shimmer,
          coolDist: tuning.coolDist,
          coolPeriod: tuning.coolPeriod,
          solidity: tuning.solidity,
        }}
      />
      {OBJECTS.map((object) => (
        <button
          key={object.id}
          type="button"
          className={`tl-object${activeId === object.id ? " active" : ""}`}
          style={{
            left: `${object.x * 100}%`,
            top: `${object.y * 100}%`,
            width: object.w,
            height: object.h,
          }}
          onPointerDown={fenceGesture}
          onPointerEnter={() => objectEnter(object.id)}
          onPointerLeave={() => objectLeave(object.id)}
          onClick={() => activate(object.id)}
        >
          {object.id}
        </button>
      ))}
      {/* Stub chrome: a bottom rail of shelf tabs (COMMAND [c], READOUT [r]).
          Hover pulses; click or hotkey expands the drawer and moves focus onto
          the larger surface. Their rects are measured live as attention sources. */}
      <div className="tl-rail">
        {RAIL_TABS.map((tab) => (
          <div key={tab.id} className="tl-shelf" data-open={openTab === tab.id ? "true" : undefined}>
            {openTab === tab.id ? (
              <div
                className="tl-drawer-shelf"
                ref={(el) => {
                  if (el) {
                    drawerElsRef.current.set(tab.id, el);
                  } else {
                    drawerElsRef.current.delete(tab.id);
                  }
                }}
              >
                {tab.label}
              </div>
            ) : null}
            <button
              type="button"
              className={`tl-tab${activeId === tab.id ? " active" : ""}`}
              ref={(el) => {
                if (el) {
                  tabElsRef.current.set(tab.id, el);
                } else {
                  tabElsRef.current.delete(tab.id);
                }
              }}
              onPointerDown={fenceGesture}
              onPointerEnter={() => objectEnter(tab.id)}
              onPointerLeave={() => objectLeave(tab.id)}
              onClick={() => toggleTab(tab.id)}
            >
              <span className="tl-tab-mnem">{tab.label.slice(0, 1)}</span>
              {tab.label.slice(1)}
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`tl-tune-toggle tl-tune-${label.toLowerCase()}${tuningOpen ? " open" : ""}`}
        aria-label={`Tune pane ${label}`}
        aria-pressed={tuningOpen}
        onPointerDown={fenceGesture}
        onClick={onToggleTune}
      >
        {label} ⚙
      </button>
    </section>
  );
}

function SliderBank({
  label,
  tuning,
  variant,
  onChange,
  onVariant,
  onCopy,
  onClose,
}: {
  label: string;
  tuning: Tuning;
  variant: Variant;
  onChange: (next: Tuning) => void;
  onVariant: (next: Variant) => void;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <div className="tl-bank" onPointerDown={fenceGesture}>
      <header className="tl-bank-head">
        <strong>pane {label}</strong>
        <select
          value={variant}
          aria-label="Tail variant"
          onChange={(event) => onVariant(event.target.value as Variant)}
        >
          <option value="capsule">capsule</option>
          <option value="ribbon">ribbon</option>
        </select>
        <button type="button" onClick={onCopy}>
          copy →
        </button>
        <button type="button" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="tl-bank-grid">
        {SLIDERS.map(({ key, label: sliderLabel, min, max, step }) => (
          <label key={key} className="tl-slider">
            <span>{sliderLabel}</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={tuning[key]}
              onChange={(event) => onChange({ ...tuning, [key]: Number(event.target.value) })}
            />
            <em>{tuning[key]}</em>
          </label>
        ))}
      </div>
    </div>
  );
}

export function VisualAttentionSlide() {
  const theme = useDocumentTheme();
  // A: unified model — a persistent glow hugging the element PLUS waves, both
  // sharing one cool-distance ramp. B: pure pulse (no standing glow), for the
  // side-by-side. Same fixed hue ramp in both.
  const [tuningA, setTuningA] = useState<Tuning>({ ...DEFAULT_TUNING, solidity: 0.8, coolDist: 1 });
  const [tuningB, setTuningB] = useState<Tuning>({ ...DEFAULT_TUNING, solidity: 0 });
  const [variantA, setVariantA] = useState<Variant>("capsule");
  const [variantB, setVariantB] = useState<Variant>("capsule");
  // Which pane's control drawer is open; it renders OVER the opposing pane.
  const [openDrawer, setOpenDrawer] = useState<"A" | "B" | null>(null);

  const toggle = useCallback((side: "A" | "B") => {
    setOpenDrawer((current) => (current === side ? null : side));
  }, []);

  return (
    <div className="tl-slide" data-slide-id="the-lab-attention">
      <div className="tl-split">
        <LabPane
          label="A"
          tuning={tuningA}
          variant={variantA}
          theme={theme}
          onToggleTune={() => toggle("A")}
          tuningOpen={openDrawer === "A"}
        />
        <LabPane
          label="B"
          tuning={tuningB}
          variant={variantB}
          theme={theme}
          onToggleTune={() => toggle("B")}
          tuningOpen={openDrawer === "B"}
        />
      </div>

      {/* Each drawer covers the OPPOSING half, so the tuned pane stays visible. */}
      {openDrawer === "A" ? (
        <div className="tl-drawer tl-drawer-over-b">
          <SliderBank
            label="A"
            tuning={tuningA}
            variant={variantA}
            onChange={setTuningA}
            onVariant={setVariantA}
            onCopy={() => {
              setTuningB(tuningA);
              setVariantB(variantA);
            }}
            onClose={() => setOpenDrawer(null)}
          />
        </div>
      ) : null}
      {openDrawer === "B" ? (
        <div className="tl-drawer tl-drawer-over-a">
          <SliderBank
            label="B"
            tuning={tuningB}
            variant={variantB}
            onChange={setTuningB}
            onVariant={setVariantB}
            onCopy={() => {
              setTuningA(tuningB);
              setVariantA(variantB);
            }}
            onClose={() => setOpenDrawer(null)}
          />
        </div>
      ) : null}

      <p className="tl-title" aria-hidden="true">
        Visual Attention Prototype
      </p>
    </div>
  );
}
