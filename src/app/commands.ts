export type CommandId =
  | "zoom.in"
  | "zoom.out"
  | "canvas.reset"
  | "canvas.overview"
  | "surface.search"
  | "chrome.toggle"
  | "surface.command"
  | "slide.create"
  | "slide.frame.current"
  | "deck.stack.toggle"
  | "surface.dismiss"
  | "slide.focus.next"
  | "slide.focus.previous"
  | "surface.export";

export type CommandDefinition = {
  id: CommandId;
  label: string;
  shortcut?: string;
};

export const commandCatalog: CommandDefinition[] = [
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
];

export function getCommandById(id: string): CommandDefinition | undefined {
  return commandCatalog.find((command) => command.id === id);
}
