import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TreatmentsSlide } from "./Treatments";
import { UnlitDiagnosisSlide } from "./UnlitDiagnosis";
import { YearWallSlide } from "./YearWall";
import { habitPattern, litCount } from "./habitPattern";
import { ALL_SLIDERS } from "./habitTuning";

const jackCheckout = "/Users/zebulonperrin/IdeaProjects/jack";

/** Open one pane's settings drawer and hand back its live root. Every slide in
 *  the deck mounts the same bank, so this works for all three. */
function openDrawer(pane: "A" | "B"): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`Settings.*pane ${pane}`) }));
  const drawer = document.querySelector<HTMLElement>(".tb-drawer");
  expect(drawer, "the settings drawer did not open").not.toBeNull();
  return drawer as HTMLElement;
}

function sliderIn(drawer: HTMLElement, label: string): HTMLInputElement {
  const row = [...drawer.querySelectorAll<HTMLElement>("label.tb-slider")].find(
    (candidate) => candidate.querySelector("span")?.textContent === label,
  );
  expect(row, `no slider labelled "${label}"`).toBeDefined();
  return (row as HTMLElement).querySelector("input") as HTMLInputElement;
}

function radioIn(drawer: HTMLElement, label: string, option: string): HTMLInputElement {
  const row = [...drawer.querySelectorAll<HTMLElement>(".tb-radio")].find(
    (candidate) => candidate.querySelector("span")?.textContent === label,
  );
  expect(row, `no radio group labelled "${label}"`).toBeDefined();
  const input = (row as HTMLElement).querySelector<HTMLInputElement>(`input[value="${option}"]`);
  expect(input, `no "${option}" option under "${label}"`).not.toBeNull();
  return input as HTMLInputElement;
}

describe("every slide is a bench with live settings", () => {
  const slides = [
    { name: "Treatments", render: () => render(<TreatmentsSlide />) },
    { name: "Year Wall", render: () => render(<YearWallSlide />) },
    { name: "Unlit Diagnosis", render: () => render(<UnlitDiagnosisSlide />) },
  ];

  for (const slide of slides) {
    it(`${slide.name} mounts two panes, both driving the full shared bank`, () => {
      const { container } = slide.render();
      expect(container.querySelectorAll(".tb-pane")).toHaveLength(2);

      for (const pane of ["A", "B"] as const) {
        const drawer = openDrawer(pane);
        // The whole parameter space reaches every slide — no bespoke subset.
        expect(drawer.querySelectorAll("input[type=range]")).toHaveLength(ALL_SLIDERS.length);
        for (const { label } of ALL_SLIDERS) {
          expect(sliderIn(drawer, label)).toBeInstanceOf(HTMLInputElement);
        }
        // And the discrete mechanisms, which are choices because they are
        // either/ors rather than magnitudes.
        for (const group of ["Preset", "Light", "Span", "Density", "Unlit fill", "Anchor", "Lit from"]) {
          expect(
            [...drawer.querySelectorAll(".tb-radio span")].some((node) => node.textContent === group),
            `${slide.name} pane ${pane} is missing the "${group}" control`,
          ).toBe(true);
        }
        openDrawer(pane);
      }
    });
  }
});

