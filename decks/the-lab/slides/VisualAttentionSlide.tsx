import { useCallback, useEffect, useRef, useState } from "react";
import { AttentionField } from "./attentionField";
import {
  AttentionLayer,
  type AttentionBox,
  type AttentionSegment,
  type AttentionWell,
} from "./AttentionLayer";
import { clientPointInLayout, descendantRectInLayout, fenceGesture } from "../../../webapp/src/chrome/interaction";
import {
  TestBenchChoice,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide,
  TestBenchSliders,
  useTestBenchPane,
  useTestBenchTheme,
} from "../../../webapp/src/slides/TestBench";
import type { TestBenchSliderDef } from "../../../webapp/src/slides/TestBench";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import "./VisualAttentionSlide.css";

/**
 * Visual Attention Prototype — a test bench (see TestBench.tsx) whose experiment is the
 * generalized attention field, ported from the dev lab into a shareable deck
 * slide. Both panes run the real AttentionField + AttentionLayer with
 * independent live tuning; the frame's settings drawer opens OVER the opposing
 * pane, so the bed you are not tuning is occluded while the one you are stays
 * fully visible and interactable. Reach for this slide when prototyping any
 * visual material.
 *
 * The field model itself (comet tail, contour-hugging box lobes, temperature
 * color, pond-style waves) lives in src/canvas; this slide is the harness — a
 * worked example of iterating on a slide with the agent. The frame's seam
 * Settings tab is measured live as a field source, so the chrome itself sits
 * inside the experiment.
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

/* The knobs, grouped by what they control (the settings-drawer convention). */
const MATERIAL_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "solidity", label: "solidity", min: 0, max: 1, step: 0.05 },
  { key: "coolDist", label: "cool dist", min: 0.3, max: 3, step: 0.05 },
  { key: "coolPeriod", label: "cool period s", min: 0.5, max: 10, step: 0.25 },
  { key: "waveReach", label: "wave reach", min: 0.5, max: 20, step: 0.5 },
  { key: "waveSpeed", label: "wave speed", min: 0, max: 8, step: 0.1 },
  { key: "waveFreq", label: "wave freq", min: 2, max: 20, step: 0.5 },
  { key: "waveAmp", label: "wave amp", min: 0, max: 1.2, step: 0.05 },
  { key: "shimmer", label: "shimmer", min: 0, max: 0.4, step: 0.01 },
];

const COMET_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "headRadius", label: "head radius", min: 16, max: 140, step: 2 },
  { key: "headHalfLifeMs", label: "half-life ms", min: 200, max: 4000, step: 50 },
  { key: "enterSeed", label: "enter seed", min: 0, max: 1, step: 0.05 },
  { key: "attackMs", label: "attack ms", min: 0, max: 500, step: 10 },
];

const TAIL_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "tailMs", label: "tail ms", min: 100, max: 2500, step: 50 },
  { key: "tailMaxPx", label: "tail max px", min: 60, max: 800, step: 10 },
  { key: "tailEndRadius", label: "end radius ×", min: 0.1, max: 1, step: 0.05 },
  { key: "tailEndStrength", label: "end strength ×", min: 0, max: 1, step: 0.02 },
  { key: "tailStrengthScale", label: "strength ×", min: 0.2, max: 1.5, step: 0.05 },
  { key: "joints", label: "joints", min: 2, max: 9, step: 1 },
];

const OBJECT_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "objectGlow", label: "object glow px", min: 20, max: 160, step: 5 },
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

/** The one piece of edge chrome: a "Settings" tab on the pane's inner (center)
 *  edge. Measured live as an attention source so the field reacts to it, exactly
 *  like a card. Its S hotkey / click rolls the tuning drawer across the opposite
 *  pane — it never expands in place, so there is no drawer rect to measure. */
const SETTINGS_ID = "rail:settings";
const SETTINGS_SEED = 31.4;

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

type AttentionBedProps = {
  tuning: Tuning;
  variant: Variant;
};

/** One pane's occupant: the live field, its interactable cards, and the
 *  measurement that folds the frame's Settings tab in as a source. */
