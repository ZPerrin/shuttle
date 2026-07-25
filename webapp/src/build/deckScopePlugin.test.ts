import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  censusSlideIds,
  deckScopePlugin,
  listDeckIds,
  scopeDeckGlobs,
  validateDeckDrawingBindings,
} from "./deckScopePlugin";

const registrySource = readFileSync(
  path.resolve(__dirname, "../decks/registry.ts"),
  "utf8",
);

describe("scopeDeckGlobs", () => {
  it("narrows every deck glob in the real registry source to the built deck", () => {
    const scoped = scopeDeckGlobs(registrySource, "freight");

    expect(scoped).not.toBeNull();
    expect(scoped).not.toContain("decks/*/");
    expect(scoped?.match(/decks\/freight\//g)).toHaveLength(3);
  });

  it("returns null for modules without a deck glob", () => {
    expect(scopeDeckGlobs("export const x = 1;\n", "freight")).toBeNull();
  });

  it("rejects a deck id that is not a plain slug", () => {
    expect(() => scopeDeckGlobs(registrySource, "../escape")).toThrow(/deck id/);
  });
});

describe("deckScopePlugin", () => {
  it("transforms ts modules containing deck globs during a deck build", () => {
    const plugin = deckScopePlugin("freight");
    const transform = plugin.transform as (
      code: string,
      id: string,
    ) => { code: string } | null;

    const result = transform(registrySource, "/repo/src/decks/registry.ts");

    expect(result?.code).toContain("decks/freight/");
    expect(result?.code).not.toContain("decks/*/");
  });

  it("ignores non-ts modules and modules without globs", () => {
    const plugin = deckScopePlugin("freight");
    const transform = plugin.transform as (
      code: string,
      id: string,
    ) => { code: string } | null;

    expect(transform("decks/*/ in a stylesheet", "/repo/src/styles/global.css")).toBeNull();
    expect(transform("export const x = 1;\n", "/repo/src/decks/registry.ts")).toBeNull();
  });
});

describe("listDeckIds and censusSlideIds", () => {
  let decksRoot: string;

  beforeEach(() => {
    decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-scope-census-"));
  });

  afterEach(() => {
    rmSync(decksRoot, { recursive: true, force: true });
  });

  it("lists only folders carrying a deck.meta.json", () => {
    mkdirSync(path.join(decksRoot, "real"));
    writeFileSync(path.join(decksRoot, "real", "deck.meta.json"), "{}");
    mkdirSync(path.join(decksRoot, "half-scaffolded"));

    expect(listDeckIds(decksRoot)).toEqual(["real"]);
  });

  it("collects ids declared directly in the entry file", () => {
    mkdirSync(path.join(decksRoot, "solo"));
    writeFileSync(path.join(decksRoot, "solo", "index.ts"), 'export const s = { id: "solo-a" };\n');

    const ids = censusSlideIds(decksRoot, [path.join(decksRoot, "solo", "index.ts")]);

    expect(ids).toEqual(new Set(["solo-a"]));
  });

  it("follows a materialized (borrowed) slide across a relative import into a sibling deck", () => {
    mkdirSync(path.join(decksRoot, "host"));
    mkdirSync(path.join(decksRoot, "guest", "slides"), { recursive: true });
    writeFileSync(
      path.join(decksRoot, "guest", "slides", "Loaned.ts"),
      'export const loaned = { id: "guest-loaned" };\n',
    );
    writeFileSync(
      path.join(decksRoot, "host", "index.ts"),
      'import { loaned } from "../guest/slides/Loaned";\nexport const s = { id: "host-a", loaned };\n',
    );

    const ids = censusSlideIds(decksRoot, [path.join(decksRoot, "host", "index.ts")]);

    expect(ids).toEqual(new Set(["host-a", "guest-loaned"]));
  });

  it("never follows a relative import that resolves outside decksRoot", () => {
    mkdirSync(path.join(decksRoot, "host"));
    const outsideDir = path.join(path.dirname(decksRoot), "webapp-stub");
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, "shared.ts"), 'export const x = { id: "shared-leak" };\n');
    writeFileSync(
      path.join(decksRoot, "host", "index.ts"),
      'import { x } from "../../webapp-stub/shared";\nexport const s = { id: "host-only" };\n',
    );

    const ids = censusSlideIds(decksRoot, [path.join(decksRoot, "host", "index.ts")]);

    expect(ids).toEqual(new Set(["host-only"]));
    rmSync(outsideDir, { recursive: true, force: true });
  });

  it("ignores a type annotation and a JSX/SVG-style id attribute, not just a value literal", () => {
    mkdirSync(path.join(decksRoot, "typed"));
    writeFileSync(
      path.join(decksRoot, "typed", "index.ts"),
      'type T = { id: string };\nconst markup = \'<div id="not-a-slide"></div>\';\nexport const s = { id: "typed-real" };\n',
    );

    const ids = censusSlideIds(decksRoot, [path.join(decksRoot, "typed", "index.ts")]);

    expect(ids).toEqual(new Set(["typed-real"]));
  });

  it("does not follow an import that is only referenced in a bare call statement", () => {
    mkdirSync(path.join(decksRoot, "alpha"));
    mkdirSync(path.join(decksRoot, "beta"), { recursive: true });
    writeFileSync(
      path.join(decksRoot, "beta", "index.ts"),
      'export const betaSlides = [{ id: "beta-one" }];\n',
    );
    writeFileSync(
      path.join(decksRoot, "alpha", "index.ts"),
      'import { betaSlides } from "../beta/index.ts";\n' +
        "console.log(betaSlides.length);\n" +
        'const slides = [{ id: "alpha-one" }];\n' +
        "export default slides;\n",
    );

    const ids = censusSlideIds(decksRoot, [path.join(decksRoot, "alpha", "index.ts")]);

    expect(ids).toEqual(new Set(["alpha-one"]));
  });
});

