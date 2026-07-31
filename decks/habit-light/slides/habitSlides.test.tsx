import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TreatmentsSlide } from "./Treatments";
import { UnlitDiagnosisSlide } from "./UnlitDiagnosis";
import { YearWallSlide } from "./YearWall";
import { habitPattern, litCount } from "./habitPattern";

const tokens = readFileSync(path.join(__dirname, "habitTokens.css"), "utf8");
const jackTokens = "/Users/zebulonperrin/IdeaProjects/jack";

describe("Habit Light — the treatments bench", () => {
  it("opens with the shipped baseline as the control against an untried candidate", () => {
    const { container } = render(<TreatmentsSlide />);

    const boards = container.querySelectorAll<HTMLElement>(".hlt-board");
    expect(boards).toHaveLength(2);
    expect(boards[0]).toHaveAttribute("data-treatment", "baseline");
    expect(boards[1]).toHaveAttribute("data-treatment", "blueprint");
    // Both panes open light, per the test bench frame's convention.
    expect(boards[0]).toHaveAttribute("data-theme", "light");
    expect(boards[1]).toHaveAttribute("data-theme", "light");
  });

  it("shows every lens at its real cell size rather than one convenient scale", () => {
    const { container } = render(<TreatmentsSlide />);
    const paneA = container.querySelectorAll<HTMLElement>(".hlt-board")[0];
    const panels = paneA.querySelectorAll<HTMLElement>(".hl-panel");

    expect([...panels].map((panel) => panel.dataset.lens)).toEqual(["day", "week", "month"]);
    expect(panels[1].querySelectorAll(".hl-light")).toHaveLength(7);
    expect(panels[2].querySelectorAll(".hl-light")).toHaveLength(30);
    // The specimen strip carries both states at the largest size, which is
    // where an unlit cell's relationship to the paper is most damning.
    expect(panels[0].querySelectorAll(".hl-light.is-lit")).toHaveLength(1);
    expect(panels[0].querySelectorAll(".hl-light:not(.is-lit)")).toHaveLength(1);
  });

  it("re-renders the same wall under a swapped treatment, geometry untouched", () => {
    const { container } = render(<TreatmentsSlide />);
    const before = container
      .querySelectorAll<HTMLElement>(".hlt-board")[0]
      .querySelectorAll(".hl-light.is-lit").length;

    fireEvent.click(screen.getByRole("button", { name: /Settings.*pane A/ }));
    const socket = screen.getAllByRole("radio").find((input) => input.getAttribute("value") === "socket");
    expect(socket).toBeDefined();
    fireEvent.click(socket!);

    const paneA = container.querySelectorAll<HTMLElement>(".hlt-board")[0];
    expect(paneA).toHaveAttribute("data-treatment", "socket");
    expect(paneA.querySelectorAll(".hl-light.is-lit")).toHaveLength(before);
    for (const light of paneA.querySelectorAll<HTMLElement>(".hl-light")) {
      expect(light).toHaveAttribute("data-treatment", "socket");
    }
  });

  it("swaps the wall the treatment is judged on without touching the treatment", () => {
    const { container } = render(<TreatmentsSlide />);

    fireEvent.click(screen.getByRole("button", { name: /Settings.*pane A/ }));
    const sparse = screen.getAllByRole("radio").find((input) => input.getAttribute("value") === "sparse");
    fireEvent.click(sparse!);

    const paneA = container.querySelectorAll<HTMLElement>(".hlt-board")[0];
    const month = paneA.querySelector<HTMLElement>('.hl-panel[data-lens="month"]');
    expect(paneA).toHaveAttribute("data-treatment", "baseline");
    expect(month?.querySelectorAll(".hl-light.is-lit")).toHaveLength(
      litCount(habitPattern("sparse", "month")),
    );
  });

  it("lets a light be pressed, because a switch has to be felt and not argued about", () => {
    const { container } = render(<TreatmentsSlide />);
    const week = container.querySelector<HTMLElement>('.hl-panel[data-lens="week"]');
    const light = week!.querySelector<HTMLElement>(".hl-light")!;
    const lit = light.classList.contains("is-lit");

    fireEvent.click(light);

    expect(light.classList.contains("is-lit")).toBe(!lit);
    expect(light).toHaveAttribute("aria-pressed", String(!lit));
  });
});

