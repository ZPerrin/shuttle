export type PresenterRailStop = {
  frameId: string;
  label: string;
};

type PresenterRailProps = {
  stops: PresenterRailStop[];
  activeIndex: number;
  isVisible: boolean;
  onSelect: (index: number) => void;
  onMove: (frameId: string, direction: -1 | 1) => void;
  onRemove: (frameId: string) => void;
};

export function PresenterRail({
  stops,
  activeIndex,
  isVisible,
  onSelect,
  onMove,
  onRemove,
}: PresenterRailProps) {
  if (!isVisible || stops.length === 0) {
    return null;
  }

  return (
    <nav className="presenter-rail" aria-label="Presenter rail" data-testid="presenter-rail">
      <ol className="presenter-rail-stops">
        {stops.map((stop, index) => {
          const stopNumber = index + 1;
          const isActive = index === activeIndex;

          return (
            <li
              key={stop.frameId}
              className={`presenter-rail-stop${isActive ? " presenter-rail-stop-active" : ""}`}
            >
              <button
                type="button"
                className="presenter-rail-chip"
                aria-label={`Go to route stop ${stopNumber}: ${stop.label}`}
                aria-current={isActive ? "step" : undefined}
                onClick={() => onSelect(index)}
              >
                <span className="presenter-rail-number">{stopNumber}</span>
                <span className="presenter-rail-label">{stop.label}</span>
              </button>
              <span className="presenter-rail-tools">
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Move route stop ${stopNumber} earlier`}
                  disabled={index === 0}
                  onClick={() => onMove(stop.frameId, -1)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Move route stop ${stopNumber} later`}
                  disabled={index === stops.length - 1}
                  onClick={() => onMove(stop.frameId, 1)}
                >
                  ›
                </button>
                <button
                  type="button"
                  className="presenter-rail-tool"
                  aria-label={`Remove route stop ${stopNumber} from route`}
                  onClick={() => onRemove(stop.frameId)}
                >
                  ×
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
