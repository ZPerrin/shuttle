import type { DeletePlan } from "../persistence/deleteWire";
import "./DeleteConfirmation.css";

type DeleteConfirmationProps = {
  plan: DeletePlan;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteConfirmation({
  plan,
  pending,
  error,
  onCancel,
  onConfirm,
}: DeleteConfirmationProps) {
  return (
    <section className="delete-confirmation" role="dialog" aria-modal="true" aria-label="Confirm delete">
      <header className="delete-confirmation-header">
        <span>Delete</span>
        <strong>{plan.title}</strong>
      </header>
      <p className="delete-confirmation-summary">{plan.summary}</p>
      <div className="delete-confirmation-plan">
        {plan.deletePaths.length > 0 ? (
          <div>
            <span>Remove</span>
            <ul>
              {plan.deletePaths.map((item) => (
                <li key={`delete-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {plan.writePaths.length > 0 ? (
          <div>
            <span>Update</span>
            <ul>
              {plan.writePaths.map((item) => (
                <li key={`write-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {plan.warnings.length > 0 ? (
        <ul className="delete-confirmation-warnings">
          {plan.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
      <p className="delete-confirmation-note">Git can restore this change after the reload.</p>
      {error ? <p className="delete-confirmation-error">{error}</p> : null}
      <div className="delete-confirmation-actions">
        <button type="button" onClick={onCancel} disabled={pending}>
          Cancel
        </button>
        <button
          type="button"
          className="delete-confirmation-submit"
          onClick={onConfirm}
          disabled={pending}
        >
          {pending ? "Deleting..." : "Delete"}
        </button>
      </div>
    </section>
  );
}
