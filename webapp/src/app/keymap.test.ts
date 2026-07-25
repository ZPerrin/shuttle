import { describe, expect, it } from "vitest";
import { keybindings } from "./commands";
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
    expect(commandForKeyboardEvent(keyboardEvent({ key: "c" }))).toBe("surface.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "C" }))).toBe("surface.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true }))).toBe("surface.command");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "K", ctrlKey: true }))).toBe("surface.command");
  });

  it("maps canvas-native pilot action keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "n" }))).toBe("slide.create");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "F" }))).toBe("slide.frame.current");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Delete" }))).toBe("content.delete");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "s" }))).toBe("surface.search");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Escape" }))).toBe("surface.dismiss");
  });

  it("maps arrow keys to spatial navigation", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowRight" }))).toBe("nav.right");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowLeft" }))).toBe("nav.left");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowUp" }))).toBe("nav.up");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "ArrowDown" }))).toBe("nav.down");
  });

  it("maps the global map key", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "m" }))).toBe("surface.map");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "M" }))).toBe("surface.map");
  });

  it("maps the Export Palette summon key in either case", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "x" }))).toBe("surface.export");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "X" }))).toBe("surface.export");
  });

  it("maps deck expand/collapse keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "e" }))).toBe("deck.expand.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "E" }))).toBe("deck.expand.toggle");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Enter" }))).toBe("deck.expand.toggle");
  });

  it("maps the focus-slide and theme-toggle bracket keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "[" }))).toBe("canvas.focus.slide");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "]" }))).toBe("chrome.theme.toggle");
  });

  it("maps the settings summon key in either case", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "t" }))).toBe("surface.settings");
    expect(commandForKeyboardEvent(keyboardEvent({ key: "T" }))).toBe("surface.settings");
  });

  it("returns null for the retired route keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "o" }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "O" }))).toBeNull();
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
      "surface.dismiss",
    );
    expect(
      commandForKeyboardEvent(keyboardEvent({ key: "k", metaKey: true, target: input })),
    ).toBe("surface.command");
  });

  it("leaves browser shortcuts alone when a modifier is held", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "r", metaKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "-", ctrlKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "0", metaKey: true }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "n", altKey: true }))).toBeNull();
  });

  it("returns null for unmapped keys", () => {
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Tab" }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "Q" }))).toBeNull();
    expect(commandForKeyboardEvent(keyboardEvent({ key: "G" }))).toBeNull();
  });

  it("derives every plain-path key in the shared keybindings table back to its own command", () => {
    // Guards against the runtime keymap and the commands.ts table drifting
    // apart: every `keys` entry in the shared table must resolve, via
    // commandForKeyboardEvent, back to the command that declares it.
    for (const entry of keybindings) {
      for (const key of entry.keys ?? []) {
        expect(commandForKeyboardEvent(keyboardEvent({ key }))).toBe(entry.id);
      }
    }
  });

  it("derives the always- and mod-triggered keys in the shared table back to their commands", () => {
    for (const entry of keybindings) {
      if (entry.always !== undefined) {
        expect(commandForKeyboardEvent(keyboardEvent({ key: entry.always }))).toBe(entry.id);
      }

      if (entry.mod !== undefined) {
        expect(
          commandForKeyboardEvent(keyboardEvent({ key: entry.mod, metaKey: true })),
        ).toBe(entry.id);
        expect(
          commandForKeyboardEvent(keyboardEvent({ key: entry.mod.toUpperCase(), ctrlKey: true })),
        ).toBe(entry.id);
      }
    }
  });
});
