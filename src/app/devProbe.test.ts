import { afterEach, describe, expect, it } from "vitest";
import { installDevProbe, type ShuttleProbe } from "./devProbe";

function stubProbe(overrides: Partial<ShuttleProbe> = {}): ShuttleProbe {
  return {
    census: () => ({
      scene: "canvas",
      activeSlideId: "a1",
      activeFrameId: null,
      activeDeckId: "alpha",
      layoutMode: "stack",
      mountedSlideIds: ["a1"],
      viewport: { x: 0, y: 0, scale: 1 },
    }),
    address: () => "?slide=a1",
    addressFor: () => null,
    ...overrides,
  };
}

describe("installDevProbe", () => {
  afterEach(() => {
    delete window.__shuttle;
  });

  it("installs and uninstalls the probe", () => {
    const uninstall = installDevProbe(stubProbe());
    expect(window.__shuttle?.address()).toBe("?slide=a1");
    uninstall();
    expect(window.__shuttle).toBeUndefined();
  });

  it("a stale uninstall never removes a newer probe", () => {
    const first = installDevProbe(stubProbe());
    installDevProbe(stubProbe({ address: () => "?slide=a2" }));
    first();
    expect(window.__shuttle?.address()).toBe("?slide=a2");
  });
});
