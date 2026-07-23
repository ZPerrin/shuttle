import { beforeEach, describe, expect, it } from "vitest";
import { loadMovableChrome, saveMovableChrome } from "./movableChrome";

const KEY = "shuttle.movableChrome";

describe("movable chrome preference", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to on", () => {
    expect(loadMovableChrome()).toBe(true);
  });

  it("persists off and back on", () => {
    saveMovableChrome(false);
    expect(loadMovableChrome()).toBe(false);
    saveMovableChrome(true);
    expect(loadMovableChrome()).toBe(true);
  });

  it("falls back to the default on a garbage stored value", () => {
    window.localStorage.setItem(KEY, "sideways");
    expect(loadMovableChrome()).toBe(true);
  });
});
