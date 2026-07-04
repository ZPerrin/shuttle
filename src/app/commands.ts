export type CommandId =
  | "zoom.in"
  | "zoom.out"
  | "canvas.reset"
  | "chrome.toggle"
  | "palette.toggle"
  | "scene.focus.next"
  | "scene.focus.previous";

export type CommandDefinition = {
  id: CommandId;
  label: string;
  shortcut: string;
};

export const commandCatalog: CommandDefinition[] = [
  { id: "zoom.in", label: "Zoom in", shortcut: "=" },
  { id: "zoom.out", label: "Zoom out", shortcut: "-" },
  { id: "canvas.reset", label: "Reset canvas", shortcut: "0" },
  { id: "chrome.toggle", label: "Toggle chrome", shortcut: "\\" },
  { id: "palette.toggle", label: "Command palette", shortcut: "Cmd/Ctrl K" },
  { id: "scene.focus.next", label: "Focus next scene", shortcut: "Right" },
  { id: "scene.focus.previous", label: "Focus previous scene", shortcut: "Left" },
];

export function getCommandById(id: string): CommandDefinition | undefined {
  return commandCatalog.find((command) => command.id === id);
}
