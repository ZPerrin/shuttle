import { describe, expect, it } from "vitest";
import { commandForKeyboardEvent } from "./keymap";

function keyboardEvent(input: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    key: "",
    metaKey: false,
    ctrlKey: false,
    ...input,
  } as KeyboardEvent;
}

describe("keymap", () => {
  it("maps zoom and reset keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "=" }))).toBe("zoom.in");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "+" }))).toBe("zoom.in");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "-" }))).toBe("zoom.out");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "0" }))).toBe("canvas.reset");
  });

  it("maps chrome and palette toggles", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "\\" }))).toBe("chrome.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true }))).toBe("palette.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "K", ctrlKey: true }))).toBe("palette.toggle");
  });

  it("maps scene focus navigation keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowRight" }))).toBe("scene.focus.next");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowLeft" }))).toBe("scene.focus.previous");
  });

  it("returns null for unmapped keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Escape" }))).toBeNull();
  });
});
