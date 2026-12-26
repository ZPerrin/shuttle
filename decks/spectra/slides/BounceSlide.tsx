import { useEffect, useRef } from "react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import "./spectra.css";

/**
 * SPECTRA 01 — the bouncing DVD logo. A pastiche of the old DVD Video
 * screensaver: a logo drifts at constant velocity, reflects off all four
 * walls, and flips color on every wall hit. The corner is never rigged — it
 * lands there only when the geometry honestly lines up, and when it does a
 * white bloom celebrates the fabled hit. Motion lives entirely under
 * prefers-reduced-motion: no-preference, so the still frame rests the logo
 * mid-stage. Position is mutated straight onto the compositor (transform) and
 * color onto a ref; React never re-renders per frame.
 */

// Vivid flip-colors, in the spirit of the screensaver that recolored on every
// bounce; hues borrowed from the rest of the Spectra deck so it still reads as
// one package.
const FLIP_COLORS = [
  "#3dffb4",
  "#4fd0ff",
  "#7a5cff",
  "#ff5ca8",
  "#ffb03d",
  "#b6ff5c",
  "#18e0c7",
];

// Slow constant speed: about a tenth of the stage's height traversed each
// second. Only direction flips on a wall; the magnitude never changes.
const SPEED_FRACTION = 0.1;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

export function BounceSlide() {
  const lifecycle = useSlideLifecycle();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lifecycle.isActive) {
      return;
    }

    const stage = stageRef.current;
    const logo = logoRef.current;
    if (!stage || !logo) {
      return;
    }

    let colorIndex = 0;
    const setColor = (index: number) => {
      logo.style.color = FLIP_COLORS[index % FLIP_COLORS.length];
    };
    setColor(0);

    let stageW = 0;
    let stageH = 0;
    let logoW = 0;
    let logoH = 0;
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;

    const measure = () => {
      // Layout space, never screen space. The canvas plane applies zoom with a
      // single CSS scale() transform, so getBoundingClientRect would report
      // scaled pixels — and the logo, sized in cqw (layout px), would read as
      // wider than its stage and clamp into a corner, bouncing every frame.
      // clientWidth keeps both in the slide's own unscaled coordinate system,
      // so the drift is correct at any zoom.
      stageW = stage.clientWidth;
      stageH = stage.clientHeight;
      logoW = logo.offsetWidth;
      logoH = logo.offsetHeight;
    };

    const place = () => {
      logo.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    // The deck ethos: no autonomous motion under reduced-motion. Rest the logo
    // dead-center as the still frame and never start the clock.
    const wantsMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches;

    if (!wantsMotion) {
      measure();
      x = Math.max(0, (stageW - logoW) / 2);
      y = Math.max(0, (stageH - logoH) / 2);
      place();
      return;
    }

    measure();
    x = stageW * 0.16;
    y = stageH * 0.24;
    const speed = stageH * SPEED_FRACTION;
    // An off-axis, non-round direction so a corner hit stays a rare, honest
    // coincidence rather than an inevitability.
    vx = speed * 0.63;
    vy = speed * 0.79;
    place();

    let flashTimeout = 0;
    const flash = () => {
      const layer = flashRef.current;
      if (!layer) {
        return;
      }
      layer.style.opacity = "0.9";
      window.clearTimeout(flashTimeout);
      flashTimeout = window.setTimeout(() => {
        layer.style.opacity = "0";
      }, 40);
    };

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      x += vx * dt;
      y += vy * dt;

      const maxX = Math.max(0, stageW - logoW);
      const maxY = Math.max(0, stageH - logoH);
      let hitX = false;
      let hitY = false;
      if (x <= 0) {
        x = 0;
        vx = Math.abs(vx);
        hitX = true;
      } else if (x >= maxX) {
        x = maxX;
        vx = -Math.abs(vx);
        hitX = true;
      }
      if (y <= 0) {
        y = 0;
        vy = Math.abs(vy);
        hitY = true;
      } else if (y >= maxY) {
        y = maxY;
        vy = -Math.abs(vy);
        hitY = true;
      }

      if (hitX || hitY) {
        colorIndex += 1;
        setColor(colorIndex);
      }
      if (hitX && hitY) {
        flash();
      }

      place();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // Keep the logo inside the stage across a resize by carrying its
    // fractional position, then re-clamping.
    const observer = new ResizeObserver(() => {
      const fx = stageW ? x / stageW : 0;
      const fy = stageH ? y / stageH : 0;
      measure();
      x = Math.min(Math.max(0, fx * stageW), Math.max(0, stageW - logoW));
      y = Math.min(Math.max(0, fy * stageH), Math.max(0, stageH - logoH));
      place();
    });
    observer.observe(stage);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.clearTimeout(flashTimeout);
    };
  }, [lifecycle.isActive]);

  return (
    <div ref={stageRef} className="spectra-slide spectra-bounce">
      <div ref={flashRef} className="sp-dvd-flash" aria-hidden="true" />
      <div ref={logoRef} className="sp-dvd-logo" aria-hidden="true">
        <svg className="sp-dvd-svg" viewBox="0 0 240 120" role="img" aria-label="DVD logo">
          {/* The signature swoosh: a tilted elliptical ring the letters sit in. */}
          <ellipse
            cx="120"
            cy="47"
            rx="106"
            ry="30"
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            transform="rotate(-9 120 47)"
            opacity="0.9"
          />
          <text
            x="120"
            y="66"
            textAnchor="middle"
            fontFamily='var(--shuttle-type-display-family, "Avenir Next", "Segoe UI", system-ui, sans-serif)'
            fontSize="60"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="-4"
            fill="currentColor"
          >
            DVD
          </text>
          <g transform="translate(120 96)">
            <rect x="-36" y="-11" width="72" height="21" rx="4" fill="currentColor" />
            <text
              x="0"
              y="5"
              textAnchor="middle"
              fontFamily="var(--shuttle-type-mono-family, ui-monospace, monospace)"
              fontSize="13"
              fontWeight="700"
              letterSpacing="4"
              fill="#05060d"
            >
              VIDEO
            </text>
          </g>
        </svg>
      </div>
      <div className="sp-grain" aria-hidden="true" />
      <div className="sp-vignette" aria-hidden="true" />
      <p className="sp-caption">
        <strong>Spectra 01</strong>
        <span>constant velocity</span>
      </p>
    </div>
  );
}
