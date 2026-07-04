import type { CommandId } from "./commands";

export function commandForKeyboardEvent(event: KeyboardEvent): CommandId | null {
  const key = event.key;

  if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === "k") {
    return "palette.toggle";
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
    case "ArrowRight":
      return "scene.focus.next";
    case "ArrowLeft":
      return "scene.focus.previous";
    default:
      return null;
  }
}
