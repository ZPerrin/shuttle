import type { FormEvent } from "react";

type JumpPaletteProps = {
  isOpen: boolean;
  onJump: (target: string) => void;
  onDismiss: () => void;
};

function readFormValue(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);

  return typeof value === "string" ? value.trim() : "";
}

export function JumpPalette({ isOpen, onJump, onDismiss }: JumpPaletteProps) {
  if (!isOpen) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onJump(readFormValue(event.currentTarget, "target"));
  }

  return (
    <section
      className="jump-palette"
      role="dialog"
      aria-label="Jump"
      data-testid="jump-palette"
    >
      <div className="jump-palette-heading">
        <strong>Jump</strong>
        <button type="button" className="jump-palette-dismiss" onClick={onDismiss}>
          Dismiss palette
        </button>
      </div>

      <form className="jump-palette-form" onSubmit={handleSubmit}>
        <label className="jump-palette-field">
          <span>Canvas address or slide</span>
          <input name="target" autoFocus placeholder="?slide=origin" data-testid="jump-target-input" />
        </label>

        <button type="submit" className="jump-palette-submit">
          Jump
        </button>
      </form>
    </section>
  );
}
