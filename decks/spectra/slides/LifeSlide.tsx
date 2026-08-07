import { useEffect, useRef } from "react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import "./spectra.css";
import { sampleRamp } from "./palette";
import { randomLife, stepLife, type LifeGrid } from "./life";

/**
 * SPECTRA 04 — Conway's Game of Life, glowed up and autonomous: a random soup
 * evolves on a timer,
 * a tally counts generation and population, and when a run stalls — dies out,
 * settles into a still life, or locks into a period-two flicker — it holds the
 * final tally for a beat and reseeds. Alive cells glow in a left-to-right
 * palette sweep, blitted from a per-column sprite cache rather than blurred
 * live — the glow is the whole cost of this slide, so it is paid once per
 * resize instead of once per cell per frame. The canvas is sized in layout
 * space (see the deck's other slides) so it stays crisp at any canvas zoom,
 * one rAF loop drives both the rule and the repaint, and all motion is gated
 * on prefers-reduced-motion: no-preference — the still frame is one random
 * soup that still takes paint under the cursor.
 */

const COLS = 64;
const ROWS = 36;
const DENSITY = 0.32;
const STEP_MS = 110;
const MAX_GEN = 300;
const RESEED_HOLD_MS = 900;

// Vivid field gradient swept left→right, hues borrowed from the deck palette.
const LIFE_RAMP = ["#3dffb4", "#18e0c7", "#4fd0ff", "#7a5cff", "#ff5ca8"];
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

