---
kind: plan
status: draft
updated: 2026-07-24
---
# Deck Creation Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the deck creation workflow spec ([docs/specs/2026-07-24-deck-creation-workflow-spec.md](../specs/2026-07-24-deck-creation-workflow-spec.md)): three canonical slide templates (blank / test bench / diagram), a deterministic scaffold kit with a dev-endpoint mouth (the `N` Create surface) and a CLI mouth, immediate file-system persistence.

**Architecture:** A pure scaffold kit (`webapp/src/scaffold/`) plans file writes; a node-side executor (`scaffoldFs.ts`) performs them; a `/__shuttle/scaffold` vite dev plugin (built on the existing `devEndpointKit`) and a `scripts/new.mjs` CLI are its two mouths. The Test Bench frame graduates from the-lab to `webapp/src/slides/` first (vocabulary migration Bench → Test Bench), corpus assertions become derived, and per-deck shape tests colocate into `decks/<id>/` so a stamp touches only its own deck folder.

**Tech Stack:** React 19, Vite 6 dev-server middleware, Vitest + Testing Library (jsdom), Biome, Node 24 (native type-stripping lets `.mjs` scripts import the kit's `.ts` directly — kit modules must use erasable-only TS syntax: no enums, no namespaces).

**Naming correction carried into the spec:** the operator-facing surface is **Create** (surface id `create`, component `CreateSurface`) — the command is already labeled "Create slide", and "summon" is existing taxonomy vocabulary for opening chrome surfaces. Task 9 updates the spec's taxonomy list accordingly.

**Conventions for every task:**
- Run all commands from `webapp/` unless the step says otherwise.
- The full gate is `npm run gate` (tsc -b + biome over webapp and ../decks + vitest). Run it before every commit.
- Shell-side edits (`git mv`, `sed`) invalidate the harness Edit tool's read state — re-read files between shell edits and Edit/Write.
- Commit messages end with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Graduate the bench as Test Bench

One vocabulary migration: `Bench*` exports rename to `TestBench*`, the file moves from `decks/the-lab/slides/Bench.tsx` to `webapp/src/slides/TestBench.tsx`, the frame's `tl-` CSS prefix becomes `tb-`, and the taxonomy row renames. The-lab keeps its experiments (`tla-`, `tlc-` prefixes stay).

**Files:**
- Move: `decks/the-lab/slides/Bench.tsx` → `webapp/src/slides/TestBench.tsx`
- Move: `decks/the-lab/slides/Bench.css` → `webapp/src/slides/TestBench.css`
- Modify: `decks/the-lab/slides/ChromeLabSlide.tsx`, `decks/the-lab/slides/VisualAttentionSlide.tsx` (imports + ~70 identifier uses)
- Modify: `webapp/src/chrome/useChromeDrag.ts` (1 comment reference)
- Modify: `docs/taxonomy.md:63` (Bench row), `decks/the-lab/README.md`, `decks/the-lab/index.ts:1` (comment), `decks/README.md` (bench mentions)

- [ ] **Step 1: Census the tokens** (from the repo root)

```bash
grep -rn "Bench" --include="*.ts" --include="*.tsx" --include="*.css" --include="*.md" webapp decks docs | grep -v node_modules > /tmp/bench-census.txt
grep -rioE '[."]tl-[a-z0-9-]+' decks webapp | sort -u
```

Expected: identifier hits only in the three the-lab slide files, `useChromeDrag.ts`, and docs; `tl-` classes only in `Bench.tsx`/`Bench.css` (the frame — `tla-`/`tlc-` are separate prefixes and stay). If the census surfaces other consumers (e.g. a stylesheet contract test asserting `tl-` rules), add them to this task's sweep before proceeding.

- [ ] **Step 2: Move the files with history**

```bash
git mv decks/the-lab/slides/Bench.tsx webapp/src/slides/TestBench.tsx
git mv decks/the-lab/slides/Bench.css webapp/src/slides/TestBench.css
```

- [ ] **Step 3: Rename identifiers in the moved file** (re-read it first — the shell move invalidated read state)

Rename map (exact, complete):

| Old | New |
|---|---|
| `BenchSlide` | `TestBenchSlide` |
| `BenchSlideProps` | `TestBenchSlideProps` |
| `BenchPane` | `TestBenchPane` |
| `BenchPaneLabel` | `TestBenchPaneLabel` |
| `BenchTint` | `TestBenchTint` |
| `BENCH_TINT_A` / `BENCH_TINT_B` | `TEST_BENCH_TINT_A` / `TEST_BENCH_TINT_B` |
| `useBenchTheme` | `useTestBenchTheme` |
| `useBenchPane` | `useTestBenchPane` |
| `BenchSliderDef` | `TestBenchSliderDef` |
| `BenchSettings` | `TestBenchSettings` |
| `BenchSettingsGroup` | `TestBenchSettingsGroup` |
| `BenchSliders` | `TestBenchSliders` |
| `BenchChoice` | `TestBenchChoice` |
| `BenchRadio` | `TestBenchRadio` |
| `BenchColor` | `TestBenchColor` |

Also in `TestBench.tsx`:
- `import "./Bench.css"` → `import "./TestBench.css"`.
- `TestBench.tsx` exports its own `isTextEntryTarget` (old line 127). Compare with `webapp/src/lib/dom.ts`'s `isTextEntryTarget`; if behaviorally identical, delete the local copy and import from `../lib/dom`. If they differ, keep the local one un-exported and note the difference in a comment.
- Fix any relative imports that pointed at webapp from the deck side (e.g. `../../../webapp/src/...` becomes `../...`).
- Sweep `tl-` class strings to `tb-` in both `TestBench.tsx` and `TestBench.css` (census list from Step 1; BSD sed caveats apply — prefer the harness Edit tool per token).
- Update prose comments that say "bench" as the frame's name to "test bench".

- [ ] **Step 4: Update the consumers**

In `ChromeLabSlide.tsx` and `VisualAttentionSlide.tsx`: import path becomes `"../../../webapp/src/slides/TestBench"`, and every identifier from the rename map updates. In `webapp/src/chrome/useChromeDrag.ts` update the comment reference. In `decks/the-lab/index.ts` update the header comment (`slides/Bench.tsx` → the graduated home).

- [ ] **Step 5: Update docs**

- `docs/taxonomy.md` Bench row: term becomes **Test Bench**, anchor becomes `TestBenchSlide` (`webapp/src/slides/TestBench.tsx`), body updated: it is now the graduated A/B prototyping frame (deck-author-facing API, same stability posture as `rowDeckContent`); the-lab remains its worked example; frame prefix is `tb-`.
- `decks/the-lab/README.md`: update anatomy/spin-up references (file paths, component names, `tl-` → `tb-`).
- `decks/README.md`: sweep "bench"-as-frame mentions.

- [ ] **Step 6: Gate**

```bash
npm run gate
```

Expected: PASS. The the-lab suites (`webapp/src/decks/the-lab.test.ts`, `decks/the-lab/slides/*.test.*`) now exercise the graduated frame from its new home.

- [ ] **Step 7: Verify no stragglers, then commit** (from repo root)

```bash
grep -rn "BenchSlide\|useBenchPane\|BENCH_TINT\|Bench\.css\|slides/Bench" --include="*.ts" --include="*.tsx" --include="*.css" --include="*.md" webapp decks docs | grep -v TestBench | grep -v node_modules
```

Expected: no hits. Then:

```bash
git add -A && git commit -m "refactor(slides): bench graduates as Test Bench — frame moves to webapp/src/slides, tb- prefix, taxonomy renames"
```

---

### Task 2: Derive corpus assertions; colocate per-deck shape tests

After this task, registering a new deck or slide keeps the gate green without touching any webapp test file.

**Files:**
- Modify: `webapp/src/decks/registry.ts` (export `CANVAS_DECK_ORDER`)
- Modify: `webapp/src/decks/registry.test.ts`
- Move: `webapp/src/decks/{clockwork,spectra,freight,the-lab,drawn-overview,facet}.test.ts` → `decks/<id>/deck.shape.test.ts`
  (roster note: `service-overview` was deleted at this branch's base and master's `facet` deck merged in — facet replaces it throughout this plan)
- Audit: `webapp/src/App.test.tsx`

- [ ] **Step 1: Export the order list**

In `registry.ts`, change `const CANVAS_DECK_ORDER` to `export const CANVAS_DECK_ORDER`.

- [ ] **Step 2: Make the catalog-order test derived**

In `registry.test.ts`, replace the hardcoded `expect(ids).toEqual([...])` with:

```ts
import { CANVAS_DECK_ORDER, deckCatalog } from "./registry";

it("orders the catalog by canvas order, unknown decks trailing alphabetically", () => {
  const ids = deckCatalog.map((meta) => meta.id);
  const named = CANVAS_DECK_ORDER.filter((id) => ids.includes(id));

  expect(ids.slice(0, named.length)).toEqual(named);

  const extras = ids.slice(named.length);
  expect(extras).toEqual([...extras].sort((a, b) => a.localeCompare(b)));
});
```

Keep every other test in the file unchanged.

- [ ] **Step 3: Run the registry suite**

```bash
npx vitest run src/decks/registry.test.ts
```

Expected: PASS.

- [ ] **Step 4: Colocate the six shape tests**

For each of `clockwork`, `spectra`, `freight`, `the-lab`, `drawn-overview`, `facet` (from repo root):

```bash
git mv webapp/src/decks/<id>.test.ts decks/<id>/deck.shape.test.ts
```

Then edit each moved file (re-read after the move):
- The deck import becomes `import deck from "./index";` (was `import <name> from "../../../decks/<id>";`) — rename the local binding accordingly or keep the deck's name.
- Assertion helpers import becomes `import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";`.
- Everything else (EXPECTED_IDS, RESERVED_SEARCH_TERMS, test bodies) stays verbatim.

Vitest discovery already covers `decks/**` (see `webapp/vite.config.ts` `test.dir`/`include` — the coupled pair; do not touch it).

- [ ] **Step 5: Audit App.test.tsx for remaining hardcoded corpus counts**

```bash
grep -n "clockwork\|spectra\|freight\|the-lab\|drawn-overview\|facet\|results" src/App.test.tsx
```

`totalRegisteredSlideCount()` already derives the search total. For any remaining assertion that would break when a deck/slide is *added* (deck row positions, absolute counts), rewrite it to derive from `getRegisteredDecks()` the same way. Assertions pinning the *shipped* decks' specific behavior (e.g. "clockwork is the default deck") stay hardcoded — they assert identity, not corpus size.

- [ ] **Step 6: Gate and commit**

```bash
npm run gate
```

Expected: PASS, same test count as before the move (six suites relocated, none lost — compare the vitest summary line against a pre-move run if in doubt).

```bash
git add -A && git commit -m "test(decks): corpus assertions derive from the registry; shape tests colocate into decks/<id>/"
```

---

### Task 3: BlankSlide — the stamped placeholder

**Files:**
- Create: `webapp/src/slides/BlankSlide.tsx`
- Create: `webapp/src/slides/BlankSlide.css`
- Create: `webapp/src/slides/BlankSlide.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// webapp/src/slides/BlankSlide.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlankSlide } from "./BlankSlide";

describe("BlankSlide", () => {
  it("renders the brief and carries the data-blank marker", () => {
    render(<BlankSlide slideId="field-notes-intro" brief="Why field notes exist" />);

    const root = document.querySelector('[data-blank="field-notes-intro"]');
    expect(root).toBeInTheDocument();
    expect(screen.getByText("Why field notes exist")).toBeInTheDocument();
    expect(screen.getByText("field-notes-intro")).toBeInTheDocument();
  });

  it("renders a default brief when none was given", () => {
    render(<BlankSlide slideId="field-notes-intro" />);

    expect(screen.getByText(/unfilled slide/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

```bash
npx vitest run src/slides/BlankSlide.test.tsx
```

Expected: FAIL — cannot resolve `./BlankSlide`.

- [ ] **Step 3: Implement**

```tsx
// webapp/src/slides/BlankSlide.tsx
import "./BlankSlide.css";

export type BlankSlideProps = {
  /** The deck-registered slide id, stamped as the data-blank marker. */
  slideId: string;
  /** The operator's one-line brief; doubles as the fill-in prompt. */
  brief?: string;
};

/**
 * The placeholder a stamped slide renders until an author replaces it. The
 * `data-blank` attribute and this component's import are the greppable
 * markers of pending work: the fill-in workflow is `grep -rl BlankSlide
 * decks/`, author each hit against its brief, remove the import.
 */
export function BlankSlide({ slideId, brief }: BlankSlideProps) {
  return (
    <div className="blank-slide" data-blank={slideId}>
      <p className="blank-slide-id">{slideId}</p>
      <p className="blank-slide-brief">{brief ?? "Unfilled slide — author me."}</p>
    </div>
  );
}
```

```css
/* webapp/src/slides/BlankSlide.css — the stamped placeholder's own face.
   Deck CSS never restyles this; a filled slide deletes the component. */
.blank-slide {
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  background:
    repeating-linear-gradient(-45deg, transparent 0 22px, rgb(0 0 0 / 0.03) 22px 44px),
    #f6f4ee;
  color: #4a4741;
  text-align: center;
  padding: clamp(1rem, 6%, 3rem);
}

.blank-slide-id {
  font-family: ui-monospace, monospace;
  font-size: clamp(0.7rem, 1.4vmin, 0.9rem);
  letter-spacing: 0.08em;
  opacity: 0.6;
  margin: 0;
}

.blank-slide-brief {
  font-size: clamp(1rem, 3vmin, 1.6rem);
  line-height: 1.4;
  max-width: 34ch;
  margin: 0;
}
```

- [ ] **Step 4: Run tests, verify pass**

```bash
npx vitest run src/slides/BlankSlide.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Gate and commit**

```bash
npm run gate
git add -A && git commit -m "feat(slides): BlankSlide — the stamped placeholder that renders its own brief"
```

---

### Task 4: The scaffold kit (pure)

Pure planning: request in, list of `{path, contents}` writes out (paths relative to the `decks/` root). No fs, no vite — importable from node scripts (erasable-syntax TS only).

**Files:**
- Create: `webapp/src/scaffold/names.ts` + `names.test.ts`
- Create: `webapp/src/scaffold/anchors.ts` + `anchors.test.ts`
- Create: `webapp/src/scaffold/templates.ts`
- Create: `webapp/src/scaffold/planScaffold.ts` + `planScaffold.test.ts`

- [ ] **Step 1: Write failing tests for names**

```ts
// webapp/src/scaffold/names.test.ts
import { describe, expect, it } from "vitest";
import { pascalCase, slugify } from "./names";

describe("slugify", () => {
  it("kebab-cases free text", () => {
    expect(slugify("Field Notes")).toBe("field-notes");
    expect(slugify("  Why?  It matters!  ")).toBe("why-it-matters");
    expect(slugify("Crème brûlée 3")).toBe("creme-brulee-3");
  });

  it("returns empty for unusable input", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("pascalCase", () => {
  it("builds a component-safe name from a slug", () => {
    expect(pascalCase("field-notes")).toBe("FieldNotes");
    expect(pascalCase("intro")).toBe("Intro");
  });
});
```

- [ ] **Step 2: Verify fail, implement names.ts**

```ts
// webapp/src/scaffold/names.ts
/** Kebab-case free text into a deck/slide slug (the id vocabulary: [a-z0-9-]). */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A component-safe PascalCase name from a slug. */
export function pascalCase(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("");
}
```

Run `npx vitest run src/scaffold/names.test.ts` — PASS.

- [ ] **Step 3: Write failing tests for anchors**

```ts
// webapp/src/scaffold/anchors.test.ts
import { describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, insertAbove, SLIDES_ANCHOR } from "./anchors";

describe("insertAbove", () => {
  it("inserts the text on its own line above the anchor, preserving indentation", () => {
    const source = `const definitions = [\n  // shuttle:scaffold-slides\n];\n`;
    const result = insertAbove(source, SLIDES_ANCHOR, "  { id: \"x\" },");
    expect(result).toBe(`const definitions = [\n  { id: \"x\" },\n  // shuttle:scaffold-slides\n];\n`);
  });

  it("returns null when the anchor is missing", () => {
    expect(insertAbove("nothing here", IMPORT_ANCHOR, "import x;")).toBeNull();
  });

  it("exposes the three anchor literals", () => {
    expect(IMPORT_ANCHOR).toContain("scaffold-imports");
    expect(SLIDES_ANCHOR).toContain("scaffold-slides");
    expect(IDS_ANCHOR).toContain("scaffold-ids");
  });
});
```

- [ ] **Step 4: Verify fail, implement anchors.ts**

```ts
// webapp/src/scaffold/anchors.ts
// The three stamp anchors. A deck opts into scaffolded appends by carrying
// them; the kit refuses (returns null) rather than guessing at unanchored
// files, so a hand-shaped deck like drawn-overview is never rewritten.
export const IMPORT_ANCHOR = "// shuttle:scaffold-imports";
export const SLIDES_ANCHOR = "// shuttle:scaffold-slides";
export const IDS_ANCHOR = "// shuttle:scaffold-ids";

