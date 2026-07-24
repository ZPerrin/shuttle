import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })) as unknown as typeof window.matchMedia;
}

// jsdom ships no ResizeObserver; canvas-backed slides (e.g. spectra) construct
// one on mount. A no-op stub lets those slides render under the test env.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// jsdom has no canvas backend and logs a "Not implemented" warning every time
// getContext() is called. Canvas-backed slides already treat a null context
// as "no rendering available" (e.g. spectra's LifeSlide/PlasmaSlide, the-lab's
// AttentionLayer), so returning null here silences the noise without
// changing any test's observable behavior.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}
