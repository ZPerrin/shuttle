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
  // The operator's trimmed, untransformed name — carried separately from
  // `slug` so a diagram slide's title renders what the operator typed, not
  // the folder id (a diagram shares its deck's one drawing/title).
  title: string;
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

  // Order matters beyond dependency correctness: the dev server's watcher
  // ignores sidecars but not deck.meta.json or index.ts, so a mid-loop watch
  // event must never see a folder with deck.meta.json (the registry's "this
  // is a deck" signal) before index.ts exists — that throws "missing an
  // index.ts" out of an eager registry re-glob. Slides/sidecars land first,
  // then the shape test, then index.ts, and deck.meta.json lands LAST so the
  // folder is never observably "a deck" until everything else is in place.
  const writes: ScaffoldWrite[] = [];

  if (template === "diagram") {
    writes.push(
      { path: `${deckId}/deck.drawing.json`, contents: drawingSidecarSeed() },
      { path: `${deckId}/deck.drawing.svg`, contents: drawingSvgSeed() },
    );
  } else {
    writes.push(slideModuleFor(template, deckId, slug, brief));
  }

  writes.push({ path: `${deckId}/deck.shape.test.ts`, contents: deckShapeTestModule(deckId, slideId) });

  if (template === "diagram") {
    writes.push({
      path: `${deckId}/index.ts`,
      contents: deckIndexModule(diagramSlideEntry(deckId, title, brief), diagramImports()),
    });
  } else {
    writes.push({
      path: `${deckId}/index.ts`,
      contents: deckIndexModule(componentSlideEntry(deckId, slug, template, brief), componentSlideImport(slug)),
    });
  }

  writes.push({ path: `${deckId}/deck.meta.json`, contents: deckMetaJson(deckId, title, brief) });

  return { writes, slideId };
}

function planSlide(request: SlideScaffoldRequest): ScaffoldPlan {
  const { deckId, slug, title, template, brief, existing } = request;
  const slideId = `${deckId}-${slug}`;

  if (template === "diagram" && existing.hasDrawing) {
    return { error: "deck already has a drawing" };
  }

  const entry =
    template === "diagram"
      ? diagramSlideEntry(deckId, title, brief)
      : componentSlideEntry(deckId, slug, template, brief);
  const importLines =
    template === "diagram" ? diagramImports() : componentSlideImport(slug);

  const withImports = insertAbove(existing.indexTs, IMPORT_ANCHOR, importLines);
  const withEntry = withImports && insertAbove(withImports, SLIDES_ANCHOR, entry);

  if (!withEntry) {
    return { error: "deck does not accept scaffolded slides (no anchors)" };
  }

  // A deck can carry an anchored index.ts but an unanchored (or hand-edited)
  // shape test. Silently dropping the id-append there used to leave index.ts
  // rewritten while the shape test went untouched — a 200 response with a
  // half-applied stamp that only shows up later as a red gate. Refuse the
  // whole request instead, same reason as the no-anchors case: the deck does
  // not fully accept scaffolded slides.
  let shapeTestWrite: ScaffoldWrite | undefined;
  if (existing.shapeTest !== null) {
    const withId = insertAbove(
      existing.shapeTest,
      IDS_ANCHOR,
      `  ${JSON.stringify(template === "diagram" ? `${deckId}-diagram` : slideId)},`,
    );
    if (!withId) {
      return { error: "deck does not accept scaffolded slides (no anchors)" };
    }
    shapeTestWrite = { path: `${deckId}/deck.shape.test.ts`, contents: withId };
  }

  const writes: ScaffoldWrite[] = [{ path: `${deckId}/index.ts`, contents: withEntry }];
  if (shapeTestWrite) {
    writes.push(shapeTestWrite);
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
