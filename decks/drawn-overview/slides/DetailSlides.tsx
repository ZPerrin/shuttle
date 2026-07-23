import "./drawnOverview.css";

export function ClassesSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">01 · Define</p>
      <h2>Document classes</h2>
      <p>
        One contract per document family: fields, validation, and the extraction
        strategy live together, so every downstream consumer reads the same shape.
      </p>
    </div>
  );
}

export function RoutingSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">02 · Route</p>
      <h2>Classification routes compute</h2>
      <p>
        Classification filters noise first, then routes each useful document to
        the extractor that earns its cost.
      </p>
    </div>
  );
}

export function ExtractionSlide() {
  return (
    <div className="drawn-overview-detail">
      <p className="drawn-overview-eyebrow">03 · Compose</p>
      <h2>Extraction models compose</h2>
      <p>
        Deterministic extraction, generative reasoning, and custom research paths
        sit behind one stable document contract.
      </p>
    </div>
  );
}
