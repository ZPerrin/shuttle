import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PresenterRail, type PresenterRailStop } from "./PresenterRail";

const stops: PresenterRailStop[] = [
  { frameId: "a-frame-001", label: "Opening thesis" },
  { frameId: "b-frame-001", label: "Compounding" },
  { frameId: "c-frame-001", label: "Field" },
];

function renderRail(overrides: Partial<Parameters<typeof PresenterRail>[0]> = {}) {
  const props = {
    stops,
    activeIndex: 1,
    isVisible: true,
    onSelect: vi.fn(),
    onMove: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };

  render(<PresenterRail {...props} />);

  return props;
}

describe("PresenterRail", () => {
  it("renders numbered stops in route order with the active stop marked", () => {
    renderRail();

    const rail = screen.getByRole("navigation", { name: "Presenter rail" });
    const chips = within(rail).getAllByRole("button", { name: /^Go to route stop/ });

    expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual([
      "Go to route stop 1: Opening thesis",
      "Go to route stop 2: Compounding",
      "Go to route stop 3: Field",
    ]);
    expect(chips[1]).toHaveAttribute("aria-current", "step");
    expect(chips[0]).not.toHaveAttribute("aria-current");
  });

  it("selects a stop by index", () => {
    const { onSelect } = renderRail();

    fireEvent.click(screen.getByRole("button", { name: "Go to route stop 3: Field" }));

    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("moves and removes stops by frame id", () => {
    const { onMove, onRemove } = renderRail();

    fireEvent.click(screen.getByRole("button", { name: "Move route stop 2 earlier" }));
    expect(onMove).toHaveBeenCalledWith("b-frame-001", -1);

    fireEvent.click(screen.getByRole("button", { name: "Move route stop 2 later" }));
    expect(onMove).toHaveBeenCalledWith("b-frame-001", 1);

    fireEvent.click(screen.getByRole("button", { name: "Remove route stop 1 from route" }));
    expect(onRemove).toHaveBeenCalledWith("a-frame-001");
  });

  it("disables moves that would leave the route bounds", () => {
    renderRail();

    expect(screen.getByRole("button", { name: "Move route stop 1 earlier" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move route stop 3 later" })).toBeDisabled();
  });

  it("renders nothing when hidden or empty", () => {
    const { container } = render(
      <PresenterRail
        stops={stops}
        activeIndex={0}
        isVisible={false}
        onSelect={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();

    const { container: emptyContainer } = render(
      <PresenterRail
        stops={[]}
        activeIndex={0}
        isVisible
        onSelect={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(emptyContainer).toBeEmptyDOMElement();
  });
});