/**
 * Insert `text` as its own line directly above the line carrying `anchor`.
 * Returns null when the anchor is absent — the caller turns that into a
 * "deck does not accept scaffolded slides" error.
 */
export function insertAbove(source: string, anchor: string, text: string): string | null {
  const lines = source.split("\n");
  const index = lines.findIndex((line) => line.trim() === anchor.trim());

  if (index === -1) {
    return null;
  }

  lines.splice(index, 0, text);
  return lines.join("\n");
}
```

Run `npx vitest run src/scaffold/anchors.test.ts` — PASS.

- [ ] **Step 5: Implement templates.ts** (exercised through planScaffold's tests in Step 6)

```ts
// webapp/src/scaffold/templates.ts
// The stampable skeletons: template name = frame name = taxonomy entry
// (blank / test bench / diagram). Every function returns exact file
// contents; substitutions are plain string interpolation — no codegen.
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { pascalCase } from "./names";

const q = JSON.stringify; // safe embedding of operator-typed text

export function deckMetaJson(deckId: string, title: string, brief?: string): string {
  return `${JSON.stringify(
    { id: deckId, title, description: brief ?? "", tags: [] },
    null,
    2,
  )}\n`;
}

export function blankSlideModule(deckId: string, slug: string, brief?: string): string {
  const component = `${pascalCase(slug)}Slide`;
  const slideId = `${deckId}-${slug}`;
  return `import { BlankSlide } from "../../../webapp/src/slides/BlankSlide";

export function ${component}() {
  return <BlankSlide slideId=${q(slideId)} brief=${`{${q(brief ?? "")}}`} />;
}
`;
}

