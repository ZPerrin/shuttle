import type { ReactNode } from "react";

type ShelfEdge = "bottom" | "right";

type ShelfTabProps = {
  label: string; // e.g. "COMMAND"
  mnemonicIndex: number; // which letter gets the accent underline
  edge: ShelfEdge;
  isOpen: boolean;
  onToggle: () => void;
  controlsId: string; // aria-controls target (the drawer id)
};

/** A manila-folder tab peeking from a rail; its mnemonic letter is underlined. */
export function ShelfTab({
  label,
  mnemonicIndex,
  edge,
  isOpen,
  onToggle,
  controlsId,
}: ShelfTabProps) {
  const before = label.slice(0, mnemonicIndex);
  const mnemonic = label.slice(mnemonicIndex, mnemonicIndex + 1);
  const after = label.slice(mnemonicIndex + 1);

  return (
    <button
      type="button"
      className="shelf-tab"
      data-edge={edge}
      aria-expanded={isOpen}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      {before}
      <span className="shelf-mnemonic">{mnemonic}</span>
      {after}
    </button>
  );
}

type DrawerProps = {
  id: string;
  edge: ShelfEdge;
  isOpen: boolean;
  label: string; // aria-label
  children: ReactNode;
};

/** The rolled-out surface a shelf tab controls; unmounts its children when closed. */
export function Drawer({ id, edge, isOpen, label, children }: DrawerProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <section
      className="shelf-drawer"
      data-edge={edge}
      id={id}
      role="dialog"
      aria-modal="false"
      aria-label={label}
    >
      {children}
    </section>
  );
}