describe("Jack Prototypes — the bench", () => {
  it("opens with the chosen direction against the shipped control", () => {
    const { container } = render(<TreatmentsSlide />);
    const boards = container.querySelectorAll<HTMLElement>(".hlt-board");

    expect(boards).toHaveLength(2);
    expect(boards[0]).toHaveAttribute("data-preset", "console");
    expect(boards[1]).toHaveAttribute("data-preset", "baseline");
    // The control renders the unmodified shipped block, never a reconstruction.
    expect(boards[0].querySelector(".hl-panel")).toHaveAttribute("data-mode", "parametric");
    expect(boards[1].querySelector(".hl-panel")).toHaveAttribute("data-mode", "shipped");
    // A lens is fitted, so the cap is one material and the lamp carries state.
    expect(boards[0].querySelector(".hl-panel")).toHaveAttribute("data-lens", "on");
    // ...and it says so where it matters: console holds, the baseline flips.
    expect(boards[0].querySelector(".hlt-verdict")?.textContent).toBe("holds in both themes");
    expect(boards[1].querySelector(".hlt-verdict")).toHaveAttribute("data-flips", "true");
  });

  it("wraps every wall in the app's chrome, never a blank card", () => {
    const { container } = render(<TreatmentsSlide />);

    for (const mock of container.querySelectorAll<HTMLElement>(".hl-hud")) {
      expect(mock.querySelectorAll(".hl-crop")).toHaveLength(4);
      const chips = [...mock.querySelectorAll<HTMLButtonElement>(".hl-chip")];
      expect(chips.map((chip) => chip.textContent)).toEqual([
        "day",
        "week",
        "month",
        "year",
        "lifetime",
      ]);
      expect(chips[4]).toBeDisabled();
      expect(mock.querySelector(".hl-datum")?.textContent).toBe(
        `reading habit · ${litCount(habitPattern("dense", "month"))} / 30 days`,
      );
    }
  });

  it("drives the cell size continuously and names the lens it lands on", () => {
    const { container } = render(<TreatmentsSlide />);
    const readout = () => container.querySelector(".hlt-board .hl-readout")?.textContent;

    expect(readout()).toBe("36px · month · 10 × 3");

    const drawer = openDrawer("A");
    const cell = sliderIn(drawer, "cell px");
    // Continuous, not four fixed lens sizes: an off-lens value is legal and
    // reports the nearest landmark.
    fireEvent.change(cell, { target: { value: "77" } });
    expect(readout()).toBe("77px · week · 10 × 3");
    fireEvent.change(cell, { target: { value: "13" } });
    expect(readout()).toBe("13px · year · 10 × 3");
    expect(container.querySelector<HTMLElement>(".hlt-board .hl-panel")?.style.getPropertyValue(
      "--habit-cell",
    )).toBe("13px");
  });

  it("puts the unlit offset on the light and keeps the wall it is judged on", () => {
    const { container } = render(<TreatmentsSlide />);
    const panel = () => container.querySelector<HTMLElement>(".hlt-board .hl-panel");
    const litBefore = panel()?.querySelectorAll(".hl-light.is-lit").length;

    const drawer = openDrawer("A");
    fireEvent.change(sliderIn(drawer, "unlit ΔL"), { target: { value: "0.08" } });

    expect(panel()?.style.getPropertyValue("--hl-unlit-dl")).toBe("0.08");
    // A slider move must never reshuffle the wall underneath the tuning.
    expect(panel()?.querySelectorAll(".hl-light.is-lit")).toHaveLength(litBefore as number);
  });

  it("reads custom once a tuning leaves its preset, and jumps back on demand", () => {
    const { container } = render(<TreatmentsSlide />);
    const board = () => container.querySelectorAll<HTMLElement>(".hlt-board")[0];

    const drawer = openDrawer("A");
    fireEvent.change(sliderIn(drawer, "skirt ÷ cell"), { target: { value: "0.2" } });
    expect(board()).toHaveAttribute("data-preset", "custom");

    fireEvent.click(radioIn(drawer, "Preset", "socket"));
    expect(board()).toHaveAttribute("data-preset", "socket");
    expect(board().querySelector(".hl-panel")).toHaveAttribute("data-edge", "below");
  });

  it("lets a light be pressed, because a switch has to be felt", () => {
    const { container } = render(<TreatmentsSlide />);
    const light = container.querySelector<HTMLElement>(".hlt-board .hl-light") as HTMLElement;
    const lit = light.classList.contains("is-lit");

    fireEvent.click(light);

    expect(light.classList.contains("is-lit")).toBe(!lit);
    expect(light).toHaveAttribute("aria-pressed", String(!lit));
  });
});

describe("Jack Prototypes — the year wall", () => {
  it("opens both panes on 365 lights in the real 53 × 7 grid at 13px", () => {
    const { container } = render(<YearWallSlide />);
    const panels = container.querySelectorAll<HTMLElement>(".hlw-board .hl-panel");

    expect(panels).toHaveLength(2);
    for (const panel of panels) {
      expect(panel).toHaveAttribute("data-span", "year");
      expect(panel.querySelectorAll(".hl-light")).toHaveLength(365);
      expect(panel.style.getPropertyValue("--hl-cols")).toBe("53");
      expect(panel.style.getPropertyValue("--habit-cell")).toBe("13px");
    }
    // The width a pane has to clear before it is showing real scale.
    for (const geom of container.querySelectorAll(".hlw-geom")) {
      expect(geom.textContent).toBe("wall 786px authored");
    }
  });

  it("keeps the span live in the mock lens strip", () => {
    const { container } = render(<YearWallSlide />);
    const strip = container.querySelector<HTMLElement>(".hlw-board .hl-lens-strip") as HTMLElement;

    expect(within(strip).getByText("year")).toHaveAttribute("data-active", "true");
    fireEvent.click(within(strip).getByText("week"));

    const panel = container.querySelector<HTMLElement>(".hlw-board .hl-panel");
    expect(panel).toHaveAttribute("data-span", "week");
    expect(panel?.querySelectorAll(".hl-light")).toHaveLength(7);
  });
});

