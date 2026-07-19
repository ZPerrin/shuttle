const STORAGE_KEY = "shuttle.motion";

export type MotionPreference = "full" | "reduced";

function isMotionPreference(value: string | null): value is MotionPreference {
  return value === "full" || value === "reduced";
}

export function storedMotion(): MotionPreference {
  if (typeof window === "undefined") {
    return "full";
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (isMotionPreference(stored)) {
      return stored;
    }
  } catch {
    // Storage may be unavailable (private browsing, disabled cookies, etc.);
    // fall through to the default.
  }

  return "full";
}

export function setStoredMotion(pref: MotionPreference): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Ignore storage failures; the in-memory preference still applies.
  }
}

export function motionReduced(): boolean {
  return storedMotion() === "reduced";
}

/**
 * The one reduced-motion predicate the canvas honors: the OS media query OR the
 * settings-drawer preference. Every motion consumer (viewport flights, the gaze
 * blob, the route graph) reads this so a stored preference is never ignored.
 */
export function reducedMotionActive(): boolean {
  const mediaReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return mediaReduced || motionReduced();
}
