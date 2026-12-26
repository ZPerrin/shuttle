import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TestBenchSettings, TestBenchSettingsGroup, TestBenchSlide } from "./TestBench";
import { SlideLifecycleProvider, type SlideLifecycleState } from "./slideLifecycle";

function StubExperiment() {
  return <div>experiment</div>;
}

function StubSettings() {
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Experiment">{null}</TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

const covered: SlideLifecycleState = {
  slideId: "test-bench",
  scene: "canvas",
  isActive: false,
  reason: "canvas-covered",
};

describe("TestBenchSlide", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("defaults both prototype panes to light mode independent of the app shell theme", () => {
    document.documentElement.dataset.theme = "dark";

    const { container } = render(
      <TestBenchSlide
        slideId="test-bench-default-theme"
        titlePrefix="Default Theme"
        paneA={<StubExperiment />}
        paneB={<StubExperiment />}
        settingsA={<StubSettings />}
        settingsB={<StubSettings />}
      />,
    );

    const panes = container.querySelectorAll<HTMLElement>(".tb-pane");
    expect(panes).toHaveLength(2);
    expect(panes[0]).toHaveAttribute("data-theme", "light");
    expect(panes[1]).toHaveAttribute("data-theme", "light");

    fireEvent.click(screen.getByRole("button", { name: /Toggle light.*pane A/ }));
    expect(panes[0]).toHaveAttribute("data-theme", "dark");
    expect(panes[1]).toHaveAttribute("data-theme", "light");
  });

  it("does not bind its frame shortcut while covered", () => {
    const add = vi.spyOn(window, "addEventListener");
    render(
      <SlideLifecycleProvider state={covered}>
        <TestBenchSlide
          slideId="covered-test-bench"
          titlePrefix="Covered"
          paneA={<StubExperiment />}
          paneB={<StubExperiment />}
          settingsA={<StubSettings />}
          settingsB={<StubSettings />}
        />
      </SlideLifecycleProvider>,
    );

    expect(add).not.toHaveBeenCalledWith("keydown", expect.any(Function), true);
    add.mockRestore();
  });
});
