const STORAGE_KEY = "shuttle.attention";

export type AttentionPreference = "on" | "off";

function isAttentionPreference(value: string | null): value is AttentionPreference {
  return value === "on" || value === "off";
}

export function storedAttention(): AttentionPreference {
  if (typeof window === "undefined") {
    return "on";
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (isAttentionPreference(stored)) {
      return stored;
    }
  } catch {
    // Storage may be unavailable (private browsing, disabled cookies, etc.);
    // fall through to the default.
  }

  return "on";
}

export function setStoredAttention(pref: AttentionPreference): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Ignore storage failures; the in-memory preference still applies.
  }
}
