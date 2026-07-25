import { useId, useState, type FormEvent } from "react";
import "./CreateSurface.css";

export type CreateContext = {
  /** Target deck for a slide stamp, or null to stamp a new deck. */
  deckId: string | null;
  /** Hides the diagram template — one drawing per deck. */
  hasDrawing: boolean;
};

export type CreateSubmission = {
  kind: "deck" | "slide";
  deckId?: string;
  name: string;
  template: string;
  brief?: string;
};

type CreateSurfaceProps = {
  context: CreateContext;
  onDismiss: () => void;
  /** Performs the stamp; a rejection's message renders inline. */
  onCreate: (submission: CreateSubmission) => Promise<void>;
};

const TEMPLATES = [
  { id: "blank", label: "Blank" },
  { id: "test-bench", label: "Test bench" },
  { id: "diagram", label: "Diagram" },
];

/**
 * The Create surface: `N`'s form — template, name, optional brief. It only
 * opens when the scaffold endpoint is reachable, so every field here ends up
 * as real files on disk; the endpoint stays the authority on what is legal
 * and its refusal reason renders inline rather than being second-guessed here.
 */
export function CreateSurface({ context, onDismiss, onCreate }: CreateSurfaceProps) {
  const [template, setTemplate] = useState("blank");
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();
  const briefId = useId();

  const templates = context.hasDrawing
    ? TEMPLATES.filter((candidate) => candidate.id !== "diagram")
    : TEMPLATES;

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (pending || name.trim().length === 0) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await onCreate({
        kind: context.deckId ? "slide" : "deck",
        ...(context.deckId ? { deckId: context.deckId } : {}),
        name: name.trim(),
        template,
        ...(brief.trim() ? { brief: brief.trim() } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setPending(false);
    }
  }

  return (
    <section className="create-surface" aria-label="Create">
      <header className="create-surface-title">
        <span>Create</span>
        <strong>{context.deckId ? `New slide in ${context.deckId}` : "New deck"}</strong>
      </header>
      <form className="create-surface-form" onSubmit={submit}>
        <fieldset className="create-surface-templates">
          <legend>Template</legend>
          {templates.map((candidate) => (
            <label key={candidate.id}>
              <input
                type="radio"
                name="template"
                value={candidate.id}
                checked={template === candidate.id}
                onChange={() => setTemplate(candidate.id)}
              />
              {candidate.label}
            </label>
          ))}
        </fieldset>
        <label className="create-surface-label" htmlFor={nameId}>
          Name
        </label>
        <input
          className="create-surface-input"
          id={nameId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          // Summoned to be typed into: the caret starts in the name field.
          autoFocus
          maxLength={80}
          placeholder={context.deckId ? "Slide name" : "Deck name"}
        />
        <label className="create-surface-label" htmlFor={briefId}>
          Brief
        </label>
        <input
          className="create-surface-input"
          id={briefId}
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          maxLength={500}
          placeholder="One line on what belongs here (optional)"
        />
        {error ? <p className="create-surface-error">{error}</p> : null}
        <div className="create-surface-actions">
          <button type="button" onClick={onDismiss}>
            Cancel
          </button>
          <button
            className="create-surface-submit"
            type="submit"
            disabled={pending || name.trim().length === 0}
          >
            {pending ? "Stamping…" : "Create"}
          </button>
        </div>
      </form>
    </section>
  );
}
