import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { commandCatalog, type CommandDefinition, type CommandId } from "./commands";

type CommandPaletteProps = {
  isOpen: boolean;
  onCommand: (commandId: CommandId) => void;
  /** The visible catalog; the host filters conditional commands before it arrives. */
  commands?: CommandDefinition[];
};

export function CommandPalette({ isOpen, onCommand, commands = commandCatalog }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setHighlightIndex(0);
    }
  }, [isOpen]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();

    if (!needle) {
      return commands;
    }

    return commands.filter(
      (command) =>
        command.label.toLowerCase().includes(needle) ||
        command.shortcut?.toLowerCase() === needle,
    );
  }, [commands, query]);

  if (!isOpen) {
    return null;
  }

  const activeIndex = Math.min(highlightIndex, Math.max(0, matches.length - 1));

  function handleFilterKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightIndex(Math.min(activeIndex + 1, matches.length - 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightIndex(Math.max(activeIndex - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const command = matches[activeIndex];

      if (command) {
        onCommand(command.id);
      }
    }
  }

  return (
    <div
      id="command-palette"
      className="command-palette"
      role="dialog"
      aria-label="Command palette"
      aria-modal="false"
    >
      <input
        className="command-palette-filter"
        aria-label="Filter commands"
        placeholder="Type a command…"
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          setHighlightIndex(0);
        }}
        onKeyDown={handleFilterKeyDown}
      />
      <div className="command-palette-list" role="listbox" aria-label="Commands">
        {matches.map((command, index) => (
          <button
            key={command.id}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={`command-palette-item${
              index === activeIndex ? " command-palette-item-active" : ""
            }`}
            onPointerEnter={() => setHighlightIndex(index)}
            onClick={() => onCommand(command.id)}
          >
            <span className="command-palette-label">{command.label}</span>
            {command.shortcut ? (
              <span className="command-palette-shortcut">{command.shortcut}</span>
            ) : null}
          </button>
        ))}
        {matches.length === 0 ? (
          <p className="command-palette-empty">No matching command</p>
        ) : null}
      </div>
    </div>
  );
}
