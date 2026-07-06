import type { FormEvent } from "react";

export type SummonKind = "create-scene" | "jump";

type SummonSurfaceProps = {
  summon: SummonKind | null;
  onCreateScene: (title: string) => void;
  onJump: (target: string) => void;
  onDismiss: () => void;
};

function surfaceTitle(summon: SummonKind): string {
  switch (summon) {
    case "create-scene":
      return "Create scene";
    case "jump":
      return "Jump";
  }
}

function readFormValue(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);

  return typeof value === "string" ? value.trim() : "";
}

export function SummonSurface({
  summon,
  onCreateScene,
  onJump,
  onDismiss,
}: SummonSurfaceProps) {
  if (!summon) {
    return null;
  }

  const title = surfaceTitle(summon);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (summon === "create-scene") {
      onCreateScene(readFormValue(event.currentTarget, "title"));
    }

    if (summon === "jump") {
      onJump(readFormValue(event.currentTarget, "target"));
    }
  }

  return (
    <section
      className="summon-surface"
      role="dialog"
      aria-label={title}
      data-testid="summon-surface"
      data-summon={summon}
    >
      <div className="summon-heading">
        <strong>{title}</strong>
        <button type="button" className="summon-dismiss" onClick={onDismiss}>
          Dismiss summon
        </button>
      </div>

      <form className="summon-form" onSubmit={handleSubmit}>
        {summon === "create-scene" ? (
          <label className="summon-field">
            <span>Scene title</span>
            <input name="title" autoFocus placeholder="Untitled scene" data-testid="scene-title-input" />
          </label>
        ) : null}

        {summon === "jump" ? (
          <label className="summon-field">
            <span>Canvas address or scene</span>
            <input name="target" autoFocus placeholder="?scene=origin" data-testid="jump-target-input" />
          </label>
        ) : null}

        <button type="submit" className="summon-submit">
          {title}
        </button>
      </form>
    </section>
  );
}
