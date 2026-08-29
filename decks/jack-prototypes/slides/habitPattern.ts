// The habit panel's pure day projection, reconstructed for the bench from
// Jack's `frontend/src/trades/tracking/visualizations/habit/habitDay.ts`.
//
// Two things must hold for a treatment to be judged honestly, and both live
// here rather than in a component:
//
//   REAL GEOMETRY — the panel draws one light per day across the lens span, in
//   the same column counts the app uses (1 / 7 / 10 / 53-by-weekday). A
//   treatment that survives at 132px and turns to mush at 13px is a failed
//   treatment, so the 53x7 year wall has to be the real 53x7 year wall.
//
//   DETERMINISM — no Math.random and no `new Date()`. A slide that reshuffles
//   its gaps between renders cannot be compared against itself, let alone
//   against another treatment. The patterns below are a fixed-seed Markov walk,
//   so the same wall comes back every mount, every reload, every export.

export const LENS_KEYS = ["day", "week", "month", "year"] as const;

export type LensKey = (typeof LENS_KEYS)[number];

/** The lens span in days — Jack's `LENSES[].days` for the four drawable lenses.
 *  (`lifetime` has no daily grid; the app's panel refuses it, so does this.) */
export const LENS_DAYS: Record<LensKey, number> = { day: 1, week: 7, month: 30, year: 365 };

/** The cell edge each lens draws at, verbatim from habit.css's
 *  `.habit-panel[data-lens=…] { --habit-cell }`. These are the real numbers —
 *  the whole point of the bench is that the year wall is 13px, not "small". */
export const LENS_CELL_PX: Record<LensKey, number> = { day: 132, week: 52, month: 36, year: 13 };

/** Fixed column counts for the short spans, from habit.css's PANEL_COLUMNS.
 *  `year` is computed instead: its columns are weeks. */
const FIXED_COLUMNS: Partial<Record<LensKey, number>> = { day: 1, week: 7, month: 10 };

/** The weekday the year run opens on, standing in for the app's live
 *  `new Date()`. Pinned so the wall's ragged first column never moves between
 *  renders. Every value 0-6 yields 53 columns for a 365-day run; 3 (Wednesday)
 *  leaves a visible three-cell notch at the top-left, which is what the real
 *  wall looks like and worth drawing rather than smoothing away. */
export const YEAR_LEADING_WEEKDAY = 3;

export type HabitCell = { index: number; column: number; row: number };
export type HabitGrid = { columns: number; rows: number; cells: HabitCell[] };

/** Days -> their place on the panel. Short spans read left-to-right in rows;
 *  `year` stacks into seven weekday rows so a column is one week — the only
 *  arrangement that fits 365 lights without a scrollbar. */
export function habitGrid(lens: LensKey): HabitGrid {
  const length = LENS_DAYS[lens];
  const fixed = FIXED_COLUMNS[lens];

  if (fixed) {
    return {
      columns: fixed,
      rows: Math.ceil(length / fixed),
      cells: Array.from({ length }, (_, index) => ({
        index,
        column: (index % fixed) + 1,
        row: Math.floor(index / fixed) + 1,
      })),
    };
  }

  const leading = YEAR_LEADING_WEEKDAY;

  return {
    columns: Math.floor((length - 1 + leading) / 7) + 1,
    rows: 7,
    cells: Array.from({ length }, (_, index) => ({
      index,
      column: Math.floor((index + leading) / 7) + 1,
      row: ((index + leading) % 7) + 1,
    })),
  };
}

export const DENSITY_KEYS = ["dense", "sparse"] as const;

export type DensityKey = (typeof DENSITY_KEYS)[number];

/** What each pattern is for, in one line — rendered as the specimen's caption
 *  so nobody has to remember which wall they are looking at. */
export const DENSITY_COPY: Record<DensityKey, string> = {
  dense: "a kept habit — a solid wall with a few honest gaps",
  sparse: "a struggling habit — clusters, then long dark runs",
};

/** A two-state walk per pattern: `stay` is P(lit -> lit), `revive` is
 *  P(unlit -> lit). The pair sets both the lit share (revive / (revive + 1 -
 *  stay)) and the clumping — independent coin flips per day would scatter an
 *  even static, and real habit walls run in streaks. */
const WALK: Record<DensityKey, { seed: number; stay: number; revive: number; opensLit: boolean }> = {
  dense: { seed: 0x9e37, stay: 0.962, revive: 0.6, opensLit: true },
  sparse: { seed: 0x4f1b, stay: 0.64, revive: 0.155, opensLit: false },
};

/** A plain 32-bit LCG. Seeded per pattern, so the wall is a fixed artifact of
 *  this file rather than of when the slide happened to mount. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** The full 365-day run for a pattern. Every lens slices this same run, so the
 *  week panel is literally the tail of the year wall — switching lens narrows
 *  the window rather than inventing a different habit. */
function fullRun(density: DensityKey): boolean[] {
  const { seed, stay, revive, opensLit } = WALK[density];
  const next = lcg(seed);
  let lit = opensLit;

  return Array.from({ length: LENS_DAYS.year }, () => {
    lit = next() < (lit ? stay : revive);
    return lit;
  });
}

const RUNS: Record<DensityKey, boolean[]> = {
  dense: fullRun("dense"),
  sparse: fullRun("sparse"),
};

/** The lit/unlit run a lens draws: the last `days` of the pattern, because a
 *  lens span in Jack always ends on today. */
export function habitPattern(density: DensityKey, lens: LensKey): boolean[] {
  return RUNS[density].slice(LENS_DAYS.year - LENS_DAYS[lens]);
}

export function litCount(pattern: readonly boolean[]): number {
  return pattern.reduce((total, lit) => total + (lit ? 1 : 0), 0);
}

/** The longest run of one state — the property that separates "clusters and
 *  gaps" from even static, asserted in the tests rather than eyeballed. */
export function longestRun(pattern: readonly boolean[], of: boolean): number {
  let best = 0;
  let current = 0;

  for (const lit of pattern) {
    current = lit === of ? current + 1 : 0;
    best = Math.max(best, current);
  }

  return best;
}

/** The datum line under the panel, in the app's own words: Jack's
 *  `.habit-datum` renders `«name» · «lit» / «total» days`. */
export function datumLine(name: string, pattern: readonly boolean[]): string {
  return `${name} · ${litCount(pattern)} / ${pattern.length} days`;
}