export function testBenchSlideModule(deckId: string, slug: string, brief?: string): string {
  const component = pascalCase(slug);
  const slideId = `${deckId}-${slug}`;
  return `import {
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide,
  useTestBenchPane,
} from "../../../webapp/src/slides/TestBench";

function ${component}Experiment() {
  const pane = useTestBenchPane();

  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
      {\`Prototype \${pane.label} — ${brief ?? "swap this stub for the experiment"}\`}
    </div>
  );
}

function ${component}Settings() {
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Experiment">{null}</TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

export function ${component}Slide() {
  return (
    <TestBenchSlide
      slideId=${q(slideId)}
      titlePrefix=${q(pascalCase(slug))}
      paneA={<${component}Experiment />}
      paneB={<${component}Experiment />}
      settingsA={<${component}Settings />}
      settingsB={<${component}Settings />}
    />
  );
}
`;
}

export function drawingSidecarSeed(): string {
  return `${JSON.stringify(
    {
      version: 1,
      scene: { type: "excalidraw", version: 2, source: "shuttle-scaffold", elements: [] },
      bindings: {},
    },
    null,
    2,
  )}\n`;
}

export function drawingSvgSeed(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"></svg>\n`;
}

/** The diagram definition entry appended into a definitions array. */
export function diagramSlideEntry(deckId: string, title: string, brief?: string): string {
  return `  {
    id: ${q(`${deckId}-diagram`)},
    searchText: ${q(`${deckId} diagram overview ${brief ?? ""}`.trim())},
    content: createElement(DiagramSlide, {
      svgMarkup,
      slides: [],
      title: ${q(title)},
      deckId: ${q(deckId)},
    }),
  },`;
}

export function diagramImports(): string {
  return `import { DiagramSlide } from "../../webapp/src/slides/DiagramSlide";
import svgMarkup from "./deck.drawing.svg?raw";`;
}

/** The definition entry for a component-backed slide (blank / test bench). */
export function componentSlideEntry(deckId: string, slug: string, brief?: string): string {
  const slideId = `${deckId}-${slug}`;
  return `  {
    id: ${q(slideId)},
    searchText: ${q(`${deckId} ${slug} ${brief ?? ""} blank unfilled`.trim())},
    content: createElement(${pascalCase(slug)}Slide),
  },`;
}

export function componentSlideImport(slug: string): string {
  return `import { ${pascalCase(slug)}Slide } from "./slides/${pascalCase(slug)}";`;
}

export function deckIndexModule(entry: string, imports: string): string {
  return `import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
${imports}
${IMPORT_ANCHOR}

const definitions = [
${entry}
  ${SLIDES_ANCHOR}
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
`;
}

export function deckShapeTestModule(deckId: string, firstSlideId: string): string {
  return `import { describe, it } from "vitest";
import deck from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  ${q(firstSlideId)},
  ${IDS_ANCHOR}
];

describe(${q(`${deckId} deck content`)}, () => {
  it("keeps canonical deck shape", () => {
    expectCanonicalDeckShape(deck, EXPECTED_IDS);
  });
});
`;
}
```

Note: `createElement` (not JSX) in index modules matches every shipped deck; slide modules are `.tsx` and use JSX.

- [ ] **Step 6: Write failing tests for planScaffold**

```ts
// webapp/src/scaffold/planScaffold.test.ts
import { describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { planScaffold } from "./planScaffold";

const anchoredIndex = `import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
${IMPORT_ANCHOR}

const definitions = [
  ${SLIDES_ANCHOR}
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
`;

const anchoredShapeTest = `const EXPECTED_IDS = [
  "field-notes-intro",
  ${IDS_ANCHOR}
];
`;

describe("planScaffold: new deck", () => {
  it("plans meta, index, shape test, and one blank slide", () => {
    const plan = planScaffold({
      kind: "deck",
      deckId: "field-notes",
      title: "Field Notes",
      template: "blank",
      brief: "Notes from the field",
    });

    if ("error" in plan) throw new Error(plan.error);
    const paths = plan.writes.map((write) => write.path).sort();
    expect(paths).toEqual([
      "field-notes/deck.meta.json",
      "field-notes/deck.shape.test.ts",
      "field-notes/index.ts",
      "field-notes/slides/Blank.tsx",
    ]);

    const index = plan.writes.find((w) => w.path === "field-notes/index.ts");
    expect(index?.contents).toContain('"field-notes-blank"');
    expect(index?.contents).toContain(SLIDES_ANCHOR);
  });

  it("plans drawing sidecars for a diagram deck", () => {
    const plan = planScaffold({
      kind: "deck",
      deckId: "atlas",
      title: "Atlas",
      template: "diagram",
    });

    if ("error" in plan) throw new Error(plan.error);
    const paths = plan.writes.map((write) => write.path).sort();
    expect(paths).toEqual([
      "atlas/deck.drawing.json",
      "atlas/deck.drawing.svg",
      "atlas/deck.meta.json",
      "atlas/deck.shape.test.ts",
      "atlas/index.ts",
    ]);
  });
});

describe("planScaffold: slide into an existing deck", () => {
  it("appends imports, entry, and expected id at the anchors", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "second-take",
      template: "blank",
      brief: "The second angle",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: false },
    });

    if ("error" in plan) throw new Error(plan.error);
    const index = plan.writes.find((w) => w.path === "field-notes/index.ts");
    expect(index?.contents).toContain('import { SecondTakeSlide } from "./slides/SecondTake";');
    expect(index?.contents).toContain('"field-notes-second-take"');

    const shapeTest = plan.writes.find((w) => w.path === "field-notes/deck.shape.test.ts");
    expect(shapeTest?.contents).toContain('"field-notes-second-take",');
  });

  it("refuses an unanchored deck", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "drawn-overview",
      slug: "extra",
      template: "blank",
      existing: { indexTs: "export default {};", shapeTest: null, hasDrawing: false },
    });

    expect(plan).toEqual({ error: "deck does not accept scaffolded slides (no anchors)" });
  });

  it("refuses a diagram slide when the deck already has a drawing", () => {
    const plan = planScaffold({
      kind: "slide",
      deckId: "field-notes",
      slug: "map",
      template: "diagram",
      existing: { indexTs: anchoredIndex, shapeTest: anchoredShapeTest, hasDrawing: true },
    });

    expect(plan).toEqual({ error: "deck already has a drawing" });
  });
});
```

- [ ] **Step 7: Verify fail, implement planScaffold.ts**

```ts
// webapp/src/scaffold/planScaffold.ts
// Pure scaffold planning: request in, exact file writes out (paths relative
// to the decks/ root). The node-side executor (scaffoldFs) and both mouths
// (dev endpoint, CLI) share this single stamping brain.
import { IDS_ANCHOR, IMPORT_ANCHOR, insertAbove, SLIDES_ANCHOR } from "./anchors";
import { pascalCase } from "./names";
import {
  blankSlideModule,
  componentSlideEntry,
  componentSlideImport,
  deckIndexModule,
  deckMetaJson,
  deckShapeTestModule,
  diagramImports,
  diagramSlideEntry,
  drawingSidecarSeed,
  drawingSvgSeed,
  testBenchSlideModule,
} from "./templates";

