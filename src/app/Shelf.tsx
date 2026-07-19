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
 * A drawer pulled out of the viewport edge, seen from above. The tab is the
 * drawer's lip; the body is revealed beneath it, between the risen tab and the
 * edge. Closed, only the tab shows, sitting on the edge. Open, a `.shelf-slab`
 * (tab + body) lifts out of flow and rises so the body clears the edge, while a
 * tab-sized spacer holds the shelf's place in the rail so neighbors never
 * shift. The body unmounts when closed.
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

  const tab = (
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
  );

  return (
    <div className="shelf" data-edge={edge} data-open={isOpen ? "true" : undefined}>
      {isOpen ? (
        <>
          {/* Inert tab-sized spacer: keeps the shelf's width/height in the rail
              flow so lifting the slab out of flow leaves neighbors put. */}
          <span
            className="shelf-tab shelf-tab-spacer"
            data-edge={edge}
            data-icon={isIcon ? "true" : undefined}
            aria-hidden="true"
          >
            {renderTabLabel(label, mnemonicIndex)}
          </span>
          <div className="shelf-slab" data-edge={edge}>
            {tab}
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
          </div>
        </>
      ) : (
        tab
      )}
    </div>
  );
}
