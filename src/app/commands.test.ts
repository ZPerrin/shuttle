import { describe, expect, it } from "vitest";
import { commandCatalog, getCommandById } from "./commands";

describe("commands", () => {
  it("exports the command catalog in the expected order", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "canvas.overview",
      "search.toggle",
      "chrome.toggle",
      "palette.toggle",
      "slide.create",
      "slide.frame.current",
      "route.append.current",
      "route.move.earlier",
      "route.move.later",
      "route.remove.current",
      "deck.stack.toggle",
      "jump.summon",
      "summon.dismiss",
      "slide.focus.next",
      "slide.focus.previous",
    ]);
  });

  it("defines the labels and shortcuts used by the workbench", () => {
    expect(commandCatalog).toEqual([
      { id: "zoom.in", label: "Zoom in", shortcut: "=" },
      { id: "zoom.out", label: "Zoom out", shortcut: "-" },
      { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
      { id: "canvas.overview", label: "Fit global scene" },
      { id: "search.toggle", label: "Search global slides", shortcut: "O" },
      { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
      { id: "palette.toggle", label: "Command palette", shortcut: "C" },
      { id: "slide.create", label: "Create slide", shortcut: "N" },
      { id: "slide.frame.current", label: "Toggle presentation scene", shortcut: "F" },
      { id: "route.append.current", label: "Add frame to route", shortcut: "R" },
      { id: "route.move.earlier", label: "Move route stop earlier", shortcut: "[" },
      { id: "route.move.later", label: "Move route stop later", shortcut: "]" },
      { id: "route.remove.current", label: "Remove stop from route", shortcut: "—" },
      { id: "deck.stack.toggle", label: "Stack/unstack deck", shortcut: "S" },
      { id: "jump.summon", label: "Jump", shortcut: "J" },
      { id: "summon.dismiss", label: "Dismiss overlay", shortcut: "Esc" },
      { id: "slide.focus.next", label: "Focus next slide", shortcut: "Right" },
      { id: "slide.focus.previous", label: "Focus previous slide", shortcut: "Left" },
    ]);
  });

  it("returns a command by id when it exists", () => {
    expect(getCommandById("palette.toggle")).toEqual({
      id: "palette.toggle",
      label: "Command palette",
      shortcut: "C",
    });
  });

  it("returns undefined for unknown command ids", () => {
    expect(getCommandById("missing.command")).toBeUndefined();
  });
});
