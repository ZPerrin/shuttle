import { describe, expect, it } from "vitest";
import { commandCatalog } from "./commands";

describe("commands", () => {
  it("exports the command catalog in the expected order", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "canvas.focus.slide",
      "deck.expand.toggle",
      "arrange.column",
      "arrange.row",
      "arrange.grid",
      "arrange.free",
      "nav.left",
      "nav.right",
      "nav.up",
      "nav.down",
      "slide.create",
      "slide.frame.current",
      "content.delete",
      "surface.command",
      "surface.map",
      "surface.search",
      "surface.export",
      "surface.settings",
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
      { id: "canvas.focus.slide", label: "Focus slide", shortcut: "[", group: "canvas" },
      { id: "deck.expand.toggle", label: "Expand/collapse deck", shortcut: "E / ↵", group: "canvas" },
      { id: "arrange.column", label: "Arrange decks: column", shortcut: "1", group: "canvas" },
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
      { id: "content.delete", label: "Delete selected content", shortcut: "Del", group: "compose" },
      { id: "surface.command", label: "Command index", shortcut: "C", group: "surfaces" },
      { id: "surface.map", label: "Map", shortcut: "M", group: "surfaces" },
      { id: "surface.search", label: "Search slides", shortcut: "S", group: "surfaces" },
      { id: "surface.export", label: "Export deck…", shortcut: "X", group: "surfaces" },
      { id: "surface.settings", label: "Settings", shortcut: "T", group: "surfaces" },
      { id: "surface.dismiss", label: "Dismiss", shortcut: "Esc", group: "surfaces" },
      { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\", group: "chrome" },
      { id: "chrome.theme.toggle", label: "Toggle dark mode", shortcut: "]", group: "chrome" },
    ]);
  });

  it("gives the settings command a palette row (the palette derives from commands.ts)", () => {
    const settingsRow = commandCatalog.find((command) => command.id === "surface.settings");

    expect(settingsRow).toEqual({
      id: "surface.settings",
      label: "Settings",
      shortcut: "T",
      group: "surfaces",
    });
  });
});
