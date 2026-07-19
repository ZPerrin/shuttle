import { useEffect, useRef } from "react";
import "./spectra.css";
import { sampleRamp } from "./palette";
import { randomLife, stepLife, type LifeGrid } from "./life";

/**
 * SPECTRA 04 — Conway's Game of Life, glowed up and autonomous: a random soup
 * evolves on a timer,
 * a tally counts generation and population, and when a run stalls — dies out,
 * settles into a still life, or locks into a period-two flicker — it holds the
 * final tally for a beat and reseeds. Alive cells glow in a left-to-right
 * palette sweep. The canvas is sized in layout space (see the deck's other
 * slides) so it stays crisp at any canvas zoom, and all motion is gated on
 * prefers-reduced-motion: no-preference — the still frame is one random soup.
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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tallyRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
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
    };

    let grid: LifeGrid = randomLife(COLS, ROWS, DENSITY, Math.random);
    let prev: LifeGrid = grid;
    let prev2: LifeGrid = grid;
    let generation = 0;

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
        tally.textContent = `gen ${String(generation).padStart(3, "0")} · pop ${String(pop).padStart(3, "0")}`;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const ox = (width - cell * COLS) / 2;
      const oy = (height - cell * ROWS) / 2;
      const pad = cell * 0.14;
      const side = cell - pad * 2;
      const radius = Math.max(1, side * 0.3);
      ctx.shadowBlur = cell * 0.85;
      for (let y = 0; y < ROWS; y += 1) {
        for (let x = 0; x < COLS; x += 1) {
          if (!grid[y * COLS + x]) {
            continue;
          }
          const color = columnColor[x];
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          roundRectPath(ctx, ox + x * cell + pad, oy + y * cell + pad, side, side, radius);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    };

    const reseed = () => {
      grid = randomLife(COLS, ROWS, DENSITY, Math.random);
      prev = grid;
      prev2 = grid;
      generation = 0;
      draw();
      updateTally(population(grid));
    };

    measure();
    draw();
    updateTally(population(grid));

    const wantsMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches;

    let timer = 0;
    let holdTimer = 0;
    const advance = () => {
      const next = stepLife(grid, COLS, ROWS);
      generation += 1;
      const pop = population(next);
      // A run is spent once it dies out, freezes into a still life, locks into
      // a period-two flicker, or simply outlasts the cap.
      const stalled =
        pop === 0 || same(next, grid) || same(next, prev2) || generation >= MAX_GEN;
      prev2 = prev;
      prev = grid;
      grid = next;
      draw();
      updateTally(pop);

      if (stalled) {
        window.clearInterval(timer);
        holdTimer = window.setTimeout(() => {
          reseed();
          timer = window.setInterval(advance, STEP_MS);
        }, RESEED_HOLD_MS);
      }
    };

    if (wantsMotion) {
      timer = window.setInterval(advance, STEP_MS);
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
            grid[cy * COLS + cx] = true;
            painted = true;
          }
        }
      }
      if (painted) {
        draw();
      }
    };
    const onPointerMove = (event: PointerEvent) => paintAt(event.clientX, event.clientY);
    host.addEventListener("pointermove", onPointerMove);

    const observer = new ResizeObserver(() => {
      measure();
      draw();
    });
    observer.observe(host);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(holdTimer);
      host.removeEventListener("pointermove", onPointerMove);
      observer.disconnect();
    };
  }, []);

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
