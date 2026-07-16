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
    return "palette.dismiss";
  }

  // Cmd/Ctrl+K works even from inside a text field, like Escape.
  if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "k") {
    return "palette.command";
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
      return "palette.command";
    case "n":
    case "N":
      return "slide.create";
    case "f":
    case "F":
      return "slide.frame.current";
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
      return "palette.jump";
    case "o":
    case "O":
      return "palette.search";
    case "ArrowRight":
      return "slide.focus.next";
    case "ArrowLeft":
      return "slide.focus.previous";
    default:
      return null;
  }
}
