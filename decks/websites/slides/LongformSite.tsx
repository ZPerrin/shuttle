import { useRef, useState, type FormEvent } from "react";
import "./longform-site.css";

type Atmosphere = "dawn" | "day" | "dusk";
type Chapter = "story" | "method" | "visit";

const atmosphereLabels: Record<Atmosphere, string> = {
  dawn: "Dawn",
  day: "Day",
  dusk: "Dusk",
};

const chapters: { id: Chapter; label: string }[] = [
  { id: "story", label: "Story" },
  { id: "method", label: "Method" },
  { id: "visit", label: "Visit" },
];

const stopWebsiteGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

export function LongformSiteSlide() {
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const [atmosphere, setAtmosphere] = useState<Atmosphere>("day");
  const [activeChapter, setActiveChapter] = useState<Chapter>("story");
  const [joined, setJoined] = useState(false);

  const goTo = (chapter: Chapter) => {
    const root = scrollRootRef.current;
    const section = root?.querySelector<HTMLElement>(`[data-chapter="${chapter}"]`);

    if (!root || !section) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.scrollTo({
      top: Math.max(0, section.offsetTop - 54),
      behavior: reducedMotion ? "auto" : "smooth",
    });
    setActiveChapter(chapter);
  };

  const joinFieldNotes = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setJoined(true);
  };

  return (
    <div
      ref={scrollRootRef}
      className="websites-longform"
      data-atmosphere={atmosphere}
      data-testid="websites-longform"
      aria-label="Common Ground editorial website"
      onPointerDown={stopWebsiteGesture}
      onWheelCapture={stopWebsiteGesture}
    >
      <header className="websites-nav">
        <button
          type="button"
          className="websites-wordmark"
          onClick={() => {
            scrollRootRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            setActiveChapter("story");
          }}
          aria-label="Common Ground, return to top"
        >
          <span>COMMON</span>
          <i aria-hidden="true" />
          <span>GROUND</span>
        </button>

        <nav aria-label="Story chapters">
          {chapters.map((chapter) => (
            <button
              type="button"
              key={chapter.id}
              className={activeChapter === chapter.id ? "is-active" : ""}
              onClick={() => goTo(chapter.id)}
            >
              {chapter.label}
            </button>
          ))}
        </nav>

        <div className="websites-atmosphere" aria-label="Choose the time of day">
          {(Object.keys(atmosphereLabels) as Atmosphere[]).map((option) => (
            <button
              type="button"
              key={option}
              aria-label={`Show the site at ${atmosphereLabels[option].toLowerCase()}`}
              aria-pressed={atmosphere === option}
              onClick={() => setAtmosphere(option)}
            >
              <span aria-hidden="true" />
              <em>{atmosphereLabels[option]}</em>
            </button>
          ))}
        </div>
      </header>

      <main>
        <section className="websites-hero" aria-labelledby="websites-hero-title">
          <div className="websites-hero-copy">
            <p className="websites-kicker">Field report 04 · South Loop</p>
            <h1
              id="websites-hero-title"
              aria-label="A city block, learning to breathe."
            >
              A city block,
              <br />
              learning to <em>breathe.</em>
            </h1>
            <p className="websites-deck">
              Beneath an old flyover, a parking lot became six acres of wetland,
              shade, and public life. This is how the ground changed first.
            </p>
            <button type="button" className="websites-primary" onClick={() => goTo("story")}>
              Read the field report
              <span aria-hidden="true">↓</span>
            </button>
          </div>

          <figure className="websites-hero-figure">
            <svg viewBox="0 0 620 710" role="img" aria-label="Abstract aerial plan of a city wetland">
              <path className="websites-map-road" d="M-40 92 C160 120 310 52 670 114" />
              <path className="websites-map-road" d="M88 -30 C122 188 40 385 142 760" />
              <path className="websites-map-water" d="M184 108 C324 62 516 140 520 278 C524 406 365 432 302 532 C251 615 159 592 148 494 C133 363 62 151 184 108Z" />
              <path className="websites-map-path" d="M121 216 C263 190 356 255 466 218 C534 195 572 157 616 134" />
              <path className="websites-map-path" d="M178 541 C274 471 352 474 510 514" />
              {[
                [212, 154, 18],
                [283, 134, 12],
                [352, 176, 20],
                [433, 193, 13],
                [200, 292, 14],
                [296, 272, 22],
                [418, 304, 17],
                [251, 414, 18],
                [365, 397, 13],
                [443, 464, 21],
                [195, 508, 11],
                [309, 544, 17],
              ].map(([cx, cy, r]) => (
                <circle key={`${cx}-${cy}`} className="websites-map-tree" cx={cx} cy={cy} r={r} />
              ))}
            </svg>
            <figcaption>
              <span>41.8719° N</span>
              <strong>Canopy study / year three</strong>
              <span>87.6298° W</span>
            </figcaption>
          </figure>

          <div className="websites-hero-index" aria-hidden="true">
            <span>01</span>
            <i />
            <span>06</span>
          </div>
        </section>

        <section className="websites-intro" data-chapter="story" aria-labelledby="websites-story-title">
          <p className="websites-section-number">01 / The opening</p>
          <div className="websites-intro-grid">
            <h2
              id="websites-story-title"
              aria-label="The brief was not to make a park. It was to make a place that could keep changing."
            >
              The brief was not to make a park. It was to make a place that could
              <em> keep changing.</em>
            </h2>
            <div className="websites-intro-copy">
              <p>
                For eighty years, rain hit concrete and hurried toward the river.
                The new landscape asks it to stay: first in shallow gardens, then
                under a lifted walk, finally in a chain of planted basins.
              </p>
              <p>
                People arrived before the planting was finished. They found the
                longest route home, lunch in the tall grass, and a cooler block at
                the hottest hour of the day.
              </p>
            </div>
          </div>

          <dl className="websites-metrics">
            <div>
              <dt>Summer surface</dt>
              <dd>18°</dd>
              <span>cooler at 3 pm</span>
            </div>
            <div>
              <dt>Living ground</dt>
              <dd>6.4</dd>
              <span>acres restored</span>
            </div>
            <div>
              <dt>First planting</dt>
              <dd>11k</dd>
              <span>native stems</span>
            </div>
            <div>
              <dt>Storm capture</dt>
              <dd>1.7m</dd>
              <span>gallons / year</span>
            </div>
          </dl>
        </section>

        <section className="websites-feature">
          <div className="websites-feature-image" role="img" aria-label="A planted walkway passing beneath a city structure">
            <span className="websites-feature-sun" />
            <span className="websites-feature-bridge" />
            <span className="websites-feature-path" />
            <span className="websites-feature-plant websites-feature-plant-a" />
            <span className="websites-feature-plant websites-feature-plant-b" />
            <span className="websites-feature-person" />
          </div>
          <div className="websites-feature-caption">
            <span>View 02 · The long room</span>
            <p>
              “Infrastructure already has a public. Design simply gave that public
              somewhere to linger.”
            </p>
          </div>
        </section>

        <section className="websites-method" data-chapter="method" aria-labelledby="websites-method-title">
          <div className="websites-section-heading">
            <p className="websites-section-number">02 / Three moves</p>
            <h2 id="websites-method-title">Build for succession, not completion.</h2>
            <p>
              The project is less an object than a sequence. Each layer makes room
              for the next—water, plants, wildlife, then the rituals of a neighborhood.
            </p>
          </div>

          <div className="websites-move-grid">
            <article>
              <div className="websites-move-graphic websites-move-water" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <span>Move 01</span>
              <h3>Slow the water.</h3>
              <p>Cut the curb, fold the grade, and let every storm draw its own temporary lake.</p>
            </article>
            <article>
              <div className="websites-move-graphic websites-move-shade" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <span>Move 02</span>
              <h3>Borrow the structure.</h3>
              <p>Use the flyover as deep shade, a rain edge, and a frame for rooms without walls.</p>
            </article>
            <article>
              <div className="websites-move-graphic websites-move-wild" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <span>Move 03</span>
              <h3>Leave a little wild.</h3>
              <p>Plant densely, edit lightly, and let volunteer species write the second draft.</p>
            </article>
          </div>
        </section>

        <aside className="websites-quote">
          <p>“A finished landscape is a photograph. A living one is a conversation.”</p>
          <span>Mae Torres · community ecologist</span>
        </aside>

        <section className="websites-visit" data-chapter="visit" aria-labelledby="websites-visit-title">
          <div className="websites-visit-card">
            <p className="websites-kicker">Open field notes</p>
            <h2 id="websites-visit-title">Go while the asters are still awake.</h2>
            <p>
              The site is open from first light to 11 pm. Saturday walks leave the
              south gate at 9:30—no booking, no special shoes.
            </p>
            <dl>
              <div>
                <dt>Arrive</dt>
                <dd>18th &amp; Wells</dd>
              </div>
              <div>
                <dt>Transit</dt>
                <dd>Orange line · 8 min</dd>
              </div>
              <div>
                <dt>Best hour</dt>
                <dd>Before sunset</dd>
              </div>
            </dl>
          </div>
          <div className="websites-visit-orbit" aria-hidden="true">
            <span />
            <i />
            <b>41°52’</b>
          </div>
        </section>
      </main>

      <footer className="websites-footer">
        <div>
          <p className="websites-kicker">A journal for the inhabited world</p>
          <h2>Field notes, once a month.</h2>
        </div>
        {joined ? (
          <p className="websites-thanks" role="status">
            You’re on the list. See you outside.
          </p>
        ) : (
          <form onSubmit={joinFieldNotes}>
            <label htmlFor="websites-email">Email address</label>
            <div>
              <input id="websites-email" type="email" placeholder="you@example.com" required />
              <button type="submit">Join the field notes</button>
            </div>
          </form>
        )}
        <div className="websites-footer-line">
          <strong>COMMON / GROUND</strong>
          <span>Chicago · Rotterdam · Everywhere rain falls</span>
          <span>Issue 04 / 2026</span>
        </div>
      </footer>
    </div>
  );
}
