import { describe, expect, it } from "vitest";
import { commandCatalog, getCommandById } from "./commands";

describe("commands", () => {
  it("exports the command catalog in the expected order", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "canvas.overview",
      "surface.search",
      "chrome.toggle",
      "surface.command",
      "slide.create",
      "slide.frame.current",
      "deck.stack.toggle",
      "surface.dismiss",
      "slide.focus.next",
      "slide.focus.previous",
      "surface.export",
    ]);
  });

  it("defines the labels and shortcuts used by the app", () => {
    expect(commandCatalog).toEqual([
      { id: "zoom.in", label: "Zoom in", shortcut: "=" },
      { id: "zoom.out", label: "Zoom out", shortcut: "-" },
      { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
      { id: "canvas.overview", label: "Fit canvas scene" },
      { id: "surface.search", label: "Search slides", shortcut: "O" },
      { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
      { id: "surface.command", label: "Command palette", shortcut: "C" },
      { id: "slide.create", label: "Create slide", shortcut: "N" },
      { id: "slide.frame.current", label: "Toggle presentation scene", shortcut: "F" },
      { id: "deck.stack.toggle", label: "Stack/unstack deck", shortcut: "S" },
      { id: "surface.dismiss", label: "Dismiss palette", shortcut: "Esc" },
      { id: "slide.focus.next", label: "Focus next slide", shortcut: "Right" },
      { id: "slide.focus.previous", label: "Focus previous slide", shortcut: "Left" },
      { id: "surface.export", label: "Export deck…", shortcut: "E" },
    ]);
  });

  it("returns a command by id when it exists", () => {
    expect(getCommandById("surface.command")).toEqual({
      id: "surface.command",
      label: "Command palette",
      shortcut: "C",
    });
  });

  it("returns undefined for unknown command ids", () => {
    expect(getCommandById("missing.command")).toBeUndefined();
  });
});
