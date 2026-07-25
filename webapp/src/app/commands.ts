export type CommandId =
  | "zoom.in"
  | "zoom.out"
  | "canvas.reset"
  | "canvas.focus.slide"
  | "deck.expand.toggle"
  | "arrange.column"
  | "arrange.row"
  | "arrange.grid"
  | "arrange.free"
  | "nav.left"
  | "nav.right"
  | "nav.up"
  | "nav.down"
  | "slide.create"
  | "slide.frame.current"
  | "content.delete"
  | "surface.command"
  | "surface.map"
  | "surface.search"
  | "surface.export"
  | "surface.settings"
  | "surface.dismiss"
  | "chrome.toggle"
  | "chrome.theme.toggle";

export type CommandGroup = "canvas" | "compose" | "surfaces" | "chrome";

export type CommandDefinition = {
  id: CommandId;
  label: string;
  shortcut?: string;
  group: CommandGroup;
};

/**
 * Single source of truth for every command: its display metadata plus the
 * keys that trigger it. `keymap.ts` derives the runtime key→command lookup
 * from this table, and `commandCatalog` below derives the display-facing
 * shortcut strings from it, so the two can never drift out of agreement.
 *
 * - `keys`: literal `KeyboardEvent.key` values matched on the plain path —
 *   only when no modifier is held and focus isn't in a text-entry field.
 * - `always`: a key that fires unconditionally (bypasses both the
 *   text-entry and modifier-exclusion checks). Only `Escape` uses this.
 * - `mod`: a key that fires when Cmd or Ctrl is held, bypassing the
 *   text-entry check (but still requiring the modifier). Only the
 *   command-palette's Cmd/Ctrl+K uses this.
 * - `displayShortcut`: the string shown in the command palette / index.
 *   Independent of `keys` so it can read as a human label (e.g. "E / ↵")
 *   rather than an enumeration of literal key values.
 */
export type KeybindingEntry = {
  id: CommandId;
  label: string;
  group: CommandGroup;
  keys?: string[];
  always?: string;
  mod?: string;
  displayShortcut?: string;
};

export const keybindings: KeybindingEntry[] = [
  { id: "zoom.in", label: "Zoom in", group: "canvas", keys: ["=", "+"], displayShortcut: "=" },
  { id: "zoom.out", label: "Zoom out", group: "canvas", keys: ["-"], displayShortcut: "-" },
  {
    id: "canvas.reset",
    label: "Reset canvas",
    group: "canvas",
    keys: ["0"],
    displayShortcut: "0",
  },
  {
    id: "canvas.focus.slide",
    label: "Focus slide",
    group: "canvas",
    keys: ["["],
    displayShortcut: "[",
  },
  {
    id: "deck.expand.toggle",
    label: "Expand/collapse deck",
    group: "canvas",
    keys: ["e", "E", "Enter"],
    displayShortcut: "E / ↵",
  },
  {
    id: "arrange.column",
    label: "Arrange decks: column",
    group: "canvas",
    keys: ["1"],
    displayShortcut: "1",
  },
  {
    id: "arrange.row",
    label: "Arrange decks: row",
    group: "canvas",
    keys: ["2"],
    displayShortcut: "2",
  },
  {
    id: "arrange.grid",
    label: "Arrange decks: grid",
    group: "canvas",
    keys: ["3"],
    displayShortcut: "3",
  },
  {
    id: "arrange.free",
    label: "Arrange decks: free",
    group: "canvas",
    keys: ["4"],
    displayShortcut: "4",
  },
  {
    id: "nav.left",
    label: "Navigate left",
    group: "canvas",
    keys: ["ArrowLeft"],
    displayShortcut: "←",
  },
  {
    id: "nav.right",
    label: "Navigate right",
    group: "canvas",
    keys: ["ArrowRight"],
    displayShortcut: "→",
  },
  { id: "nav.up", label: "Navigate up", group: "canvas", keys: ["ArrowUp"], displayShortcut: "↑" },
  {
    id: "nav.down",
    label: "Navigate down",
    group: "canvas",
    keys: ["ArrowDown"],
    displayShortcut: "↓",
  },
  {
    id: "slide.create",
    label: "Create slide",
    group: "compose",
    keys: ["n", "N"],
    displayShortcut: "N",
  },
  {
    id: "slide.frame.current",
    label: "Toggle presentation scene",
    group: "compose",
    keys: ["f", "F"],
    displayShortcut: "F",
  },
  {
    id: "content.delete",
    label: "Delete selected content",
    group: "compose",
    keys: ["Delete"],
    displayShortcut: "Del",
  },
  {
    id: "surface.command",
    label: "Command index",
    group: "surfaces",
    keys: ["c", "C"],
    mod: "k",
    displayShortcut: "C",
  },
  {
    id: "surface.map",
    label: "Map",
    group: "surfaces",
    keys: ["m", "M"],
    displayShortcut: "M",
  },
  {
    id: "surface.search",
    label: "Search slides",
    group: "surfaces",
    keys: ["s", "S"],
    displayShortcut: "S",
  },
  {
    id: "surface.export",
    label: "Export deck…",
    group: "surfaces",
    keys: ["x", "X"],
    displayShortcut: "X",
  },
  {
    id: "surface.settings",
    label: "Settings",
    group: "surfaces",
    keys: ["t", "T"],
    displayShortcut: "T",
  },
  {
    id: "surface.dismiss",
    label: "Dismiss",
    group: "surfaces",
    always: "Escape",
    displayShortcut: "Esc",
  },
  {
    id: "chrome.toggle",
    label: "Toggle chrome",
    group: "chrome",
    keys: ["\\"],
    displayShortcut: "\\",
  },
  {
    id: "chrome.theme.toggle",
    label: "Toggle dark mode",
    group: "chrome",
    keys: ["]"],
    displayShortcut: "]",
  },
];

export const commandCatalog: CommandDefinition[] = keybindings.map((entry) => {
  const definition: CommandDefinition = {
    id: entry.id,
    label: entry.label,
    group: entry.group,
  };

  if (entry.displayShortcut !== undefined) {
    definition.shortcut = entry.displayShortcut;
  }

  return definition;
});
