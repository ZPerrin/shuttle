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
    expect(commandForKeyboardEvent(keyboardEvent({ key: "c" }))).toBe("palette.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "C" }))).toBe("palette.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true }))).toBe("palette.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "K", ctrlKey: true }))).toBe("palette.command");
  });

  it("maps canvas-native pilot action keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "n" }))).toBe("slide.create");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "F" }))).toBe("slide.frame.current");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "r" }))).toBe("route.append.current");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "s" }))).toBe("deck.stack.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Escape" }))).toBe("palette.dismiss");
  });

  it("maps slide focus navigation keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowRight" }))).toBe("slide.focus.next");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowLeft" }))).toBe("slide.focus.previous");
  });

  it("maps the global slide-search key", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "o" }))).toBe("palette.search");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "O" }))).toBe("palette.search");
  });

  it("maps the Export Palette summon key in either case", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "e" }))).toBe("deck.export");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "E" }))).toBe("deck.export");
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
      "palette.dismiss",
    );
    expect(
      commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true, target: input })),
    ).toBe("palette.command");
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
    expect(commandForKeyboardEvent(keyboardEvent({ key: "G" }))).toBeNull();
  });
});
