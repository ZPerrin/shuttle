type PlateCaptionProps = {
  plateNo: string;
  title: string;
  note: string;
};

/** Standard title block for every plate in the manual. */
export function PlateCaption({ plateNo, title, note }: PlateCaptionProps) {
  return (
    <header className="clockwork-caption">
      <span className="clockwork-plate-no">Clockwork · {plateNo}</span>
      <strong>{title}</strong>
      <small>{note}</small>
    </header>
  );
}