export type ScaffoldTemplate = "blank" | "test-bench" | "diagram";

export type ScaffoldWrite = { path: string; contents: string };
export type ScaffoldPlan = { writes: ScaffoldWrite[]; slideId: string } | { error: string };

export type DeckScaffoldRequest = {
  kind: "deck";
  deckId: string;
  title: string;
  template: ScaffoldTemplate;
  brief?: string;
};

export type SlideScaffoldRequest = {
  kind: "slide";
  deckId: string;
  slug: string;
  template: ScaffoldTemplate;
  brief?: string;
  existing: { indexTs: string; shapeTest: string | null; hasDrawing: boolean };
};

export type ScaffoldRequest = DeckScaffoldRequest | SlideScaffoldRequest;

// The template's default first-slide slug when a whole deck is stamped.
const DECK_FIRST_SLUG: Record<ScaffoldTemplate, string> = {
  blank: "blank",
  "test-bench": "test-bench",
  diagram: "diagram",
};

export function planScaffold(request: ScaffoldRequest): ScaffoldPlan {
  return request.kind === "deck" ? planDeck(request) : planSlide(request);
}

function slideModuleFor(
  template: Exclude<ScaffoldTemplate, "diagram">,
  deckId: string,
  slug: string,
  brief?: string,
): ScaffoldWrite {
  const contents =
    template === "blank"
      ? blankSlideModule(deckId, slug, brief)
      : testBenchSlideModule(deckId, slug, brief);

  return { path: `${deckId}/slides/${pascalCase(slug)}.tsx`, contents };
}

function planDeck(request: DeckScaffoldRequest): ScaffoldPlan {
  const { deckId, title, template, brief } = request;
  const slug = DECK_FIRST_SLUG[template];
  const slideId = `${deckId}-${slug}`;
  const writes: ScaffoldWrite[] = [
    { path: `${deckId}/deck.meta.json`, contents: deckMetaJson(deckId, title, brief) },
    { path: `${deckId}/deck.shape.test.ts`, contents: deckShapeTestModule(deckId, slideId) },
  ];

  if (template === "diagram") {
    writes.push(
      { path: `${deckId}/index.ts`, contents: deckIndexModule(diagramSlideEntry(deckId, title, brief), diagramImports()) },
      { path: `${deckId}/deck.drawing.json`, contents: drawingSidecarSeed() },
      { path: `${deckId}/deck.drawing.svg`, contents: drawingSvgSeed() },
    );
  } else {
    writes.push(
      {
        path: `${deckId}/index.ts`,
        contents: deckIndexModule(componentSlideEntry(deckId, slug, brief), componentSlideImport(slug)),
      },
      slideModuleFor(template, deckId, slug, brief),
    );
  }

  return { writes, slideId };
}

function planSlide(request: SlideScaffoldRequest): ScaffoldPlan {
  const { deckId, slug, template, brief, existing } = request;
  const slideId = `${deckId}-${slug}`;

  if (template === "diagram" && existing.hasDrawing) {
    return { error: "deck already has a drawing" };
  }

  const entry =
    template === "diagram"
      ? diagramSlideEntry(deckId, deckId, brief)
      : componentSlideEntry(deckId, slug, brief);
  const importLines =
    template === "diagram" ? diagramImports() : componentSlideImport(slug);

  const withImports = insertAbove(existing.indexTs, IMPORT_ANCHOR, importLines);
  const withEntry = withImports && insertAbove(withImports, SLIDES_ANCHOR, entry);

  if (!withEntry) {
    return { error: "deck does not accept scaffolded slides (no anchors)" };
  }

  const writes: ScaffoldWrite[] = [{ path: `${deckId}/index.ts`, contents: withEntry }];

  if (existing.shapeTest !== null) {
    const withId = insertAbove(
      existing.shapeTest,
      IDS_ANCHOR,
      `  ${JSON.stringify(template === "diagram" ? `${deckId}-diagram` : slideId)},`,
    );
    if (withId) {
      writes.push({ path: `${deckId}/deck.shape.test.ts`, contents: withId });
    }
  }

  if (template === "diagram") {
    writes.push(
      { path: `${deckId}/deck.drawing.json`, contents: drawingSidecarSeed() },
      { path: `${deckId}/deck.drawing.svg`, contents: drawingSvgSeed() },
    );
  } else {
    writes.push(slideModuleFor(template, deckId, slug, brief));
  }

  return { writes, slideId: template === "diagram" ? `${deckId}-diagram` : slideId };
}
```

- [ ] **Step 8: Run the scaffold suites, verify pass**

```bash
npx vitest run src/scaffold
```

Expected: PASS (names, anchors, planScaffold).

- [ ] **Step 9: Golden check — a stamped blank deck typechecks in place**

Stamp a scratch deck through the kit into `decks/` for real (a throwaway node one-liner is fine from `webapp/`):

```bash
node --input-type=module -e "
import { planScaffold } from './src/scaffold/planScaffold.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const plan = planScaffold({ kind: 'deck', deckId: 'zz-golden', title: 'Golden', template: 'blank', brief: 'golden check' });
if ('error' in plan) throw new Error(plan.error);
for (const w of plan.writes) {
  const target = path.resolve('../decks', w.path);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, w.contents);
}
"
npm run gate
```

Expected: the gate PASSES with the stamped deck present — the registry mounts it, its own shape test passes, and no webapp test broke (Task 2's derivations proved out). Then clean up (from repo root):

```bash
rm -rf decks/zz-golden
```

Re-run `npm run gate` from `webapp/` — PASS.

- [ ] **Step 10: Commit**

```bash
git add -A && git commit -m "feat(scaffold): the pure scaffold kit — plans blank / test-bench / diagram stamps with anchored appends"
```

---

### Task 5: Anchor the shipped rowDeckContent decks

Opt the append-friendly shipped decks into scaffolded slides — clockwork, spectra, freight, the-lab, and facet. `drawn-overview` (mixed hand-placed array) stays unanchored on purpose — the endpoint answers 409 for it.

**Files:**
- Modify: `decks/clockwork/index.ts`, `decks/spectra/index.ts`, `decks/freight/index.ts`, `decks/the-lab/index.ts`, `decks/facet/index.ts`
- Modify: `decks/clockwork/deck.shape.test.ts`, `decks/spectra/deck.shape.test.ts`, `decks/freight/deck.shape.test.ts`, `decks/the-lab/deck.shape.test.ts`, `decks/facet/deck.shape.test.ts`

- [ ] **Step 1: Add the two index anchors to each of the five decks**

In each `index.ts`: add `// shuttle:scaffold-imports` on its own line directly after the last import, and `// shuttle:scaffold-slides` as the last line inside the `definitions` array (after the final entry's `},`). Example for `decks/spectra/index.ts`:

```ts
import { LifeSlide } from "./slides/LifeSlide";
// shuttle:scaffold-imports

const definitions = [
  // ...existing entries unchanged...
  {
    id: "spectra-life",
    // ...
    content: createElement(LifeSlide),
  },
  // shuttle:scaffold-slides
];
```

