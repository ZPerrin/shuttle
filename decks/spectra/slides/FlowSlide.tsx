import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { curl2 } from "./noise";
import { rgba, sampleRamp } from "./palette";
import { mulberry32 } from "./rng";
import "./spectra.css";

const FLOW_BG = "#04070f";
const FLOW_RAMP = ["#16295e", "#2456c4", "#1fa4c8", "#2fe0ae", "#b8f27e", "#f7e8a0"];
const NOISE_SEED = 77;
const NOISE_SCALE = 0.0021;
const COLOR_BUCKETS = 32;
const POINTER_RADIUS = 130;

type Particle = {
  x: number;
  y: number;
  px: number;
  py: number;
  hue: number;
  pace: number;
};

/** Triangle wave so palette drift cycles without a hard wrap. */
const cycle = (t: number) => 1 - Math.abs(1 - 2 * (t - Math.floor(t)));

/**
 * SPECTRA 02 — canvas 2D at full tilt. Up to ~2000 particles ride the curl
 * of a fractal noise field; additive strokes over a translucent fade build
 * luminous trails, the palette drifts slowly, and the pointer stirs the
 * current. One rAF loop, paused while hidden, torn down on unmount. Under
 * reduced motion the same field is drawn once as static streamlines.
 */
export function FlowSlide() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    let width = 0;
    let height = 0;
    let raf = 0;
    let running = false;
    let time = 0;
    let last = 0;
    let particles: Particle[] = [];
    const pointer = { x: 0, y: 0, active: false };

    const bucketColors = Array.from({ length: COLOR_BUCKETS }, (_, i) =>
      rgba(sampleRamp(FLOW_RAMP, i / (COLOR_BUCKETS - 1)), 0.26),
    );

    const size = () => {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const paintBase = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = FLOW_BG;
      ctx.fillRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(
        width * 0.32,
        height * 0.3,
        0,
        width * 0.32,
        height * 0.3,
        Math.max(width, height) * 0.7,
      );
      glow.addColorStop(0, "rgba(31, 74, 138, 0.30)");
      glow.addColorStop(1, "rgba(4, 7, 15, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    };

    const paintVignette = () => {
      ctx.globalCompositeOperation = "source-over";
      const vignette = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.32,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.74,
      );
      vignette.addColorStop(0, "rgba(2, 4, 9, 0)");
      vignette.addColorStop(1, "rgba(2, 4, 9, 0.62)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
    };

    /** Reduced-motion still: long streamlines traced through the same field. */
    const paintStill = () => {
      paintBase();
      const rng = mulberry32(0xf10a);
      const lines = Math.min(320, Math.max(80, Math.round((width * height) / 1600)));
      ctx.lineCap = "round";
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < lines; i += 1) {
        let x = rng() * width;
        let y = rng() * height;
        const tint = rng();
        ctx.strokeStyle = rgba(sampleRamp(FLOW_RAMP, tint), 0.4);
        ctx.lineWidth = 0.7 + tint * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const steps = 90 + Math.floor(rng() * 70);
        for (let s = 0; s < steps; s += 1) {
          const v = curl2(x * NOISE_SCALE, y * NOISE_SCALE, NOISE_SEED);
          const len = Math.hypot(v.x, v.y) || 1;
          x += (v.x / len) * 2.6;
          y += (v.y / len) * 2.6;
          if (x < -10 || x > width + 10 || y < -10 || y > height + 10) {
            break;
          }
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      paintVignette();
    };

    const spawn = () => {
      const count = Math.round(Math.min(2000, Math.max(500, (width * height) / 260)));
      const rng = mulberry32(0xf70e);
      particles = Array.from({ length: count }, () => {
        const x = rng() * width;
        const y = rng() * height;
        return { x, y, px: x, py: y, hue: rng(), pace: rng() };
      });
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      time += dt;

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = rgba(FLOW_BG, 0.055);
      ctx.fillRect(0, 0, width, height);

      const buckets: number[][] = Array.from({ length: COLOR_BUCKETS }, () => []);
      const drift = time * 0.012;
      for (const p of particles) {
        // Two octaves keep the per-frame field cheap; the still uses three.
        const v = curl2(
          p.x * NOISE_SCALE + time * 0.045,
          p.y * NOISE_SCALE - time * 0.03,
          NOISE_SEED,
          2,
        );
        const len = Math.hypot(v.x, v.y) || 1;
        const speed = 26 + p.pace * 46;
        let vx = (v.x / len) * speed;
        let vy = (v.y / len) * speed;

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < POINTER_RADIUS * POINTER_RADIUS) {
            const d = Math.sqrt(d2) || 1;
            const k = 1 - d / POINTER_RADIUS;
            vx += (-dy / d) * 320 * k + (dx / d) * 54 * k;
            vy += (dx / d) * 320 * k + (dy / d) * 54 * k;
          }
        }

        p.px = p.x;
        p.py = p.y;
        p.x += vx * dt;
        p.y += vy * dt;

        // Wrap so density stays even; snap the tail to avoid cross-canvas streaks.
        let wrapped = false;
        if (p.x < -8) {
          p.x += width + 16;
          wrapped = true;
        } else if (p.x > width + 8) {
          p.x -= width + 16;
          wrapped = true;
        }
        if (p.y < -8) {
          p.y += height + 16;
          wrapped = true;
        } else if (p.y > height + 8) {
          p.y -= height + 16;
          wrapped = true;
        }
        if (wrapped) {
          p.px = p.x;
          p.py = p.y;
          continue;
        }

        const bucket = Math.min(
          COLOR_BUCKETS - 1,
          Math.floor(cycle(p.hue + drift) * COLOR_BUCKETS),
        );
        buckets[bucket].push(p.px, p.py, p.x, p.y);
      }

      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 1.05;
      ctx.lineCap = "round";
      for (let b = 0; b < COLOR_BUCKETS; b += 1) {
        const segments = buckets[b];
        if (segments.length === 0) {
          continue;
        }
        ctx.strokeStyle = bucketColors[b];
        ctx.beginPath();
        for (let s = 0; s < segments.length; s += 4) {
          ctx.moveTo(segments[s], segments[s + 1]);
          ctx.lineTo(segments[s + 2], segments[s + 3]);
        }
        ctx.stroke();
      }
    };

    const start = () => {
      if (running) {
        return;
      }
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else if (!reduce) {
        start();
      }
    };

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const rebuild = () => {
      size();
      if (reduce) {
        paintStill();
      } else {
        paintBase();
        spawn();
      }
    };

    rebuild();
    const observer = new ResizeObserver(rebuild);
    observer.observe(host);

    if (!reduce) {
      start();
      document.addEventListener("visibilitychange", handleVisibility);
      host.addEventListener("pointermove", handlePointerMove);
      host.addEventListener("pointerleave", handlePointerLeave);
    }

    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      host.removeEventListener("pointermove", handlePointerMove);
      host.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, [reduce]);

  return (
    <div ref={hostRef} className="spectra-slide spectra-flow">
      <canvas ref={canvasRef} className="sp-canvas" aria-hidden="true" />
      <div className="sp-grain" aria-hidden="true" />
      <p className="sp-caption sp-caption-light">
        <strong>Spectra 02</strong>
        <span>canvas curl-noise flow</span>
      </p>
    </div>
  );
}
