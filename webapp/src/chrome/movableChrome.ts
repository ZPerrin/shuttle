import { useCallback, useState } from "react";

/**
 * movableChrome — whether the chrome grows drag grips at all. Default ON
 * (operator decision 2026-07-21): the graduated chrome ships movable, and the
 * Settings drawer's "Movable chrome" row is the off-switch. Persisted like
 * shuttle.theme; a garbage stored value falls back to the default.
 */

const STORAGE_KEY = "shuttle.movableChrome";

export function loadMovableChrome(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "on") {
      return true;
    }
    if (stored === "off") {
      return false;
    }
  } catch {
    // Storage unavailable — run with the default.
  }
  return true;
}

export function saveMovableChrome(movable: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, movable ? "on" : "off");
  } catch {
    // Ignore storage failures; the in-memory state still applies.
  }
}

/** The preference as React state: reads once at mount, persists on toggle. */
export function useMovableChrome(): { movable: boolean; toggleMovable: () => void } {
  const [movable, setMovable] = useState<boolean>(loadMovableChrome);
  const toggleMovable = useCallback(() => {
    setMovable((current) => {
      const next = !current;
      saveMovableChrome(next);
      return next;
    });
  }, []);
  return { movable, toggleMovable };
}
