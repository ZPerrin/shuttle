import type { ReactNode } from "react";

type ShelfEdge = "bottom" | "right";

type ShelfProps = {
  /** "COMMAND" string OR an icon element. */
  label: ReactNode;
  /** Which letter gets the accent underline; undefined for icon tabs. */
  mnemonicIndex?: number;
  /** Required when label is an icon (the tab has no text to name it). */
  ariaLabel?: string;
  edge: ShelfEdge;
  isOpen: boolean;
  onToggle: () => void;
  panelId: string;
  /** aria-label for the panel dialog. */
  panelLabel: string;
  /** Panel content; unmounted while closed. */
  children: ReactNode;
};

/** A text tab's mnemonic letter, underlined in accent. */
function renderTabLabel(label: ReactNode, mnemonicIndex: number | undefined): ReactNode {
  if (typeof label !== "string" || mnemonicIndex === undefined) {
    return label;
  }

  const before = label.slice(0, mnemonicIndex);
  const mnemonic = label.slice(mnemonicIndex, mnemonicIndex + 1);
  const after = label.slice(mnemonicIndex + 1);

  return (
    <>
      {before}
      <span className="shelf-mnemonic">{mnemonic}</span>
      {after}
    </>
  );
}

/**
 * A manila-folder tab and the surface it pulls out of the viewport edge. Tab
 * and panel are one object: the panel grows from the tab's edge and the tab
 * notches into the panel's outline (shared background, killed junction border,
 * tab stacked above). The panel unmounts when closed.
 */
export function Shelf({
  label,
  mnemonicIndex,
  ariaLabel,
  edge,
  isOpen,
  onToggle,
  panelId,
  panelLabel,
  children,
}: ShelfProps) {
  const isIcon = typeof label !== "string";

  return (
    <div className="shelf" data-edge={edge} data-open={isOpen ? "true" : undefined}>
      <button
        type="button"
        className="shelf-tab"
        data-edge={edge}
        data-icon={isIcon ? "true" : undefined}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={onToggle}
      >
        {renderTabLabel(label, mnemonicIndex)}
      </button>
      {isOpen ? (
        <section
          className="shelf-panel"
          data-edge={edge}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label={panelLabel}
        >
          {children}
        </section>
      ) : null}
    </div>
  );
}
