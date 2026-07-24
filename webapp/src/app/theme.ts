export type ThemePreference = "light" | "dark";

const STORAGE_KEY = "shuttle.theme";

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "light" || value === "dark";
}

function prefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function loadTheme(): ThemePreference {
  if (typeof window === "undefined") {
    return "light";
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (isThemePreference(stored)) {
      return stored;
    }
  } catch {
    // Storage may be unavailable (private browsing, disabled cookies, etc.);
    // fall through to the media-query default.
  }

  return prefersDark() ? "dark" : "light";
}

export function applyTheme(theme: ThemePreference): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures; the in-memory DOM state still reflects the theme.
    }
  }
}

export function currentTheme(): ThemePreference {
  if (typeof document === "undefined") {
    return "light";
  }

  const value = document.documentElement.dataset.theme;

  return isThemePreference(value ?? null) ? (value as ThemePreference) : "light";
}

export function toggleTheme(): ThemePreference {
  const next: ThemePreference = currentTheme() === "dark" ? "light" : "dark";
  applyTheme(next);

  return next;
}