function AttentionBed({ tuning, variant }: AttentionBedProps) {
  const { isActive } = useSlideLifecycle();
  const bench = useTestBenchPane();
  // The field's alpha retunes to THIS pane's own theme (its seam Theme tab), so
  // A and B can be compared under light and dark at once. Via context so the
  // flip re-renders even though the pane contract object is reference-stable.
  const theme = useTestBenchTheme();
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
    if (!isActive) {
      return;
    }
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
  }, [isActive]);

  useEffect(() => {
    if (isActive) {
      return;
    }
    pathRef.current.length = 0;
    linksRef.current.length = 0;
    headStartRef.current = null;
    reachSinceRef.current.clear();
    bloomRef.current.clear();
    hoverRampRef.current.clear();
    activeRef.current = null;
    setActiveId(null);
  }, [isActive]);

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
    if (!isActive) {
      return;
    }
    refreshHead(tuningRef.current.enterSeed);
    setWakeTick((tick) => tick + 1);
  }, [isActive, refreshHead]);

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    if (!isActive) {
      return;
    }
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
  }, [isActive]);

  const objectEnter = useCallback(
    (id: string) => {
      if (!isActive) {
        return;
      }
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
    [isActive, hoverRamp, refreshHead],
  );

  const objectLeave = useCallback((id: string) => {
    if (!isActive) {
      return;
    }
    const now = performance.now();
    const entry = hoverRampRef.current.get(id);
    if (entry && entry.leaveAt === undefined) {
      entry.leaveAt = now;
    }
    // An active object holds its sustain; a mere hover decays on release.
    if (id !== activeRef.current) {
      fieldRef.current.apply({ kind: "release", deckId: id, at: now });
    }
  }, [isActive]);

  const activate = useCallback(
    (id: string | null) => {
      if (!isActive) {
        return;
      }
      const previous = activeRef.current;
      const now = performance.now();
      if (previous && previous !== id) {
        fieldRef.current.apply({ kind: "release", deckId: previous, at: now });
      }
      if (id) {
        fieldRef.current.apply({ kind: "sustain", deckId: id, strength: ACTIVE_SUSTAIN, at: now });
        const base = hoverRampRef.current.has(id) ? hoverRamp(id, now) : 0;
        hoverRampRef.current.set(id, { base, enterAt: now });
      }
      // A click always spikes the cursor head — whether it selects, deselects,
      // or lands on empty field — the same charge arriving over an interactable
      // gives.
      refreshHead(1);
      activeRef.current = id;
      setActiveId(id);
      setWakeTick((tick) => tick + 1);
    },
    [isActive, hoverRamp, refreshHead],
  );

  // The frame owns the Settings tab (and its S hotkey); this experiment folds
  // that tab back into the field as a hoverable source by listening on the
  // frame-owned element directly.
  useEffect(() => {
    if (!isActive) {
      return;
    }
    const tab = bench.settingsTabRef.current;
    if (!tab) {
      return;
    }
    const enter = () => objectEnter(SETTINGS_ID);
    const leave = () => objectLeave(SETTINGS_ID);
    tab.addEventListener("pointerenter", enter);
    tab.addEventListener("pointerleave", leave);
    return () => {
      tab.removeEventListener("pointerenter", enter);
      tab.removeEventListener("pointerleave", leave);
    };
  }, [isActive, bench, objectEnter, objectLeave]);

  // Opening this pane's settings — by clicking the Settings tab OR pressing S —
  // selects that tab as the active source, the same persistent focus a clicked
  // card gets; closing releases it. The frame owns settingsOpen and this pane's
  // element reference is stable, so AttentionBed never re-renders on a toggle;
  // we read the tab's own aria-expanded via a MutationObserver instead — the
  // same out-of-render channel the field already uses to measure the tab.
  useEffect(() => {
    if (!isActive) {
      return;
    }
    const tab = bench.settingsTabRef.current;
    if (!tab) {
      return;
    }
    const sync = () => {
      if (tab.getAttribute("aria-expanded") === "true") {
        activate(SETTINGS_ID);
      } else if (activeRef.current === SETTINGS_ID) {
        activate(null);
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(tab, { attributes: true, attributeFilter: ["aria-expanded"] });
    return () => observer.disconnect();
  }, [isActive, bench, activate]);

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

      // The frame's Settings tab, measured live from the DOM as a single edge
      // source so the field reacts to it just like a card.
      const root = rootRef.current;
      const settingsEl = bench.settingsTabRef.current;
      if (root && settingsEl) {
        const rect = descendantRectInLayout(root, settingsEl);
        buildBox(
          SETTINGS_ID,
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
          rect.width / 2,
          rect.height / 2,
          8,
          SETTINGS_SEED,
        );
      }

      return boxes;
    },
    [bench, hoverRamp, wakeTick],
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
    <div
      className="tla-field"
      ref={(el) => {
        rootRef.current = el;
      }}
      onPointerEnter={handlePointerEnter}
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
        enabled={isActive}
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
          className={`tla-object${activeId === object.id ? " active" : ""}`}
          style={{
            left: `${object.x * 100}%`,
            top: `${object.y * 100}%`,
            width: object.w,
            height: object.h,
          }}
          onPointerDown={fenceGesture}
          onPointerEnter={() => objectEnter(object.id)}
          onPointerLeave={() => objectLeave(object.id)}
          onClick={() => activate(activeId === object.id ? null : object.id)}
        >
          {object.id}
        </button>
      ))}
    </div>
  );
}

