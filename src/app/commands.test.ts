import { describe, expect, it } from "vitest";
import { commandCatalog, getCommandById } from "./commands";

describe("commands", () => {
  it("exports the command catalog in the expected order", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "canvas.overview",
      "deck.expand.toggle",
      "arrange.stack",
      "arrange.row",
      "arrange.grid",
      "arrange.free",
      "nav.left",
      "nav.right",
      "nav.up",
      "nav.down",
      "slide.create",
      "slide.frame.current",
      "surface.command",
      "surface.readout",
      "surface.search",
      "surface.export",
      "surface.dismiss",
      "chrome.toggle",
      "chrome.theme.toggle",
    ]);
  });

  it("defines the labels and shortcuts used by the app", () => {
    expect(commandCatalog).toEqual([
      { id: "zoom.in", label: "Zoom in", shortcut: "=", group: "canvas" },
      { id: "zoom.out", label: "Zoom out", shortcut: "-", group: "canvas" },
      { id: "canvas.reset", label: "Reset canvas", shortcut: "0", group: "canvas" },
      { id: "canvas.overview", label: "Fit canvas scene", group: "canvas" },
      { id: "deck.expand.toggle", label: "Expand/collapse deck", shortcut: "E / ↵", group: "canvas" },
      { id: "arrange.stack", label: "Arrange decks: stack", shortcut: "1", group: "canvas" },
      { id: "arrange.row", label: "Arrange decks: row", shortcut: "2", group: "canvas" },
      { id: "arrange.grid", label: "Arrange decks: grid", shortcut: "3", group: "canvas" },
      { id: "arrange.free", label: "Arrange decks: free", shortcut: "4", group: "canvas" },
      { id: "nav.left", label: "Navigate left", shortcut: "←", group: "canvas" },
      { id: "nav.right", label: "Navigate right", shortcut: "→", group: "canvas" },
      { id: "nav.up", label: "Navigate up", shortcut: "↑", group: "canvas" },
      { id: "nav.down", label: "Navigate down", shortcut: "↓", group: "canvas" },
      { id: "slide.create", label: "Create slide", shortcut: "N", group: "compose" },
      {
        id: "slide.frame.current",
        label: "Toggle presentation scene",
        shortcut: "F",
        group: "compose",
      },
      { id: "surface.command", label: "Command index", shortcut: "C", group: "surfaces" },
      { id: "surface.readout", label: "Readout", shortcut: "R", group: "surfaces" },
      { id: "surface.search", label: "Search slides", shortcut: "S", group: "surfaces" },
      { id: "surface.export", label: "Export deck…", shortcut: "X", group: "surfaces" },
      { id: "surface.dismiss", label: "Dismiss", shortcut: "Esc", group: "surfaces" },
      { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\", group: "chrome" },
      { id: "chrome.theme.toggle", label: "Toggle dark mode", group: "chrome" },
    ]);
  });

  it("returns a command by id when it exists", () => {
    expect(getCommandById("surface.command")).toEqual({
      id: "surface.command",
      label: "Command index",
      shortcut: "C",
      group: "surfaces",
    });
  });

  it("returns undefined for unknown command ids", () => {
    expect(getCommandById("missing.command")).toBeUndefined();
  });
});
