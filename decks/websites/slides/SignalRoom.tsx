import { useMemo, useState } from "react";
import "./signal-room.css";

type Zone = "All" | "North" | "River" | "South";
type ViewMode = "map" | "list";
type StationStatus = "nominal" | "watch" | "offline";

type Station = {
  id: string;
  name: string;
  zone: Exclude<Zone, "All">;
  status: StationStatus;
  temperature: number;
  moisture: number;
  canopy: number;
  x: number;
  y: number;
};

const stations: Station[] = [
  {
    id: "N-04",
    name: "Juniper Court",
    zone: "North",
    status: "nominal",
    temperature: 24.1,
    moisture: 68,
    canopy: 84,
    x: 31,
    y: 21,
  },
  {
    id: "N-11",
    name: "Kilbourn Roof",
    zone: "North",
    status: "watch",
    temperature: 28.6,
    moisture: 42,
    canopy: 31,
    x: 47,
    y: 31,
  },
  {
    id: "R-02",
    name: "Bend Wetland",
    zone: "River",
    status: "nominal",
    temperature: 22.8,
    moisture: 81,
    canopy: 76,
    x: 56,
    y: 57,
  },
  {
    id: "R-08",
    name: "Lock Garden",
    zone: "River",
    status: "offline",
    temperature: 25.2,
    moisture: 0,
    canopy: 63,
    x: 69,
    y: 47,
  },
  {
    id: "S-03",
    name: "18th Street",
    zone: "South",
    status: "nominal",
    temperature: 25.5,
    moisture: 59,
    canopy: 71,
    x: 38,
    y: 72,
  },
  {
    id: "S-09",
    name: "Prairie School",
    zone: "South",
    status: "watch",
    temperature: 29.1,
    moisture: 37,
    canopy: 45,
    x: 72,
    y: 78,
  },
];

const zones: Zone[] = ["All", "North", "River", "South"];

const stopSignalGesture = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

