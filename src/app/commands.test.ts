import { describe, expect, it } from "vitest";
import { commandCatalog, getCommandById } from "./commands";

describe("commands", () => {
  it("exports the command catalog in the expected order", () => {
    expect(commandCatalog.map((command) => command.id)).toEqual([
      "zoom.in",
      "zoom.out",
      "canvas.reset",
      "chrome.toggle",
      "palette.toggle",
      "scene.create.summon",
      "scene.frame.current",
      "route.append.current",
      "motion.summon",
      "jump.summon",
      "summon.dismiss",
      "scene.focus.next",
      "scene.focus.previous",
    ]);
  });

  it("defines the labels and shortcuts used by the workbench", () => {
    expect(commandCatalog).toEqual([
      { id: "zoom.in", label: "Zoom in", shortcut: "=" },
      { id: "zoom.out", label: "Zoom out", shortcut: "-" },
      { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
      { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
      { id: "palette.toggle", label: "Command palette", shortcut: "Cmd/Ctrl K" },
      { id: "scene.create.summon", label: "Create scene", shortcut: "N" },
      { id: "scene.frame.current", label: "Frame this", shortcut: "F" },
      { id: "route.append.current", label: "Route next", shortcut: "R" },
      { id: "motion.summon", label: "Set motion", shortcut: "M" },
      { id: "jump.summon", label: "Jump", shortcut: "J" },
      { id: "summon.dismiss", label: "Dismiss summon", shortcut: "Esc" },
      { id: "scene.focus.next", label: "Focus next scene", shortcut: "Right" },
      { id: "scene.focus.previous", label: "Focus previous scene", shortcut: "Left" },
    ]);
  });

  it("returns a command by id when it exists", () => {
    expect(getCommandById("palette.toggle")).toEqual({
      id: "palette.toggle",
      label: "Command palette",
      shortcut: "Cmd/Ctrl K",
    });
  });

  it("returns undefined for unknown command ids", () => {
    expect(getCommandById("missing.command")).toBeUndefined();
  });
});
