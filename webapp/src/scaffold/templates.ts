// The stampable skeletons: template name = frame name = taxonomy entry
// (blank / test bench / diagram). Every function returns exact file
// contents; substitutions are plain string interpolation — no codegen.
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import { pascalCase } from "./names";

const q = JSON.stringify; // safe embedding of operator-typed text

/**
 * Join operator-typed fragments into search vocabulary: drops empty/undefined
 * parts (an absent brief must not leave a double space) and collapses any
 * internal whitespace a multi-line brief could carry.
 */
function joinSearchText(parts: (string | undefined)[]): string {
  return parts
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function deckMetaJson(deckId: string, title: string, brief?: string): string {
  return `${JSON.stringify(
    {
      id: deckId,
      title,
      description: brief ?? "",
      tags: [],
      ownership: { author: "user", deletion: "allowed" },
    },
    null,
    2,
  )}\n`;
}

// The primitive is imported under an alias: the stamped component is named
// `${pascalCase(slug)}Slide`, which collides with the bare `BlankSlide`
// import whenever slug is the deck-scaffold's own default ("blank") — the
// import path's text still carries "webapp/src/slides/BlankSlide", the
// string the fill-in workflow's grep probes for.
export function blankSlideModule(deckId: string, slug: string, brief?: string): string {
  const component = `${pascalCase(slug)}Slide`;
  const slideId = `${deckId}-${slug}`;
  // A briefless stamp must omit the prop entirely so BlankSlide's own
  // default brief renders — `brief={""}` would suppress it into an empty
  // paragraph, exactly the blank rectangle the template exists to prevent.
  const briefProp = brief?.trim() ? ` brief=${`{${q(brief.trim())}}`}` : "";
  return `import { BlankSlide as BlankSlidePrimitive } from "../../../webapp/src/slides/BlankSlide";

export function ${component}() {
  return <BlankSlidePrimitive slideId=${q(slideId)}${briefProp} />;
}
`;
}

// Same aliasing rationale as blankSlideModule: the stamped
// `${component}Settings` / `${component}Slide` collide with the imported
// `TestBenchSettings` / `TestBenchSlide` when slug is the deck-scaffold's
// own default ("test-bench").
export function testBenchSlideModule(deckId: string, slug: string, brief?: string): string {
  const component = pascalCase(slug);
  const slideId = `${deckId}-${slug}`;
  // The brief is operator-typed free text — it must never land inside a
  // backtick template literal in the *generated* source, where a stray
  // backtick or `${...}` would break the stamp or splice in a live
  // expression. Hoist it as a JSON-quoted constant instead (same posture as
  // every other embedded string here) and build the on-screen text with
  // plain concatenation, so the raw characters stay inert data.
  const briefText = brief?.trim() ? brief.trim() : "swap this stub for the experiment";
  return `import {
  TestBenchSettings as ScaffoldTestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide as ScaffoldTestBenchSlide,
  useTestBenchPane,
} from "../../../webapp/src/slides/TestBench";

const ${component}Brief = ${q(briefText)};

function ${component}Experiment() {
  const pane = useTestBenchPane();

  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
      {"Prototype " + pane.label + " — " + ${component}Brief}
    </div>
  );
}

function ${component}Settings() {
  return (
    <ScaffoldTestBenchSettings>
      <TestBenchSettingsGroup title="Experiment">{null}</TestBenchSettingsGroup>
    </ScaffoldTestBenchSettings>
  );
}

export function ${component}Slide() {
  return (
    <ScaffoldTestBenchSlide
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
    searchText: ${q(joinSearchText([deckId, "diagram overview", brief]))},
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

// The two component-backed templates (planScaffold.ts's ScaffoldTemplate
// minus "diagram" — not imported directly to avoid a circular import, since
// planScaffold.ts imports this module).
type ComponentTemplate = "blank" | "test-bench";

// Trailing search vocabulary the fill-in workflow keys on — template-specific
// so a test-bench stamp is never mistaken for an unfilled blank (test-bench
// slides do not carry the BlankSlide marker the grep looks for).
const COMPONENT_TEMPLATE_VOCABULARY: Record<ComponentTemplate, string> = {
  blank: "blank unfilled",
  "test-bench": "test bench prototype",
};

/** The definition entry for a component-backed slide (blank / test bench). */
export function componentSlideEntry(
  deckId: string,
  slug: string,
  template: ComponentTemplate,
  brief?: string,
): string {
  const slideId = `${deckId}-${slug}`;
  return `  {
    id: ${q(slideId)},
    searchText: ${q(joinSearchText([deckId, slug, brief, COMPONENT_TEMPLATE_VOCABULARY[template]]))},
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
