import "./freight.css";

const DOCTRINE = [
  {
    kind: "image",
    format: "WebP · ~q80",
    rule: "lossless only for flat art — PNG masters stay ashore",
  },
  {
    kind: "sound",
    format: "AAC-LC · .m4a",
    rule: "64–128 kbps; a WAV is a master, not cargo",
  },
  {
    kind: "video",
    format: "H.264 · MP4",
    rule: "CRF 24–28 · slide-scale frames · muted loops",
  },
];

/**
 * Slide 01 — the packing doctrine, posted like a placard at the customs
 * house. Compression happens at authoring time, on the bench: the export
 * inlines whatever gets committed and will not save a heavy master.
 */
export function DoctrineSlide() {
  return (
    <div className="freight-slide freight-doctrine">
      <header className="freight-header">
        <span className="freight-eyebrow">Freight · 01 / packing doctrine</span>
        <strong>Compress before you crate</strong>
      </header>

      <table className="freight-doctrine-table">
        <thead>
          <tr>
            <th scope="col">Kind</th>
            <th scope="col">Travels as</th>
            <th scope="col">Bench rule</th>
          </tr>
        </thead>
        <tbody>
          {DOCTRINE.map((row) => (
            <tr key={row.kind}>
              <td className="freight-doctrine-kind">{row.kind}</td>
              <td className="freight-doctrine-format">{row.format}</td>
              <td className="freight-doctrine-rule">{row.rule}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="freight-surcharge">
        <strong>Base64 surcharge —</strong> the artifact folds cargo in as data: URIs, so
        every committed byte ships at 4/3 weight. Budget against encoded size × 1.33.
      </div>

      <p className="freight-note">
        The doctrine is a bench habit, not a build step: ffmpeg and cwebp before the commit,
        nothing raw in the hold. VP9, AV1, and Opus are opt-in upgrades once a deck&apos;s
        audience is known to carry the decoders.
      </p>

      <div className="freight-stamp" aria-hidden="true">
        Approved for export
      </div>
    </div>
  );
}
