import type { FormEvent } from "react";

export type SummonKind = "jump";

type SummonSurfaceProps = {
  summon: SummonKind | null;
  onJump: (target: string) => void;
  onDismiss: () => void;
};

function readFormValue(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);

  return typeof value === "string" ? value.trim() : "";
}

export function SummonSurface({ summon, onJump, onDismiss }: SummonSurfaceProps) {
  if (!summon) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onJump(readFormValue(event.currentTarget, "target"));
  }

  return (
    <section
      className="summon-surface"
      role="dialog"
      aria-label="Jump"
      data-testid="summon-surface"
      data-summon={summon}
    >
      <div className="summon-heading">
        <strong>Jump</strong>
        <button type="button" className="summon-dismiss" onClick={onDismiss}>
          Dismiss summon
        </button>
      </div>

      <form className="summon-form" onSubmit={handleSubmit}>
        <label className="summon-field">
          <span>Canvas address or slide</span>
          <input name="target" autoFocus placeholder="?slide=origin" data-testid="jump-target-input" />
        </label>

        <button type="submit" className="summon-submit">
          Jump
        </button>
      </form>
    </section>
  );
}
