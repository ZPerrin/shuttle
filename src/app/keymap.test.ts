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
    expect(commandForKeyboardEvent(keyboardEvent({ key: "c" }))).toBe("palette.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "C" }))).toBe("palette.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true }))).toBe("palette.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "K", ctrlKey: true }))).toBe("palette.toggle");
  });

  it("maps canvas-native pilot action keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "n" }))).toBe("scene.create.summon");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "F" }))).toBe("scene.frame.current");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "r" }))).toBe("route.append.current");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "s" }))).toBe("deck.stack.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "j" }))).toBe("jump.summon");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Escape" }))).toBe("summon.dismiss");
  });

  it("maps scene focus navigation keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowRight" }))).toBe("scene.focus.next");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowLeft" }))).toBe("scene.focus.previous");
  });

  it("maps the global slide-search key", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "o" }))).toBe("search.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "O" }))).toBe("search.toggle");
  });

  it("maps the bracket keys to route reordering", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "[" }))).toBe("route.move.earlier");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "]" }))).toBe("route.move.later");
  });

  it("ignores bracket keys held with a modifier", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "[", metaKey: true }))).toBeNull();
  });

  it("does not trigger canvas hotkeys while typing in fields", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");

    expect(commandForKeyboardEvent(keyboardEvent({ key: "n", target: input }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "f", target: textarea }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Escape", target: input }))).toBe(
      "summon.dismiss",
    );
    expect(
      commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true, target: input })),
    ).toBe("palette.toggle");
  });

  it("leaves browser shortcuts alone when a modifier is held", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "r", metaKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "-", ctrlKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "0", metaKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "n", altKey: true }))).toBeNull();
  });

  it("returns null for unmapped keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Tab" }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "M" }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "E" }))).toBeNull();
  });
});