describe("Habit Light — the year wall, in context", () => {
  it("draws 365 lights in a 53-column weekday grid at the app's real 13px cell", () => {
    const { container } = render(<YearWallSlide />);
    const panels = container.querySelectorAll<HTMLElement>(".hl-panel");

    // One wall per theme, stacked.
    expect(panels).toHaveLength(2);
    for (const panel of panels) {
      expect(panel).toHaveAttribute("data-lens", "year");
      expect(panel.querySelectorAll(".hl-light")).toHaveLength(365);
      expect(panel.style.getPropertyValue("--hl-cols")).toBe("53");
    }
    // The 13px is not a magic number in a component — it is habit.css's own,
    // asserted against the stylesheet.
    const sheet = readFileSync(path.join(__dirname, "habitTreatments.css"), "utf8");
    expect(sheet).toContain('.hl-panel[data-lens="year"] {\n  --habit-cell: 13px;');
  });

  it("stacks light over dark, so a fix for one cannot silently break the other", () => {
    const { container } = render(<YearWallSlide />);
    const mocks = container.querySelectorAll<HTMLElement>(".hl-hud");

    expect([...mocks].map((mock) => mock.dataset.theme)).toEqual(["light", "dark"]);
    for (const mock of mocks) {
      expect(mock.classList.contains("hl-theme")).toBe(true);
    }
  });

  it("wraps every wall in the app's surrounding chrome, never a blank card", () => {
    const { container } = render(<YearWallSlide />);

    for (const mock of container.querySelectorAll<HTMLElement>(".hl-hud")) {
      // Crop marks at all four corners.
      expect(mock.querySelectorAll(".hl-crop")).toHaveLength(4);
      // The lens strip, with the dead lifetime chip present and disabled
      // exactly as the app renders it.
      const chips = [...mock.querySelectorAll<HTMLButtonElement>(".hl-chip")];
      expect(chips.map((chip) => chip.textContent)).toEqual([
        "day",
        "week",
        "month",
        "year",
        "lifetime",
      ]);
      expect(chips[3]).toHaveAttribute("data-active", "true");
      expect(chips[4]).toBeDisabled();
      // The small-caps datum callout, computed from the wall on screen.
      expect(mock.querySelector(".hl-datum")?.textContent).toBe(
        `reading habit · ${litCount(habitPattern("dense", "year"))} / 365 days`,
      );
    }
  });

  it("steps the lens live, re-laying both walls out of the same 365-day run", () => {
    const { container } = render(<YearWallSlide />);

    fireEvent.click(container.querySelectorAll<HTMLButtonElement>(".hl-chip")[1]);

    for (const panel of container.querySelectorAll<HTMLElement>(".hl-panel")) {
      expect(panel).toHaveAttribute("data-lens", "week");
      expect(panel.querySelectorAll(".hl-light")).toHaveLength(7);
    }
  });

  it("switches treatment across both themes at once", () => {
    const { container } = render(<YearWallSlide />);

    fireEvent.click(screen.getByRole("button", { name: "keycap" }));

    for (const panel of container.querySelectorAll<HTMLElement>(".hl-panel")) {
      expect(panel).toHaveAttribute("data-treatment", "keycap");
    }
  });
});

describe("Habit Light — the unlit diagnosis", () => {
  it("puts every treatment against both themes and names which ones flip", () => {
    const { container } = render(<UnlitDiagnosisSlide />);
    const rows = container.querySelectorAll<HTMLElement>(".hld-row");

    expect(rows).toHaveLength(4);
    for (const row of rows) {
      const cells = row.querySelectorAll<HTMLElement>(".hld-cell");
      expect([...cells].map((cell) => cell.dataset.theme)).toEqual(["light", "dark"]);
    }

    // Baseline and Keycap change what they say between themes; Blueprint and
    // Socket hold.
    expect([...rows].map((row) => row.dataset.flips)).toEqual([
      "true",
      undefined,
      undefined,
      "true",
    ]);
  });

  it("reads its numbers off the verbatim token lift", () => {
    expect(tokens).toContain("--rule: oklch(0.88 0.005 85);");
    expect(tokens).toContain("--rule: oklch(0.3 0.012 250);");

    const { container } = render(<UnlitDiagnosisSlide />);
    const baseline = container.querySelectorAll<HTMLElement>(".hld-row")[0];
    const readouts = [...baseline.querySelectorAll(".hld-readout")].map((node) => node.textContent);

    expect(readouts[0]).toContain("darker than paper");
    expect(readouts[1]).toBe("lit from above · convex");
    expect(readouts[2]).toContain("lighter than paper");
    expect(readouts[3]).toBe("lit from below · concave");
  });
});

describe("the deck's source discipline", () => {
  it("keeps the two whole-slide surfaces inside their own layout box", () => {
    // `.slide-content` is not a positioned ancestor, so a slide root with
    // `position: absolute; inset: 0` escapes to the canvas plane and paints
    // over its neighbouring cards. It did exactly that once. The test bench's
    // boards may still be absolute — `.tb-pane` positions them.
    for (const [file, selector] of [
      ["YearWall.css", ".hlw-slide {"],
      ["UnlitDiagnosis.css", ".hld-slide {"],
    ]) {
      const css = readFileSync(path.join(__dirname, file), "utf8");
      const block = css.slice(css.indexOf(selector), css.indexOf("}", css.indexOf(selector)));
      expect(block, file).toContain("position: relative;");
      expect(block, file).toContain("width: 100%;");
      expect(block, file).toContain("height: 100%;");
    }
  });

  it("never reaches into Jack's checkout at build time — the tokens are lifted, not linked", () => {
    for (const file of ["HabitPanel.tsx", "Treatments.tsx", "YearWall.tsx", "UnlitDiagnosis.tsx"]) {
      expect(readFileSync(path.join(__dirname, file), "utf8")).not.toContain(jackTokens);
    }
    expect(tokens).not.toContain(jackTokens);
  });
});