describe("validateDeckDrawingBindings", () => {
  let decksRoot: string;

  beforeEach(() => {
    decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-scope-bindings-"));
  });

  afterEach(() => {
    rmSync(decksRoot, { recursive: true, force: true });
  });

  it("does nothing for a deck with no drawing sidecar", () => {
    mkdirSync(path.join(decksRoot, "nodrawing"));

    expect(() => validateDeckDrawingBindings(decksRoot, "nodrawing")).not.toThrow();
  });

  it("passes when every bound id is materialized into the deck's own index.ts", () => {
    mkdirSync(path.join(decksRoot, "ok"));
    writeFileSync(path.join(decksRoot, "ok", "index.ts"), 'export const s = { id: "ok-target" };\n');
    writeFileSync(
      path.join(decksRoot, "ok", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ok-target"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "ok")).not.toThrow();
  });

  it("resolves a cross-deck bound id materialized via a direct import", () => {
    mkdirSync(path.join(decksRoot, "borrower"));
    mkdirSync(path.join(decksRoot, "lender", "slides"), { recursive: true });
    writeFileSync(
      path.join(decksRoot, "lender", "slides", "Loaned.ts"),
      'export const loaned = { id: "lender-loaned" };\n',
    );
    writeFileSync(
      path.join(decksRoot, "borrower", "index.ts"),
      'import { loaned } from "../lender/slides/Loaned";\nexport const s = { id: "borrower-a", loaned };\n',
    );
    writeFileSync(
      path.join(decksRoot, "borrower", "deck.drawing.svg"),
      '<svg><g data-bound-slides="lender-loaned borrower-a"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "borrower")).not.toThrow();
  });

  it("fails the build loudly when a bound id is not materialized into this deck", () => {
    mkdirSync(path.join(decksRoot, "broken"));
    writeFileSync(path.join(decksRoot, "broken", "index.ts"), 'export const s = { id: "broken-real" };\n');
    writeFileSync(
      path.join(decksRoot, "broken", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ghost-slide"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "broken")).toThrow(/ghost-slide/);
  });

  it("fails when a bound id is imported-through but never actually materialized (fixture-proved regression)", () => {
    // The realistic operator error: the slide got imported and even used
    // (logged, inspected) but never actually wired into the deck's own
    // content array — textual reachability alone must not pass this.
    mkdirSync(path.join(decksRoot, "alpha"));
    mkdirSync(path.join(decksRoot, "beta"), { recursive: true });
    writeFileSync(
      path.join(decksRoot, "beta", "index.ts"),
      'export const betaSlides = [{ id: "beta-one" }];\n',
    );
    writeFileSync(
      path.join(decksRoot, "alpha", "index.ts"),
      'import { betaSlides } from "../beta/index.ts";\n' +
        "console.log(betaSlides.length);\n" +
        'const slides = [{ id: "alpha-one" }];\n' +
        "export default slides;\n",
    );
    writeFileSync(
      path.join(decksRoot, "alpha", "deck.drawing.svg"),
      '<svg><g data-bound-slides="beta-one"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "alpha")).toThrow(/beta-one/);
  });

  it("a real slide id from an un-borrowed deck still counts as a dead link", () => {
    // "known somewhere in decks/" is not enough at export time — only what
    // THIS deck actually materialized counts, or the artifact ships a
    // silent no-op.
    mkdirSync(path.join(decksRoot, "elsewhere"));
    writeFileSync(path.join(decksRoot, "elsewhere", "index.ts"), 'export const s = { id: "elsewhere-real" };\n');
    mkdirSync(path.join(decksRoot, "lonely"));
    writeFileSync(path.join(decksRoot, "lonely", "index.ts"), 'export const s = { id: "lonely-real" };\n');
    writeFileSync(
      path.join(decksRoot, "lonely", "deck.drawing.svg"),
      '<svg><g data-bound-slides="elsewhere-real"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "lonely")).toThrow(/elsewhere-real/);
  });
});

describe("deckScopePlugin build-time guard", () => {
  it("fails the build via buildStart when the exporting deck's baked SVG names a dead slide id", () => {
    const parent = mkdtempSync(path.join(os.tmpdir(), "shuttle-scope-build-"));
    mkdirSync(path.join(parent, "webapp"), { recursive: true });
    mkdirSync(path.join(parent, "decks", "broken"), { recursive: true });
    writeFileSync(path.join(parent, "decks", "broken", "index.ts"), 'export const s = { id: "broken-real" };\n');
    writeFileSync(
      path.join(parent, "decks", "broken", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ghost"></g></svg>\n',
    );

    const plugin = deckScopePlugin("broken");
    const config = plugin.config as (cfg: { root?: string }) => void;
    const buildStart = plugin.buildStart as () => void;

    config({ root: path.join(parent, "webapp") });

    expect(() => buildStart()).toThrow(/ghost/);

    rmSync(parent, { recursive: true, force: true });
  });
});
