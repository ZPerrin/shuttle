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
    return "surface.dismiss";
  }

  // Cmd/Ctrl+K works even from inside a text field, like Escape.
  if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "k") {
    return "surface.command";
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
    case "1":
      return "arrange.stack";
    case "2":
      return "arrange.row";
    case "3":
      return "arrange.grid";
    case "4":
      return "arrange.free";
    case "\\":
      return "chrome.toggle";
    case "c":
    case "C":
      return "surface.command";
    case "r":
    case "R":
      return "surface.readout";
    case "n":
    case "N":
      return "slide.create";
    case "f":
    case "F":
      return "slide.frame.current";
    case "s":
    case "S":
      return "surface.search";
    case "x":
    case "X":
      return "surface.export";
    case "e":
    case "E":
    case "Enter":
      return "deck.expand.toggle";
    case "ArrowRight":
      return "nav.right";
    case "ArrowLeft":
      return "nav.left";
    case "ArrowUp":
      return "nav.up";
    case "ArrowDown":
      return "nav.down";
    default:
      return null;
  }
}
