import type { CommandDefinition, CommandGroup, CommandId } from "./commands";
import { Drawer } from "./Shelf";

type CommandIndexProps = {
  isOpen: boolean;
  commands: CommandDefinition[];
  onCommand: (commandId: CommandId) => void;
};

const GROUP_ORDER: CommandGroup[] = ["canvas", "compose", "surfaces", "chrome"];

const GROUP_TITLES: Record<CommandGroup, string> = {
  canvas: "Canvas",
  compose: "Compose",
  surfaces: "Surfaces",
  chrome: "Chrome",
};

const NAV_COMMAND_IDS = new Set<CommandId>(["nav.left", "nav.right", "nav.up", "nav.down"]);

type IndexRow =
  | { kind: "nav" }
  | { kind: "command"; command: CommandDefinition };

/** Collapse the four directional nav commands into one static row, positioned
 * where nav.left sits in catalog order; the other three are dropped. */
function rowsForGroup(commands: CommandDefinition[], group: CommandGroup): IndexRow[] {
  const rows: IndexRow[] = [];

  for (const command of commands) {
    if (command.group !== group) {
      continue;
    }

    if (NAV_COMMAND_IDS.has(command.id)) {
      if (command.id === "nav.left") {
        rows.push({ kind: "nav" });
      }
      continue;
    }

    rows.push({ kind: "command", command });
  }

  return rows;
}

/** The command index drawer: a static grouped quick-reference, not a filterable palette. */
export function CommandIndex({ isOpen, commands, onCommand }: CommandIndexProps) {
  return (
    <Drawer id="command-index" edge="bottom" isOpen={isOpen} label="Command index">
      <div className="command-index-body">
        {GROUP_ORDER.map((group) => {
          const rows = rowsForGroup(commands, group);

          if (rows.length === 0) {
            return null;
          }

          return (
            <div className="command-index-group" key={group}>
              <h3 className="command-index-heading">{GROUP_TITLES[group]}</h3>
              {rows.map((row) =>
                row.kind === "nav" ? (
                  <div key="nav" className="command-index-row command-index-row-static">
                    <span className="command-index-label">Navigate decks & slides</span>
                    <kbd>← → ↑ ↓</kbd>
                  </div>
                ) : (
                  <button
                    key={row.command.id}
                    type="button"
                    className="command-index-row"
                    onClick={() => onCommand(row.command.id)}
                  >
                    <span className="command-index-label">{row.command.label}</span>
                    {row.command.shortcut ? <kbd>{row.command.shortcut}</kbd> : null}
                  </button>
                ),
              )}
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}
