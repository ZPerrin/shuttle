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