export function SignalRoomSlide() {
  const [zone, setZone] = useState<Zone>("All");
  const [selectedId, setSelectedId] = useState("R-02");
  const [view, setView] = useState<ViewMode>("map");
  const visibleStations = useMemo(
    () => stations.filter((station) => zone === "All" || station.zone === zone),
    [zone],
  );
  const selected =
    visibleStations.find((station) => station.id === selectedId) ?? visibleStations[0];

  const chooseZone = (nextZone: Zone) => {
    const nextStations = stations.filter(
      (station) => nextZone === "All" || station.zone === nextZone,
    );
    setZone(nextZone);
    if (!nextStations.some((station) => station.id === selectedId)) {
      setSelectedId(nextStations[0].id);
    }
  };

  return (
    <div
      className="websites-signal"
      data-view={view}
      data-testid="websites-signal"
      onPointerDown={stopSignalGesture}
      onWheelCapture={stopSignalGesture}
    >
      <aside className="websites-signal-sidebar">
        <button
          type="button"
          className="websites-signal-brand"
          aria-label="Kin Field Network"
        >
          <span>K</span>
          <strong>KIN</strong>
        </button>
        <nav aria-label="Workspace sections">
          <button type="button" className="is-active" aria-label="Signal room">
            <span>⌁</span>
            <em>Signal room</em>
          </button>
          <button type="button" aria-label="Stations">
            <span>⌾</span>
            <em>Stations</em>
          </button>
          <button type="button" aria-label="Reports">
            <span>▤</span>
            <em>Reports</em>
          </button>
          <button type="button" aria-label="Network settings">
            <span>⌘</span>
            <em>Network settings</em>
          </button>
        </nav>
        <div className="websites-signal-avatar" aria-label="Signed in as Maya">
          <span>MP</span>
          <i />
        </div>
      </aside>

      <main className="websites-signal-main">
        <header className="websites-signal-header">
          <div>
            <p>Field network / Chicago</p>
            <h1>Signal room</h1>
          </div>
          <div className="websites-network-status">
            <span>
              <i />5 of 6 reporting
            </span>
            <button type="button">Export brief</button>
          </div>
        </header>

        <section className="websites-signal-summary" aria-label="Network summary">
          <article>
            <span>Mean canopy temp</span>
            <strong>24.8°</strong>
            <small>−1.4° from yesterday</small>
            <svg viewBox="0 0 120 34" aria-hidden="true">
              <path d="M2 25 C17 26 19 15 33 19 S50 29 62 18 S81 9 91 14 S104 22 118 7" />
            </svg>
          </article>
          <article>
            <span>Soil reserve</span>
            <strong>61%</strong>
            <small>stable across 4 zones</small>
            <div className="websites-reserve-bar" aria-hidden="true">
              <i />
            </div>
          </article>
          <article>
            <span>Open attention</span>
            <strong>03</strong>
            <small>2 watch · 1 offline</small>
            <div className="websites-attention-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          </article>
        </section>

        <section className="websites-signal-workspace">
          <div className="websites-signal-explorer">
            <div className="websites-signal-toolbar">
              <div
                className="websites-zone-tabs"
                aria-label="Filter stations by zone"
              >
                {zones.map((option) => (
                  <button
                    type="button"
                    key={option}
                    className={zone === option ? "is-active" : ""}
                    aria-pressed={zone === option}
                    onClick={() => chooseZone(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div
                className="websites-view-toggle"
                aria-label="Choose station view"
              >
                <button
                  type="button"
                  className={view === "map" ? "is-active" : ""}
                  aria-pressed={view === "map"}
                  onClick={() => setView("map")}
                >
                  Map
                </button>
                <button
                  type="button"
                  className={view === "list" ? "is-active" : ""}
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                >
                  List
                </button>
              </div>
            </div>

            {view === "map" ? (
              <div
                className="websites-station-map"
                aria-label={`${zone} zone station map`}
              >
                <svg viewBox="0 0 760 420" aria-hidden="true">
                  <path
                    className="websites-map-river"
                    d="M510 -40 C436 88 573 130 492 232 C421 321 493 382 450 468"
                  />
                  <path
                    className="websites-map-grid"
                    d="M90 0 V420 M190 0 V420 M290 0 V420 M390 0 V420 M590 0 V420 M690 0 V420 M0 75 H760 M0 165 H760 M0 255 H760 M0 345 H760"
                  />
                  <path
                    className="websites-map-route"
                    d="M140 90 L240 128 L293 239 L425 198 L525 315 L650 330"
                  />
                </svg>
                {visibleStations.map((station) => (
                  <button
                    type="button"
                    key={station.id}
                    className={`websites-station-pin is-${station.status} ${selected?.id === station.id ? "is-selected" : ""}`}
                    style={{ left: `${station.x}%`, top: `${station.y}%` }}
                    aria-label={`${station.id} ${station.name}, ${station.status}`}
                    aria-pressed={selected?.id === station.id}
                    onClick={() => setSelectedId(station.id)}
                  >
                    <i />
                    <span>{station.id}</span>
                  </button>
                ))}
                <div className="websites-map-legend">
                  <span>
                    <i className="is-nominal" /> Nominal
                  </span>
                  <span>
                    <i className="is-watch" /> Watch
                  </span>
                  <span>
                    <i className="is-offline" /> Offline
                  </span>
                </div>
              </div>
            ) : (
              <div
                className="websites-station-list"
                aria-label={`${zone} zone station list`}
              >
                <div className="websites-station-list-head">
                  <span>Station</span>
                  <span>Zone</span>
                  <span>Temp</span>
                  <span>Soil</span>
                  <span>Status</span>
                </div>
                {visibleStations.map((station) => (
                  <button
                    type="button"
                    key={station.id}
                    className={selected?.id === station.id ? "is-selected" : ""}
                    onClick={() => setSelectedId(station.id)}
                  >
                    <strong>
                      {station.id} · {station.name}
                    </strong>
                    <span>{station.zone}</span>
                    <span>{station.temperature}°</span>
                    <span>{station.moisture}%</span>
                    <span className={`is-${station.status}`}>{station.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selected ? (
            <aside
              className="websites-station-detail"
              aria-label={`Selected station ${selected.id}`}
            >
              <div className="websites-station-detail-head">
                <div>
                  <span>
                    {selected.id} / {selected.zone}
                  </span>
                  <h2>{selected.name}</h2>
                </div>
                <i className={`is-${selected.status}`}>{selected.status}</i>
              </div>
              <div className="websites-station-reading">
                <span>Canopy temperature</span>
                <strong>{selected.temperature}°</strong>
                <small>Updated 42 sec ago</small>
              </div>
              <svg
                className="websites-station-chart"
                viewBox="0 0 250 90"
                role="img"
                aria-label="Selected station temperature trend"
              >
                <path
                  className="websites-chart-area"
                  d="M0 79 C24 68 32 72 52 54 S83 59 103 40 S137 28 156 42 S184 52 203 28 S229 17 250 9 V90 H0Z"
                />
                <path
                  className="websites-chart-line"
                  d="M0 79 C24 68 32 72 52 54 S83 59 103 40 S137 28 156 42 S184 52 203 28 S229 17 250 9"
                />
              </svg>
              <dl>
                <div>
                  <dt>Soil moisture</dt>
                  <dd>{selected.moisture}%</dd>
                </div>
                <div>
                  <dt>Canopy cover</dt>
                  <dd>{selected.canopy}%</dd>
                </div>
              </dl>
              <div className="websites-station-note">
                <span>Latest field note</span>
                <p>
                  {selected.status === "offline"
                    ? "Power handshake missed twice. Crew visit queued for the morning round."
                    : selected.status === "watch"
                      ? "Drying faster than the seven-day baseline. Recheck after tonight’s cycle."
                      : "Readings agree with the field sample. No intervention recommended."}
                </p>
              </div>
              <button type="button" className="websites-station-action">
                Open station record ↗
              </button>
            </aside>
          ) : null}
        </section>
      </main>
    </div>
  );
}