/* ── The experiments: what a new test bench swaps out ─────────────────────── */

/** Pane A's occupant — the unified model: a persistent glow hugging the
 *  element PLUS waves, sharing one cool-distance ramp. */
function AttentionExperimentA(props: AttentionBedProps) {
  return <AttentionBed {...props} />;
}

/** Pane B's occupant — the pure pulse (no standing glow), for the
 *  side-by-side. */
function AttentionExperimentB(props: AttentionBedProps) {
  return <AttentionBed {...props} />;
}

type AttentionSettingsProps = {
  tuning: Tuning;
  variant: Variant;
  onChange: (next: Tuning) => void;
  onVariant: (next: Variant) => void;
};

/** The shared settings: the frame's shell around this experiment's groups.
 *  The tail's discrete shape swap rides inside its group as a dropdown row. */
function AttentionSettings({ tuning, variant, onChange, onVariant }: AttentionSettingsProps) {
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Material & waves">
        <TestBenchSliders sliders={MATERIAL_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Cursor comet">
        <TestBenchSliders sliders={COMET_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Tail">
        <TestBenchChoice
          label="tail shape"
          value={variant}
          options={["capsule", "ribbon"] as const}
          onChange={onVariant}
        />
        <TestBenchSliders sliders={TAIL_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Objects & bridge">
        <TestBenchSliders sliders={OBJECT_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

/** Pane A's settings bank. */
function AttentionSettingsA(props: AttentionSettingsProps) {
  return <AttentionSettings {...props} />;
}

/** Pane B's settings bank. */
function AttentionSettingsB(props: AttentionSettingsProps) {
  return <AttentionSettings {...props} />;
}

export function VisualAttentionSlide() {
  // A: solid glow + short capsule tail. B: solid with far-reaching, shimmering
  // waves and a short ribbon tail. Same fixed hue ramp in both. Each pane themes
  // itself via its seam Theme tab (read from the test bench inside AttentionBed).
  const [tuningA, setTuningA] = useState<Tuning>({
    ...DEFAULT_TUNING,
    solidity: 0.8,
    coolDist: 2.05,
    waveFreq: 6.5,
    headRadius: 30,
    tailMs: 1450,
    tailMaxPx: 360,
    tailEndRadius: 0.45,
    objectGlow: 25,
    objectSustain: 0.45,
    bridgeMs: 775,
  });
  const [tuningB, setTuningB] = useState<Tuning>({
    ...DEFAULT_TUNING,
    solidity: 1,
    waveReach: 9.5,
    waveAmp: 0.85,
    shimmer: 0.12,
    tailMs: 100,
    tailMaxPx: 60,
    joints: 2,
    objectGlow: 40,
  });
  const [variantA, setVariantA] = useState<Variant>("capsule");
  const [variantB, setVariantB] = useState<Variant>("ribbon");

  return (
    <TestBenchSlide
      slideId="the-lab-attention"
      titlePrefix="Visual Attention"
      paneA={<AttentionExperimentA tuning={tuningA} variant={variantA} />}
      paneB={<AttentionExperimentB tuning={tuningB} variant={variantB} />}
      settingsA={
        <AttentionSettingsA
          tuning={tuningA}
          variant={variantA}
          onChange={setTuningA}
          onVariant={setVariantA}
        />
      }
      settingsB={
        <AttentionSettingsB
          tuning={tuningB}
          variant={variantB}
          onChange={setTuningB}
          onVariant={setVariantB}
        />
      }
    />
  );
}
