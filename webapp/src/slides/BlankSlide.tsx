import "./BlankSlide.css";

export type BlankSlideProps = {
  /** The deck-registered slide id, stamped as the data-blank marker. */
  slideId: string;
  /** The operator's one-line brief; doubles as the fill-in prompt. */
  brief?: string;
};

/**
 * The placeholder a stamped slide renders until an author replaces it. The
 * `data-blank` attribute and this component's import are the greppable
 * markers of pending work: the fill-in workflow greps the slide folders for
 * this file's import path, "webapp/src/slides/BlankSlide" (probe the path,
 * not the bare name — a default-slug stamp exports a component *named*
 * BlankSlide that keeps matching a bare-name grep after it's filled), then
 * authors each hit against its brief and removes the import.
 */
export function BlankSlide({ slideId, brief }: BlankSlideProps) {
  return (
    <div className="blank-slide" data-blank={slideId}>
      <p className="blank-slide-id">{slideId}</p>
      <p className="blank-slide-brief">{brief?.trim() ? brief : "Unfilled slide — author me."}</p>
    </div>
  );
}
