/**
 * Dev-only automation probe. Installed on window.__shuttle so an agent can
 * read state and mint deep links instead of deriving them. Never present in
 * artifact builds: the installer is a no-op outside dev.
 */
export type ShuttleCensus = {
  scene: "canvas" | "presentation";
  activeSlideId: string;
  activeFrameId: string | null;
  activeDeckId: string;
  layoutMode: string;
  mountedSlideIds: string[];
  viewport: { x: number; y: number; scale: number };
};

export type ShuttleProbe = {
  census(): ShuttleCensus;
  address(): string;
  addressFor(id: string): string | null;
};

declare global {
  interface Window {
    __shuttle?: ShuttleProbe;
  }
}

export function installDevProbe(probe: ShuttleProbe): () => void {
  if (!import.meta.env.DEV) {
    return () => {};
  }

  window.__shuttle = probe;
  return () => {
    if (window.__shuttle === probe) {
      delete window.__shuttle;
    }
  };
}
