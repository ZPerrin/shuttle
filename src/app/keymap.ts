import type { CommandId } from "./commands";
import { keybindings } from "./commands";

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

// Derived once from the shared keybindings table (commands.ts) so the
// runtime lookup and the command palette's display strings can never drift
// out of agreement.
const plainKeyToCommand = new Map<string, CommandId>();
let alwaysBinding: { key: string; id: CommandId } | undefined;
let modBinding: { key: string; id: CommandId } | undefined;

for (const entry of keybindings) {
  // Collisions throw at module load: the always/mod slots hold one binding
  // each and the plain map is first-wins-forbidden, so a new table entry
  // can never silently shadow an existing one.
  if (entry.always !== undefined) {
    if (alwaysBinding) {
      throw new Error(`duplicate "always" keybinding: ${entry.id} vs ${alwaysBinding.id}`);
    }
    alwaysBinding = { key: entry.always, id: entry.id };
  }

  if (entry.mod !== undefined) {
    if (modBinding) {
      throw new Error(`duplicate "mod" keybinding: ${entry.id} vs ${modBinding.id}`);
    }
    modBinding = { key: entry.mod, id: entry.id };
  }

  for (const key of entry.keys ?? []) {
    const existing = plainKeyToCommand.get(key);
    if (existing !== undefined) {
      throw new Error(`duplicate keybinding for "${key}": ${entry.id} vs ${existing}`);
    }
    plainKeyToCommand.set(key, entry.id);
  }
}

export function commandForKeyboardEvent(event: KeyboardEvent): CommandId | null {
  const key = event.key;

  // e.g. Escape: fires unconditionally, even from inside a text field and
  // regardless of held modifiers.
  if (alwaysBinding && key === alwaysBinding.key) {
    return alwaysBinding.id;
  }

  // e.g. Cmd/Ctrl+K: works even from inside a text field, like Escape, but
  // still requires the modifier.
  if (modBinding && (event.metaKey || event.ctrlKey) && key.toLowerCase() === modBinding.key) {
    return modBinding.id;
  }

  if (isTextEntryTarget(event.target)) {
    return null;
  }

  // Plain-key bindings must not shadow browser shortcuts like Cmd+R or Ctrl+-.
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }

  return plainKeyToCommand.get(key) ?? null;
}
