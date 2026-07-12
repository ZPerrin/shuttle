import { useEffect, useRef, useState } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Live prefers-reduced-motion flag; safe under jsdom. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

  return reduced;
}

/**
 * The one rAF loop a scene is allowed: integrates `rate` over real time into
 * an accumulated value. Rate changes apply continuously (no phase jumps),
 * the loop pauses while the document is hidden or `running` is false, and it
 * cleans up on unmount.
 */
export function useIntegratedValue(running: boolean, rate: number): number {
  const [value, setValue] = useState(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const accumulatedRef = useRef(0);

  useEffect(() => {
    if (!running || typeof requestAnimationFrame !== "function") {
      return;
    }

    let frame = 0;
    let last: number | null = null;

    const tick = (now: number) => {
      if (last !== null) {
        // Clamp long gaps (tab switches, debugger) to keep motion continuous.
        const dt = Math.min((now - last) / 1000, 0.1);
        accumulatedRef.current += rateRef.current * dt;
        setValue(accumulatedRef.current);
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (frame === 0) {
        last = null;
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) {
      start();
    }
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [running]);

  return value;
}
