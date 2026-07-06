import { commandCatalog, type CommandId } from "./commands";

type CommandPaletteProps = {
  isOpen: boolean;
  onCommand: (commandId: CommandId) => void;
};

export function CommandPalette({ isOpen, onCommand }: CommandPaletteProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      id="command-palette"
      className="command-palette"
      role="dialog"
      aria-label="Command palette"
      aria-modal="false"
    >
      <div className="command-palette-list">
        {commandCatalog.map((command) => (
          <button
            key={command.id}
            type="button"
            className="command-palette-item"
            onClick={() => onCommand(command.id)}
          >
            <span className="command-palette-label">{command.label}</span>
            <span className="command-palette-shortcut">{command.shortcut}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
