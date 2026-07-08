import type { CommandId } from "./commands";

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

export function commandForKeyboardEvent(event: KeyboardEvent): CommandId | null {
  const key = event.key;

  if (key === "Escape") {
    return "summon.dismiss";
  }

  // Cmd/Ctrl+K works even from inside a text field, like Escape.
  if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "k") {
    return "palette.toggle";
  }

  if (isTextEntryTarget(event.target)) {
    return null;
  }

  // Plain-key bindings must not shadow browser shortcuts like Cmd+R or Ctrl+-.
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }

  switch (key) {
    case "=":
    case "+":
      return "zoom.in";
    case "-":
      return "zoom.out";
    case "0":
      return "canvas.reset";
    case "\\":
      return "chrome.toggle";
    case "c":
    case "C":
      return "palette.toggle";
    case "n":
    case "N":
      return "scene.create.summon";
    case "f":
    case "F":
      return "scene.frame.current";
    case "r":
    case "R":
      return "route.append.current";
    case "[":
      return "route.move.earlier";
    case "]":
      return "route.move.later";
    case "s":
    case "S":
      return "deck.stack.toggle";
    case "j":
    case "J":
      return "jump.summon";
    case "o":
    case "O":
      return "canvas.overview";
    case "ArrowRight":
      return "scene.focus.next";
    case "ArrowLeft":
      return "scene.focus.previous";
    default:
      return null;
  }
}