- [ ] **Step 2: Add the ids anchor to each colocated shape test**

In each `deck.shape.test.ts`, make the `EXPECTED_IDS` array end with the anchor:

```ts
const EXPECTED_IDS = [
  "spectra-bounce",
  "spectra-plasma",
  "spectra-life",
  // shuttle:scaffold-ids
];
```

- [ ] **Step 3: Gate and commit**

```bash
npm run gate
git add -A && git commit -m "feat(decks): clockwork, spectra, freight, the-lab, facet opt into scaffolded slides via stamp anchors"
```

---

### Task 6: The scaffold dev endpoint

**Files:**
- Create: `webapp/src/persistence/scaffoldWire.ts`
- Create: `webapp/src/scaffold/scaffoldFs.ts` + `scaffoldFs.test.ts` (node-side resolve/execute, shared by endpoint and CLI)
- Create: `webapp/src/build/deckScaffoldDevPlugin.ts`
- Modify: `webapp/vite.config.ts` (register plugin)

- [ ] **Step 1: The wire constant**

```ts
// webapp/src/persistence/scaffoldWire.ts
/** Endpoint path shared by the client probe and the dev plugin. */
export const SCAFFOLD_ENDPOINT = "/__shuttle/scaffold";
```

- [ ] **Step 2: Write failing tests for scaffoldFs**

```ts
// webapp/src/scaffold/scaffoldFs.test.ts
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { executeScaffold, resolveScaffoldRequest } from "./scaffoldFs";

let decksRoot: string;

beforeEach(() => {
  decksRoot = mkdtempSync(path.join(tmpdir(), "shuttle-scaffold-"));
});

afterEach(() => {
  rmSync(decksRoot, { recursive: true, force: true });
});

function seedDeck(id: string, options?: { anchored?: boolean; drawing?: boolean }) {
  const dir = path.join(decksRoot, id);
  mkdirSync(path.join(dir, "slides"), { recursive: true });
  writeFileSync(path.join(dir, "deck.meta.json"), JSON.stringify({ id, title: id }));
  writeFileSync(
    path.join(dir, "index.ts"),
    options?.anchored === false
      ? "export default {};\n"
      : `${IMPORT_ANCHOR}\nconst definitions = [\n  ${SLIDES_ANCHOR}\n];\n`,
  );
  writeFileSync(
    path.join(dir, "deck.shape.test.ts"),
    `const EXPECTED_IDS = [\n  ${IDS_ANCHOR}\n];\n`,
  );
  if (options?.drawing) {
    writeFileSync(path.join(dir, "deck.drawing.json"), "{}");
  }
}

describe("resolveScaffoldRequest", () => {
  it("rejects malformed bodies", () => {
    expect(resolveScaffoldRequest(decksRoot, null)).toHaveProperty("error");
    expect(resolveScaffoldRequest(decksRoot, { kind: "deck" })).toHaveProperty("error");
    expect(
      resolveScaffoldRequest(decksRoot, { kind: "deck", name: "x", template: "nope" }),
    ).toHaveProperty("error");
  });

  it("rejects a deck that already exists", () => {
    seedDeck("taken");
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "Taken",
      template: "blank",
    });
    expect(result).toEqual({ error: { status: 409, reason: 'deck "taken" already exists' } });
  });

  it("rejects a slide into an unknown deck", () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "ghost",
      name: "Intro",
      template: "blank",
    });
    expect(result).toEqual({ error: { status: 404, reason: 'unknown deck "ghost"' } });
  });

  it("rejects a slide into an unanchored deck with 409", () => {
    seedDeck("bespoke", { anchored: false });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "bespoke",
      name: "Extra",
      template: "blank",
    });
    expect(result).toEqual({
      error: { status: 409, reason: "deck does not accept scaffolded slides (no anchors)" },
    });
  });

  it("rejects a diagram slide when a drawing exists", () => {
    seedDeck("mapped", { drawing: true });
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "mapped",
      name: "Map",
      template: "diagram",
    });
    expect(result).toEqual({ error: { status: 409, reason: "deck already has a drawing" } });
  });

  it("resolves a valid slide request to absolute writes", () => {
    seedDeck("host");
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "slide",
      deckId: "host",
      name: "Second Take",
      template: "blank",
      brief: "angle two",
    });
    if ("error" in result) throw new Error(JSON.stringify(result.error));
    expect(result.slideId).toBe("host-second-take");
    expect(result.writes.every((w) => w.file.startsWith(path.join(decksRoot, "host")))).toBe(true);
  });
});

describe("executeScaffold", () => {
  it("creates a new deck folder and writes every planned file", async () => {
    const result = resolveScaffoldRequest(decksRoot, {
      kind: "deck",
      name: "Field Notes",
      template: "blank",
      brief: "notes",
    });
    if ("error" in result) throw new Error(JSON.stringify(result.error));

    await executeScaffold(result);

    const index = readFileSync(path.join(decksRoot, "field-notes", "index.ts"), "utf8");
    expect(index).toContain('"field-notes-blank"');
  });
});
```

- [ ] **Step 3: Verify fail, implement scaffoldFs.ts**

```ts
// webapp/src/scaffold/scaffoldFs.ts
// The node half of scaffolding: validate a raw request against the real
// decks/ tree, read the files planScaffold needs, and execute the planned
// writes. This is the ONLY code path allowed to create decks/<id>/ folders;
// every other dev endpoint keeps the never-scaffold invariant.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isRecord, isValidDeckId } from "../build/devEndpointKit";
import { slugify } from "./names";
import {
  planScaffold,
  type ScaffoldRequest,
  type ScaffoldTemplate,
} from "./planScaffold";

export type ScaffoldError = { error: { status: number; reason: string } };
export type ResolvedScaffold = {
  deckId: string;
  slideId: string;
  template: ScaffoldTemplate;
  writes: { file: string; contents: string }[];
};

const TEMPLATES: ScaffoldTemplate[] = ["blank", "test-bench", "diagram"];

function isTemplate(value: unknown): value is ScaffoldTemplate {
  return typeof value === "string" && (TEMPLATES as string[]).includes(value);
}

export function resolveScaffoldRequest(
  decksRoot: string,
  body: unknown,
): ResolvedScaffold | ScaffoldError {
  if (!isRecord(body)) {
    return { error: { status: 400, reason: "malformed request" } };
  }

  const { kind, name, template, brief } = body;

  if (typeof name !== "string" || !isTemplate(template)) {
    return { error: { status: 400, reason: "expected name and a known template" } };
  }
  if (brief !== undefined && typeof brief !== "string") {
    return { error: { status: 400, reason: "brief must be a string" } };
  }

  const slug = slugify(name);

  if (!isValidDeckId(slug)) {
    return { error: { status: 400, reason: `"${name}" does not slugify to a usable id` } };
  }

  let request: ScaffoldRequest;
  let deckId: string;

  if (kind === "deck") {
    deckId = slug;
    if (existsSync(path.join(decksRoot, deckId))) {
      return { error: { status: 409, reason: `deck "${deckId}" already exists` } };
    }
    request = { kind: "deck", deckId, title: name.trim(), template, brief };
  } else if (kind === "slide") {
    if (!isValidDeckId(body.deckId)) {
      return { error: { status: 400, reason: "invalid deck id" } };
    }
    deckId = body.deckId;
    const deckDir = path.join(decksRoot, deckId);
    if (!existsSync(path.join(deckDir, "deck.meta.json"))) {
      return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
    }
    const indexPath = path.join(deckDir, "index.ts");
    if (!existsSync(indexPath)) {
      return { error: { status: 404, reason: `deck "${deckId}" has no index.ts` } };
    }
    const shapeTestPath = path.join(deckDir, "deck.shape.test.ts");
    request = {
      kind: "slide",
      deckId,
      slug,
      template,
      brief,
      existing: {
        indexTs: readFileSync(indexPath, "utf8"),
        shapeTest: existsSync(shapeTestPath) ? readFileSync(shapeTestPath, "utf8") : null,
        hasDrawing: existsSync(path.join(deckDir, "deck.drawing.json")),
      },
    };
  } else {
    return { error: { status: 400, reason: 'kind must be "deck" or "slide"' } };
  }

  const plan = planScaffold(request);

  if ("error" in plan) {
    return { error: { status: 409, reason: plan.error } };
  }

  return {
    deckId,
    slideId: plan.slideId,
    template,
    writes: plan.writes.map((write) => ({
      file: path.join(decksRoot, write.path),
      contents: write.contents,
    })),
  };
}

export async function executeScaffold(resolved: ResolvedScaffold): Promise<void> {
  for (const write of resolved.writes) {
    await mkdir(path.dirname(write.file), { recursive: true });
    await writeFile(write.file, write.contents, "utf8");
  }
}
```

