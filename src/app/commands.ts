import { isWriteBackSupported } from "../persistence/deckWriteBack";

export type CommandId =
  | "zoom.in"
  | "zoom.out"
  | "canvas.reset"
  | "canvas.overview"
  | "search.toggle"
  | "chrome.toggle"
  | "palette.toggle"
  | "scene.create.summon"
  | "scene.frame.current"
  | "route.append.current"
  | "route.move.earlier"
  | "route.move.later"
  | "route.remove.current"
  | "deck.stack.toggle"
  | "jump.summon"
  | "summon.dismiss"
  | "scene.focus.next"
  | "scene.focus.previous"
  | "persist.connect";

export type CommandDefinition = {
  id: CommandId;
  label: string;
  shortcut?: string;
};

export const commandCatalog: CommandDefinition[] = [
  { id: "zoom.in", label: "Zoom in", shortcut: "=" },
  { id: "zoom.out", label: "Zoom out", shortcut: "-" },
  { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
  { id: "canvas.overview", label: "Fit global stage" },
  { id: "search.toggle", label: "Search global slides", shortcut: "O" },
  { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
  { id: "palette.toggle", label: "Command palette", shortcut: "C" },
  { id: "scene.create.summon", label: "Create scene", shortcut: "N" },
  { id: "scene.frame.current", label: "Toggle presentation stage", shortcut: "F" },
  { id: "route.append.current", label: "Add frame to route", shortcut: "R" },
  { id: "route.move.earlier", label: "Move route stop earlier", shortcut: "[" },
  { id: "route.move.later", label: "Move route stop later", shortcut: "]" },
  { id: "route.remove.current", label: "Remove stop from route", shortcut: "—" },
  { id: "deck.stack.toggle", label: "Stack/unstack deck", shortcut: "S" },
  { id: "jump.summon", label: "Jump", shortcut: "J" },
  { id: "summon.dismiss", label: "Dismiss overlay", shortcut: "Esc" },
  { id: "scene.focus.next", label: "Focus next scene", shortcut: "Right" },
  { id: "scene.focus.previous", label: "Focus previous scene", shortcut: "Left" },
  { id: "persist.connect", label: "Connect decks folder" },
];

export function getCommandById(id: string): CommandDefinition | undefined {
  return commandCatalog.find((command) => command.id === id);
}

/**
 * The catalog as this session can actually run it: folder connection only
 * registers where the File System Access API exists (Chromium).
 */
export function availableCommands(): CommandDefinition[] {
  if (isWriteBackSupported()) {
    return commandCatalog;
  }

  return commandCatalog.filter((command) => command.id !== "persist.connect");
}