describe("Jack Prototypes — the live diagnosis", () => {
  it("measures both themes at once in each pane, not just the pane's own", () => {
    const { container } = render(<UnlitDiagnosisSlide />);
    const boards = container.querySelectorAll<HTMLElement>(".hld-board");

    expect(boards).toHaveLength(2);
    for (const board of boards) {
      expect([...board.querySelectorAll(".hld-strip")].map((s) => s.getAttribute("data-theme"))).toEqual(
        ["light", "dark"],
      );
    }
    // A opens on keycap (holds), B on the shipped baseline (flips both ways).
    expect(boards[0].querySelector(".hld-verdict")?.textContent).toBe("holds in both themes");
    expect(boards[1].querySelector(".hld-verdict")?.textContent).toBe("flips between themes");
  });

  it("answers the unlit slider live — the rows move as it crosses zero", () => {
    const { container } = render(<UnlitDiagnosisSlide />);
    const rows = () => container.querySelectorAll<HTMLElement>(".hld-board .hld-row");
    const unlitRow = () => rows()[1];

    expect(unlitRow().textContent).toContain("−0.022");
    expect(unlitRow().textContent).toContain("tile");

    const drawer = openDrawer("A");
    fireEvent.change(sliderIn(drawer, "unlit ΔL"), { target: { value: "0.05" } });
    expect(unlitRow().textContent).toContain("+0.050");
    expect(unlitRow().textContent).toContain("opening");
    // Still agreeing across themes — a signed offset off the paper cannot flip.
    expect(unlitRow()).not.toHaveAttribute("data-disagrees");

    fireEvent.change(sliderIn(drawer, "unlit ΔL"), { target: { value: "0" } });
    expect(unlitRow().textContent).toContain("flush");
  });

  it("flags the row where the two themes disagree, and only that row", () => {
    const { container } = render(<UnlitDiagnosisSlide />);
    const drawer = openDrawer("A");

    // The lit face inverts in every tuning, so its row always disagrees; the
    // unlit row only does once the fill stops being a signed offset.
    const rowsA = () => container.querySelectorAll<HTMLElement>(".hld-board .hld-row");
    expect(rowsA()[1]).not.toHaveAttribute("data-disagrees");
    expect(rowsA()[2]).toHaveAttribute("data-disagrees", "true");
    expect(rowsA()[3]).not.toHaveAttribute("data-disagrees");

    fireEvent.click(radioIn(drawer, "Unlit fill", "--rule"));
    expect(rowsA()[1]).toHaveAttribute("data-disagrees", "true");

    fireEvent.click(radioIn(drawer, "Anchor", "literal"));
    expect(rowsA()[3]).toHaveAttribute("data-disagrees", "true");
    expect(container.querySelector(".hld-board .hld-verdict")?.textContent).toBe(
      "flips between themes",
    );
  });
});

describe("the deck's source discipline", () => {
  it("never reaches into Jack's checkout at build time — the tokens are lifted, not linked", () => {
    for (const file of [
      "HabitPanel.tsx",
      "HabitSettings.tsx",
      "Treatments.tsx",
      "YearWall.tsx",
      "UnlitDiagnosis.tsx",
      "habitTokens.css",
      "habitTreatments.css",
    ]) {
      expect(readFileSync(path.join(__dirname, file), "utf8")).not.toContain(jackCheckout);
    }
  });

  it("keeps every pane board inside the test bench frame's own positioned pane", () => {
    // `.tb-pane` is the positioned ancestor, so a board may be absolute — the
    // idiom `.sct-board` uses. What must never happen again is a whole-slide
    // root doing it: `.slide-content` is not positioned, and such a root
    // escapes to the canvas plane and paints over its neighbouring cards.
    for (const file of ["Treatments.css", "YearWall.css", "UnlitDiagnosis.css"]) {
      const css = readFileSync(path.join(__dirname, file), "utf8");
      expect(css, file).toContain("position: absolute;");
      expect(css, file).not.toContain(".hl-slide");
    }
  });
});