Run `npx vitest run src/scaffold/scaffoldFs.test.ts` — PASS.

- [ ] **Step 4: The plugin**

```ts
// webapp/src/build/deckScaffoldDevPlugin.ts
import path from "node:path";
import type { Plugin } from "vite";
import { jsonPostEndpoint } from "./devEndpointKit";
import { SCAFFOLD_ENDPOINT } from "../persistence/scaffoldWire";
import {
  executeScaffold,
  resolveScaffoldRequest,
  type ResolvedScaffold,
} from "../scaffold/scaffoldFs";
import { refreshSidecarModules } from "./deckLayoutDevPlugin";

/**
 * Dev-only scaffold endpoint: the one place allowed to create decks/<id>/.
 * GET answers the {enabled:true} handshake (same probe contract as the
 * layout endpoint); POST stamps a deck or slide and answers the new ids.
 */
export function deckScaffoldDevPlugin(): Plugin {
  return {
    name: "shuttle:deck-scaffold",
    apply: "serve",
    configureServer(server) {
      const decksRoot = path.resolve(server.config.root, "..", "decks");

      const postHandler = jsonPostEndpoint<unknown, ResolvedScaffold>({
        resolve: (body) => resolveScaffoldRequest(decksRoot, body),
        onSuccess: async (resolved) => {
          await executeScaffold(resolved);
          refreshSidecarModules(server);
          return {
            json: { deckId: resolved.deckId, slideId: resolved.slideId, template: resolved.template },
          };
        },
      });

      server.middlewares.use(SCAFFOLD_ENDPOINT, (req, res) => {
        if (req.method === "GET") {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ enabled: true }));
          return;
        }

        postHandler(req, res);
      });
    },
  };
}
```

- [ ] **Step 5: Register it**

In `webapp/vite.config.ts`, import `deckScaffoldDevPlugin` and add `deckScaffoldDevPlugin(),` to the plugins array beside `deckLayoutDevPlugin()`.

- [ ] **Step 6: Manual endpoint smoke** (uses the running dev server; start one with `npm run dev` if none)

```bash
curl -s http://127.0.0.1:5173/__shuttle/scaffold
curl -s -X POST -H "content-type: application/json" -d '{"kind":"deck","name":"Scratch Pad","template":"blank","brief":"smoke test"}' http://127.0.0.1:5173/__shuttle/scaffold
```

Expected: `{"enabled":true}` then `{"deckId":"scratch-pad","slideId":"scratch-pad-blank","template":"blank"}`, and `decks/scratch-pad/` exists with four files. Load `http://127.0.0.1:5173/?slide=scratch-pad-blank` — the blank mounts, rendering "smoke test". Clean up: `rm -rf decks/scratch-pad` (repo root), stop the server if you started it.

- [ ] **Step 7: Gate and commit**

```bash
npm run gate
git add -A && git commit -m "feat(build): /__shuttle/scaffold — the dev endpoint that stamps decks and slides (sole folder creator)"
```

---

### Task 7: The CLI mouth

**Files:**
- Create: `webapp/scripts/new.mjs`
- Modify: `webapp/package.json` (add script)

- [ ] **Step 1: Write the script**

```js
// webapp/scripts/new.mjs
// The terminal mouth of the scaffold kit (the dev endpoint is the other).
// Node 24 type-stripping lets this import the kit's .ts directly.
//   npm run new -- deck "Field Notes" --template blank --brief "why it exists"
//   npm run new -- slide field-notes "Second Take" --template test-bench
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  executeScaffold,
  resolveScaffoldRequest,
} from "../src/scaffold/scaffoldFs.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: "string", default: "blank" },
    brief: { type: "string" },
  },
});

const [kind, ...rest] = positionals;
const usage =
  'usage: npm run new -- deck "<name>" [--template blank|test-bench|diagram] [--brief "..."]\n' +
  '       npm run new -- slide <deck-id> "<name>" [--template ...] [--brief "..."]';

if (kind !== "deck" && kind !== "slide") {
  console.error(usage);
  process.exit(1);
}

const decksRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "decks");
const body =
  kind === "deck"
    ? { kind, name: rest[0], template: values.template, brief: values.brief }
    : { kind, deckId: rest[0], name: rest[1], template: values.template, brief: values.brief };

if (typeof body.name !== "string") {
  console.error(usage);
  process.exit(1);
}

const resolved = resolveScaffoldRequest(decksRoot, body);

if ("error" in resolved) {
  console.error(`scaffold refused: ${resolved.error.reason}`);
  process.exit(1);
}

await executeScaffold(resolved);
console.log(`stamped ${resolved.slideId} (deck ${resolved.deckId})`);
for (const write of resolved.writes) {
  console.log(`  ${path.relative(process.cwd(), write.file)}`);
}
```

- [ ] **Step 2: Add the npm script**

In `webapp/package.json` scripts: `"new": "node scripts/new.mjs",` (beside `export`).

- [ ] **Step 3: Smoke it end to end**

```bash
npm run new -- deck "Scratch Cli" --template test-bench --brief "cli smoke"
npm run gate
```

Expected: files listed, gate PASS with the scratch deck present (its own shape test carries it). Then from repo root `rm -rf decks/scratch-cli`, and `npm run gate` again — PASS.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat(scripts): npm run new — the scaffold kit's terminal mouth"
```

---

### Task 8: The Create surface

`N` opens a minimal create surface when the scaffold endpoint is reachable; stamps; the page navigates to the new slide's semantic address (`?slide=<id>`, or `?draw=<deckId>` for a fresh diagram). Without the endpoint, `N` keeps today's ephemeral in-memory slide.

**Files:**
- Create: `webapp/src/persistence/scaffoldClient.ts` + `scaffoldClient.test.ts`
- Create: `webapp/src/app/CreateSurface.tsx` + `CreateSurface.css` + `CreateSurface.test.tsx`
- Modify: `webapp/src/app/useSurfaces.ts` (add `"create"` to `SurfaceId`)
- Modify: `webapp/src/scenes/CanvasScene.tsx` (probe, `slide.create` case, render the surface)

- [ ] **Step 1: Write failing tests for the client**

```ts
// webapp/src/persistence/scaffoldClient.test.ts
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  initScaffold,
  isScaffoldAvailable,
  requestScaffold,
  resetScaffoldForTests,
} from "./scaffoldClient";

afterEach(() => {
  resetScaffoldForTests();
  vi.restoreAllMocks();
});

describe("initScaffold", () => {
  it("connects only on the endpoint's own JSON handshake", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ enabled: true }), { status: 200 }),
    );
    expect(await initScaffold()).toBe(true);
    expect(isScaffoldAvailable()).toBe(true);
  });

  it("stays off for the SPA fallback page and network errors", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(new Response("<html>", { status: 200 }));
    expect(await initScaffold()).toBe(false);

    vi.spyOn(window, "fetch").mockRejectedValue(new Error("offline"));
    expect(await initScaffold()).toBe(false);
    expect(isScaffoldAvailable()).toBe(false);
  });
});

describe("requestScaffold", () => {
  it("POSTs the request and returns the stamped ids", async () => {
    const spy = vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ deckId: "x", slideId: "x-blank", template: "blank" }), {
        status: 200,
      }),
    );

    const result = await requestScaffold({ kind: "deck", name: "X", template: "blank" });

    expect(result).toEqual({ deckId: "x", slideId: "x-blank", template: "blank" });
    expect(spy).toHaveBeenCalledWith(
      "/__shuttle/scaffold",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("throws the endpoint's reason on a non-ok answer", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(new Response("deck already has a drawing", { status: 409 }));

    await expect(
      requestScaffold({ kind: "slide", deckId: "d", name: "Map", template: "diagram" }),
    ).rejects.toThrow("deck already has a drawing");
  });
});
```

- [ ] **Step 2: Verify fail, implement the client**

```ts
// webapp/src/persistence/scaffoldClient.ts
// Probe/POST client for the scaffold endpoint — mirrors deckWriteBack's
// posture: connection lives in memory for the session, only the endpoint's
// own JSON handshake counts (a static host answers any path with the SPA
// fallback page).
import { isRecord } from "../lib/record";
import { SCAFFOLD_ENDPOINT } from "./scaffoldWire";

