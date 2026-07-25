import { beforeEach, describe, expect, it } from "vitest";
import { clearChromeLayout, loadChromeLayout, saveChromeLayout } from "./chromeLayoutStore";
import { APP_CHROME_ITEM_IDS, defaultAppChromeLayout } from "./appChromeLayout";

const KEY = "shuttle.chromeLayout";

describe("chrome layout store", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns null when nothing is stored", () => {
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("round-trips a saved layout", () => {
    const layout = defaultAppChromeLayout();
    saveChromeLayout(layout);
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toEqual(layout);
  });

  it("degrades malformed JSON to null", () => {
    window.localStorage.setItem(KEY, "not json {");
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("degrades a payload with the wrong shape to null", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ rails: "nope" }));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
    window.localStorage.setItem(KEY, JSON.stringify([1, 2, 3]));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("degrades a layout naming an unknown item id to null", () => {
    const layout = defaultAppChromeLayout();
    layout.rails[0].itemIds.push("dock"); // test-bench-only, not an app id
    window.localStorage.setItem(KEY, JSON.stringify(layout));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("degrades an item appearing on two rails to null", () => {
    const layout = defaultAppChromeLayout();
    layout.rails[1].itemIds.push("command"); // command already lives on rails[0]
    window.localStorage.setItem(KEY, JSON.stringify(layout));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("degrades duplicate rail ids to null", () => {
    const layout = defaultAppChromeLayout();
    layout.rails[1].id = layout.rails[0].id;
    window.localStorage.setItem(KEY, JSON.stringify(layout));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("degrades an out-of-range or non-finite offset to null", () => {
    const layout = defaultAppChromeLayout();
    layout.rails[1].offset = 1.4;
    window.localStorage.setItem(KEY, JSON.stringify(layout));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });

  it("normalizes a stale stored \"bank\" mode to \"strip\"", () => {
    const layout = defaultAppChromeLayout();
    layout.rails[0].mode = "bank";
    window.localStorage.setItem(KEY, JSON.stringify(layout));
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)?.rails[0].mode).toBe("strip");
  });

  it("clears", () => {
    saveChromeLayout(defaultAppChromeLayout());
    clearChromeLayout();
    expect(loadChromeLayout(APP_CHROME_ITEM_IDS)).toBeNull();
  });
});