type LifeSimulation = {
  grid: LifeGrid;
  prev: LifeGrid;
  prev2: LifeGrid;
  generation: number;
  owed: number;
  holdLeft: number;
};

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function LifeSlide() {
  const lifecycle = useSlideLifecycle();
  // Hosts that predate viewport lifecycle activity intentionally retain their
  // former behavior until they opt in.
  const resourceActive = lifecycle.isResourceActive !== false;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tallyRef = useRef<HTMLParagraphElement | null>(null);
  const simulationRef = useRef<LifeSimulation | null>(null);

  useEffect(() => {
    if (!resourceActive) {
      return;
    }

    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return; // no 2D context (e.g. jsdom) — render the shell, animate nothing
    }

    const columnColor = Array.from({ length: COLS }, (_, x) =>
      sampleRamp(LIFE_RAMP, x / (COLS - 1)),
    );

    let width = 0;
    let height = 0;
    let cell = 0;
    let dirty = false;

    // One pre-rendered glow per column colour. Blurring live cost a separate
    // shadow pass per living cell — ~130ms a frame for a typical soup, which
    // saturated a core and stuttered every canvas transition around it. Baking
    // the identical rounded rect + shadow once per resize turns a frame into
    // ~700 blits of a small sprite instead.
    let sprites: HTMLCanvasElement[] = [];
    let spriteSize = 0;
    let spriteMargin = 0;

    const buildSprites = () => {
      const pad = cell * 0.14;
      const side = cell - pad * 2;
      if (side <= 0) {
        sprites = [];
        return;
      }
      const radius = Math.max(1, side * 0.3);
      const blur = cell * 0.85;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // The shadow reaches roughly `blur` past the shape; half again clears its tail.
      spriteMargin = Math.ceil(blur * 1.5);
      spriteSize = Math.ceil(side + spriteMargin * 2);
      sprites = columnColor.map((color) => {
        const sprite = document.createElement("canvas");
        sprite.width = Math.round(spriteSize * dpr);
        sprite.height = Math.round(spriteSize * dpr);
        const sctx = sprite.getContext("2d");
        if (sctx) {
          sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          sctx.shadowBlur = blur;
          sctx.shadowColor = color;
          sctx.fillStyle = color;
          roundRectPath(sctx, spriteMargin, spriteMargin, side, side, radius);
          sctx.fill();
        }
        return sprite;
      });
    };

    const measure = () => {
      // Layout space, not screen space (see BounceSlide/Flow/Plasma): stay at
      // native resolution and let the canvas plane scale the composite.
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, host.clientHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = Math.min(width / COLS, height / ROWS);
      buildSprites();
    };

    const simulation = simulationRef.current ?? (() => {
      const grid = randomLife(COLS, ROWS, DENSITY, Math.random);
      const created = {
        grid,
        prev: grid,
        prev2: grid,
        generation: 0,
        owed: 0,
        holdLeft: 0,
      };
      simulationRef.current = created;
      return created;
    })();

    const population = (g: LifeGrid) => {
      let count = 0;
      for (const alive of g) {
        if (alive) {
          count += 1;
        }
      }
      return count;
    };

    const same = (a: LifeGrid, b: LifeGrid) => {
      for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) {
          return false;
        }
      }
      return true;
    };

    const updateTally = (pop: number) => {
      const tally = tallyRef.current;
      if (tally) {
        tally.textContent = `gen ${String(simulation.generation).padStart(3, "0")} · pop ${String(pop).padStart(3, "0")}`;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      if (sprites.length === 0) {
        return;
      }
      const pad = cell * 0.14;
      // Each sprite carries its own glow margin, so the blit lands margin-out
      // from where the cell itself starts.
      const ox = (width - cell * COLS) / 2 + pad - spriteMargin;
      const oy = (height - cell * ROWS) / 2 + pad - spriteMargin;
      for (let y = 0; y < ROWS; y += 1) {
        for (let x = 0; x < COLS; x += 1) {
          if (!simulation.grid[y * COLS + x]) {
            continue;
          }
          ctx.drawImage(sprites[x], ox + x * cell, oy + y * cell, spriteSize, spriteSize);
        }
      }
    };

    const reseed = () => {
      simulation.grid = randomLife(COLS, ROWS, DENSITY, Math.random);
      simulation.prev = simulation.grid;
      simulation.prev2 = simulation.grid;
      simulation.generation = 0;
      dirty = true;
      updateTally(population(simulation.grid));
    };

    measure();
    draw();
    updateTally(population(simulation.grid));

    const wantsMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches;

    // One rAF loop rather than a 110ms interval: the interval landed its redraw
    // at an arbitrary point inside the browser's frame budget (and kept firing
    // in a background tab), so neighbouring canvas transitions inherited the
    // stutter. The loop accumulates real time, steps the rule when it owes a
    // generation, and repaints at most once per frame.
    let raf = 0;
    let paintRaf = 0;
    let running = false;
    let last = 0;

    const advance = () => {
      const next = stepLife(simulation.grid, COLS, ROWS);
      simulation.generation += 1;
      const pop = population(next);
      // A run is spent once it dies out, freezes into a still life, locks into
      // a period-two flicker, or simply outlasts the cap.
      const stalled =
        pop === 0 ||
        same(next, simulation.grid) ||
        same(next, simulation.prev2) ||
        simulation.generation >= MAX_GEN;
      simulation.prev2 = simulation.prev;
      simulation.prev = simulation.grid;
      simulation.grid = next;
      dirty = true;
      updateTally(pop);

      if (stalled) {
        // Hold the closing tally for a beat, then a fresh soup.
        simulation.holdLeft = RESEED_HOLD_MS;
        simulation.owed = 0;
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Clamp long gaps (tab switch, debugger) so a resumed loop never
      // fast-forwards a hundred generations in one step.
      const dt = Math.min(250, now - last);
      last = now;

      if (simulation.holdLeft > 0) {
        simulation.holdLeft -= dt;
        if (simulation.holdLeft <= 0) {
          reseed();
        }
      } else {
        simulation.owed += dt;
        while (simulation.owed >= STEP_MS && simulation.holdLeft <= 0) {
          simulation.owed -= STEP_MS;
          advance();
        }
      }

      if (dirty) {
        draw();
        dirty = false;
      }
    };

    const start = () => {
      if (running || !wantsMotion) {
        return;
      }
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    /**
     * Coalesce a repaint into the next frame. The running loop already draws
     * once a frame; when it isn't running (reduced motion, hidden tab) a
     * one-shot carries the paint so a stir still shows up immediately.
     */
    const requestDraw = () => {
      dirty = true;
      if (running || paintRaf !== 0) {
        return;
      }
      paintRaf = requestAnimationFrame(() => {
        paintRaf = 0;
        if (dirty) {
          draw();
          dirty = false;
        }
      });
    };

    if (wantsMotion) {
      start();
      document.addEventListener("visibilitychange", handleVisibility);
    }

    // Paint life under the cursor. Non-capturing (like Flow's stir), so it
    // never steals the canvas's pan/drag gestures; a swept cursor leaves a
    // trail of cells the rule then takes over. Works even when the sim is
    // frozen under reduced-motion — painting redraws immediately.
    const paintAt = (clientX: number, clientY: number) => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height || cell <= 0) {
        return;
      }
      // Screen → layout space (scale-invariant), then layout → grid cell.
      const lx = ((clientX - rect.left) / rect.width) * width;
      const ly = ((clientY - rect.top) / rect.height) * height;
      const ox = (width - cell * COLS) / 2;
      const oy = (height - cell * ROWS) / 2;
      const col = Math.floor((lx - ox) / cell);
      const row = Math.floor((ly - oy) / cell);
      let painted = false;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const cx = col + dx;
          const cy = row + dy;
          if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) {
            simulation.grid[cy * COLS + cx] = true;
            painted = true;
          }
        }
      }
      if (painted) {
        requestDraw();
      }
    };
    const onPointerMove = (event: PointerEvent) => paintAt(event.clientX, event.clientY);
    host.addEventListener("pointermove", onPointerMove);

    const observer = new ResizeObserver(() => {
      measure();
      requestDraw();
    });
    observer.observe(host);

    return () => {
      stop();
      cancelAnimationFrame(paintRaf);
      host.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", handleVisibility);
      observer.disconnect();
    };
  }, [resourceActive]);

  return (
    <div ref={hostRef} className="spectra-slide spectra-life">
      <canvas ref={canvasRef} className="sp-canvas" aria-hidden="true" />
      <div className="sp-grain" aria-hidden="true" />
      <div className="sp-vignette" aria-hidden="true" />
      <p ref={tallyRef} className="sp-life-tally" aria-hidden="true">
        gen 000 · pop 000
      </p>
      <p className="sp-caption">
        <strong>Spectra 03</strong>
        <span>the game of life</span>
      </p>
    </div>
  );
}