export type ScaffoldRequestBody =
  | { kind: "deck"; name: string; template: string; brief?: string }
  | { kind: "slide"; deckId: string; name: string; template: string; brief?: string };

export type ScaffoldResponse = { deckId: string; slideId: string; template: string };

let available = false;

export function isScaffoldAvailable(): boolean {
  return available;
}

export async function initScaffold(): Promise<boolean> {
  try {
    const response = await fetch(SCAFFOLD_ENDPOINT);
    const payload: unknown = response.ok ? await response.json() : null;
    available = isRecord(payload) && payload.enabled === true;
  } catch {
    available = false;
  }

  return available;
}

export async function requestScaffold(body: ScaffoldRequestBody): Promise<ScaffoldResponse> {
  const response = await fetch(SCAFFOLD_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const payload: unknown = await response.json();

  if (
    !isRecord(payload) ||
    typeof payload.deckId !== "string" ||
    typeof payload.slideId !== "string" ||
    typeof payload.template !== "string"
  ) {
    throw new Error("malformed scaffold response");
  }

  return { deckId: payload.deckId, slideId: payload.slideId, template: payload.template };
}

/** Test-only. */
export function resetScaffoldForTests(): void {
  available = false;
}
```

Run `npx vitest run src/persistence/scaffoldClient.test.ts` — PASS. (If `Response` is unavailable in the jsdom setup, mock `fetch` resolutions with `{ ok, json: async () => ..., text: async () => ... }` objects instead — match whatever idiom `deckWriteBack.test.ts` uses.)

- [ ] **Step 3: Write failing tests for CreateSurface**

```tsx
// webapp/src/app/CreateSurface.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CreateSurface } from "./CreateSurface";

describe("CreateSurface", () => {
  it("offers all three templates for a new deck", () => {
    render(<CreateSurface context={{ deckId: null, hasDrawing: false }} onDismiss={() => {}} onCreate={vi.fn()} />);

    expect(screen.getByRole("radio", { name: /blank/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /test bench/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /diagram/i })).toBeInTheDocument();
    expect(screen.getByText(/new deck/i)).toBeInTheDocument();
  });

  it("hides diagram when the target deck already has a drawing", () => {
    render(
      <CreateSurface
        context={{ deckId: "drawn-overview", hasDrawing: true }}
        onDismiss={() => {}}
        onCreate={vi.fn()}
      />,
    );

    expect(screen.queryByRole("radio", { name: /diagram/i })).not.toBeInTheDocument();
    expect(screen.getByText(/drawn-overview/)).toBeInTheDocument();
  });

  it("submits kind, name, template, and brief", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<CreateSurface context={{ deckId: "spectra", hasDrawing: false }} onDismiss={() => {}} onCreate={onCreate} />);

    await userEvent.type(screen.getByLabelText(/name/i), "Fourth Wall");
    await userEvent.type(screen.getByLabelText(/brief/i), "break it");
    await userEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(onCreate).toHaveBeenCalledWith({
      kind: "slide",
      deckId: "spectra",
      name: "Fourth Wall",
      template: "blank",
      brief: "break it",
    });
  });

  it("shows the endpoint's refusal inline", async () => {
    const onCreate = vi.fn().mockRejectedValue(new Error("deck already has a drawing"));
    render(<CreateSurface context={{ deckId: "spectra", hasDrawing: false }} onDismiss={() => {}} onCreate={onCreate} />);

    await userEvent.type(screen.getByLabelText(/name/i), "Map");
    await userEvent.click(screen.getByRole("button", { name: /create/i }));

    expect(await screen.findByText(/already has a drawing/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Verify fail, implement CreateSurface**

```tsx
// webapp/src/app/CreateSurface.tsx
import { type FormEvent, useId, useState } from "react";
import "./CreateSurface.css";

export type CreateContext = {
  /** Target deck for a slide stamp, or null to stamp a new deck. */
  deckId: string | null;
  /** Hides the diagram template — one drawing per deck. */
  hasDrawing: boolean;
};

export type CreateSubmission = {
  kind: "deck" | "slide";
  deckId?: string;
  name: string;
  template: string;
  brief?: string;
};

type CreateSurfaceProps = {
  context: CreateContext;
  onDismiss: () => void;
  /** Performs the stamp; a rejection's message renders inline. */
  onCreate: (submission: CreateSubmission) => Promise<void>;
};

const TEMPLATES = [
  { id: "blank", label: "Blank" },
  { id: "test-bench", label: "Test bench" },
  { id: "diagram", label: "Diagram" },
];

/** The create surface: N's form — template, name, optional brief. */
export function CreateSurface({ context, onDismiss, onCreate }: CreateSurfaceProps) {
  const [template, setTemplate] = useState("blank");
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();
  const briefId = useId();

  const templates = context.hasDrawing
    ? TEMPLATES.filter((candidate) => candidate.id !== "diagram")
    : TEMPLATES;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || name.trim().length === 0) {
      return;
    }

    setPending(true);
    setError(null);
    try {
      await onCreate({
        kind: context.deckId ? "slide" : "deck",
        ...(context.deckId ? { deckId: context.deckId } : {}),
        name: name.trim(),
        template,
        ...(brief.trim() ? { brief: brief.trim() } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setPending(false);
    }
  }

  return (
    <section className="create-surface" aria-label="Create">
      <header className="create-surface-title">
        {context.deckId ? `New slide in ${context.deckId}` : "New deck"}
      </header>
      <form onSubmit={submit}>
        <fieldset className="create-surface-templates">
          <legend>Template</legend>
          {templates.map((candidate) => (
            <label key={candidate.id}>
              <input
                type="radio"
                name="template"
                value={candidate.id}
                checked={template === candidate.id}
                onChange={() => setTemplate(candidate.id)}
              />
              {candidate.label}
            </label>
          ))}
        </fieldset>
        <label htmlFor={nameId}>Name</label>
        <input
          id={nameId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
          placeholder={context.deckId ? "Slide name" : "Deck name"}
        />
        <label htmlFor={briefId}>Brief</label>
        <input
          id={briefId}
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          placeholder="One line on what belongs here (optional)"
        />
        {error ? <p className="create-surface-error">{error}</p> : null}
        <div className="create-surface-actions">
          <button type="button" onClick={onDismiss}>
            Cancel
          </button>
          <button type="submit" disabled={pending || name.trim().length === 0}>
            {pending ? "Stamping…" : "Create"}
          </button>
        </div>
      </form>
    </section>
  );
}
```

For `CreateSurface.css`, start from this baseline, then reconcile with the app's panel idiom — open `webapp/src/app/CommandIndex.tsx`'s stylesheet (and the Map/Readout drawer's) and swap hardcoded colors for whatever tokens/theme variables those surfaces use so light/dark both read correctly:

```css
/* webapp/src/app/CreateSurface.css — the N form, Zen-minimal single column. */
.create-surface {
  position: absolute;
  inset: 0;
  margin: auto;
  width: min(26rem, calc(100vw - 2rem));
  height: fit-content;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  z-index: 30; /* match the other overlay surfaces' layer */
}

.create-surface form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.create-surface-templates {
  display: flex;
  gap: 1rem;
  border: none;
  padding: 0;
  margin: 0;
}

.create-surface-templates label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.create-surface-error {
  margin: 0;
  font-size: 0.85rem;
  color: #b3261e;
}

.create-surface-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
```

Run `npx vitest run src/app/CreateSurface.test.tsx` — PASS.

- [ ] **Step 5: Wire into the scene**

In `webapp/src/app/useSurfaces.ts`:

```ts
export type SurfaceId = "command" | "map" | "search" | "export" | "settings" | "create";
```

In `webapp/src/scenes/CanvasScene.tsx`:

1. Alongside the existing `initWriteBack()` effect (line ~363), probe the scaffold endpoint and keep availability plus the surface's context in state:

```ts
const [scaffoldAvailable, setScaffoldAvailable] = useState(false);
const [createContext, setCreateContext] = useState<CreateContext | null>(null);
// inside the same mount effect:
void initScaffold().then(setScaffoldAvailable);
```

2. Capture the create context when `N` fires. Replace the `slide.create` case:

```ts
case "slide.create": {
  if (!scaffoldAvailable) {
    surfaces.dismiss();
    createSlide(); // static host: today's ephemeral slide, unchanged
    return;
  }

  // Target rule mirrors deck.expand: the hovered deck wins, else the
  // expanded/active deck; nothing under consideration means empty canvas —
  // a new deck.
  const targetDeckId =
    hoveredDeckId ??
    expandedDeckId ??
    (activeDeck.id !== CANVAS_SCENE_ID ? activeSourceDeckId : null);

  setCreateContext({
    deckId: targetDeckId,
    hasDrawing: targetDeckId ? deckHasDrawing(targetDeckId) : false,
  });
  surfaces.toggle("create");
  return;
}
```

`deckHasDrawing(deckId)`: the registry-composed deck already knows — check how `DiagramSlide`/`DrawingSurface` decide a deck has a drawing (grep `deck.drawing` in `webapp/src`); if nothing client-side exists, derive it as "the deck's slides include a `<deckId>-diagram` id" is NOT reliable — instead add a `hasDrawing` boolean to the GET handshake? No — keep it simple and honest: the endpoint already 409s a diagram stamp into a drawn deck, and CreateSurface renders that refusal inline. So implement `hasDrawing` as a best-effort client check: `import.meta.glob("../../../decks/*/deck.drawing.json")` keys, matching the registry's glob idiom. Hide-when-known, 409-as-backstop.

3. Render the surface near the other overlays (same place search/command render):

```tsx
{surfaces.active === "create" && createContext ? (
  <CreateSurface
    context={createContext}
    onDismiss={surfaces.dismiss}
    onCreate={async (submission) => {
      const stamped = await requestScaffold(submission as ScaffoldRequestBody);
      // Full reload boots on the new slide's semantic address; a fresh
      // diagram deck opens straight into the drawing surface.
      const target =
        stamped.template === "diagram" && submission.kind === "deck"
          ? `?draw=${stamped.deckId}`
          : `?slide=${stamped.slideId}`;
      window.location.assign(target);
    }}
  />
) : null}
```

Imports: `initScaffold`, `requestScaffold`, `type ScaffoldRequestBody` from `../persistence/scaffoldClient`; `CreateSurface`, types from `../app/CreateSurface`.

Note: `Escape` already dismisses any active surface (`surface.dismiss` is the `always` binding), and the keymap ignores plain keys while typing (`isTextEntryTarget`), so the form needs no key fencing of its own. Verify both behaviors in Step 6.

- [ ] **Step 6: Browser verification** (the evidence loop — dev server + Browser pane)

Confirm the served checkout is this worktree first (enumerate listening ports, check the served git branch). Then:

1. Boot the canvas scene. Assert via `window.__shuttle.census()` that the scene is composed.
2. Dispatch `N` with the pointer over empty canvas → the create surface mounts (`read_page`: template radios, name, brief). Stamp a deck named "Scratch Ui" with a brief; the page reloads onto `?slide=scratch-ui-blank`; `window.__shuttle.census()` shows the active slide; the blank renders its brief (DOM probe for `[data-blank="scratch-ui-blank"]`).
3. Open `?view=presentation&slide=scratch-ui-blank` — the blank reads as intentional full-viewport (presentation scene is the iteration surface).
4. Dispatch `N` while hovering the scratch deck → create a `test-bench` slide → reload lands on it; the graduated frame renders (probe for the `tb-` pane titles).
5. `Escape` dismisses the surface without stamping; typing "n" into the name field does NOT re-toggle the surface.
6. Clean up: `rm -rf decks/scratch-ui` from the repo root; reload; registry recovers (stale address falls through to default boot view — expected).

- [ ] **Step 7: Gate and commit**

```bash
npm run gate
git add -A && git commit -m "feat(app): the Create surface — N stamps decks and slides through the scaffold endpoint"
```

---

### Task 9: Docs — taxonomy, decks/README, spec alignment

**Files:**
- Modify: `docs/taxonomy.md`
- Modify: `decks/README.md`
- Modify: `decks/the-lab/README.md` (spin-up recipe references the kit)
- Modify: `docs/specs/2026-07-24-deck-creation-workflow-spec.md` (Summon → Create naming correction)

- [ ] **Step 1: Taxonomy entries**

Add rows (match the table's voice — term | anchors | meaning):
- **Template** — `ScaffoldTemplate` (`webapp/src/scaffold/`) — the slide-template axis (blank / test bench / diagram); template name = frame name = taxonomy entry; the deck wrapper is invariant scaffolding, not a template.
- **Blank** — `BlankSlide` (`webapp/src/slides/`), `data-blank` — the stamped placeholder rendering its own brief; the greppable unit of pending authoring work.
- **Create** — `CreateSurface`, surface id `create`, `N`, `/__shuttle/scaffold`, `npm run new` — the creation gesture: one deterministic scaffold kit with two mouths; stamps authored truth to disk immediately (git is the durability boundary); the scaffold endpoint is the only folder-creating endpoint. (Do not name this "summon" — summon is the existing surfaces verb.)
- **Deck Wrapper** — the invariant per-deck scaffolding (folder, meta, index, shape test) stamped around a first slide.
- **Anchor** — `// shuttle:scaffold-imports` / `-slides` / `-ids` — a deck's opt-in to scaffolded appends; unanchored decks refuse with 409.

Update the keyboard table's `N` row if it describes the old ephemeral behavior.

- [ ] **Step 2: decks/README**

- In "Authoring conventions": creation starts at the Create surface (`N`) or `npm run new`; document the anchors; document the fill-in workflow (`grep -rl BlankSlide decks/`, author against the brief, remove the import, replace ids/searchText); note shape tests are colocated (`decks/<id>/deck.shape.test.ts`) and corpus counts derive — a new deck touches only its own folder.
- Add the template↔demo mapping: the-lab ↔ test bench, drawn-overview ↔ diagram, clockwork/spectra/facet ↔ blank, freight ↔ cargo conventions; drawn-overview stays unanchored by design (bespoke index shape).
- Update the "Register before you author" bullet: the stamp IS the registration — it lands meta + index + shape test in one green step.

- [ ] **Step 3: Spec alignment**

In the spec: replace the "Summon" taxonomy-entry mention with "Create" (and a one-line why), and note the CSS-prefix simplification (the blank stamp carries no CSS file; a fresh prefix arrives when the slide is authored).

- [ ] **Step 4: Gate and commit**

```bash
npm run gate
git add -A && git commit -m "docs: create-surface vocabulary lands — taxonomy entries, decks/README creation workflow, spec aligned"
```

---

### Task 10: Full verification pass

- [ ] **Step 1: Full gate**

```bash
npm run gate
```

Expected: PASS, with a test count above the pre-plan baseline (new scaffold/client/surface suites).

- [ ] **Step 2: End-to-end agentic-flow rehearsal** (the workflow this whole plan exists for)

1. `npm run new -- deck "Rehearsal" --template blank --brief "prove the loop"` — gate stays green with it present.
2. `grep -rl BlankSlide decks/` finds `decks/rehearsal/slides/Blank.tsx`.
3. Author it: replace the `BlankSlide` usage with any trivial real content, delete the import; gate stays green.
4. Present it: `?view=presentation&slide=rehearsal-blank` in the Browser pane renders the authored content.
5. Clean up: `rm -rf decks/rehearsal` (repo root); gate green.

- [ ] **Step 3: Commit anything outstanding; hand off**

The branch is ready for the finishing flow (superpowers:finishing-a-development-branch / loom weave): operator ratifies the flagged calls — the Create naming correction, the blank stamp's no-CSS-file simplification, anchored-decks-only appends (drawn-overview refuses), and the first-slide default slugs (`<deck>-blank` / `<deck>-test-bench` / `<deck>-diagram`).
