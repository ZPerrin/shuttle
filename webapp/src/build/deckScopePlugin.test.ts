import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  censusSlideIds,
  censusSlideOwners,
  deckScopePlugin,
  injectBorrowedSlides,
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
    writeFileSync(path.join(decksRoot, "ok", "deck.meta.json"), "{}");
    writeFileSync(path.join(decksRoot, "ok", "index.ts"), 'export const s = { id: "ok-target" };\n');
    writeFileSync(
      path.join(decksRoot, "ok", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ok-target"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "ok")).not.toThrow();
  });

  it("resolves a cross-deck bound id materialized via a direct import", () => {
    mkdirSync(path.join(decksRoot, "borrower"));
    writeFileSync(path.join(decksRoot, "borrower", "deck.meta.json"), "{}");
    mkdirSync(path.join(decksRoot, "lender", "slides"), { recursive: true });
    writeFileSync(path.join(decksRoot, "lender", "deck.meta.json"), "{}");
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
    writeFileSync(path.join(decksRoot, "broken", "deck.meta.json"), "{}");
    writeFileSync(path.join(decksRoot, "broken", "index.ts"), 'export const s = { id: "broken-real" };\n');
    writeFileSync(
      path.join(decksRoot, "broken", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ghost-slide"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "broken")).toThrow(/ghost-slide/);
  });

  it("resolves a bound id that lives in another deck with no import at all — materialization is automatic now", () => {
    // The old hand-authored mechanism required a real import into this
    // deck's own file before an id counted; that's exactly the trap the
    // authoring surface would otherwise hand the operator (a UI-authored
    // binding can't add an import to source). A real id anywhere in
    // decks/ now resolves on its own — `injectBorrowedSlides` is what
    // actually pulls it in at transform time (see below).
    mkdirSync(path.join(decksRoot, "elsewhere"));
    writeFileSync(path.join(decksRoot, "elsewhere", "deck.meta.json"), "{}");
    writeFileSync(path.join(decksRoot, "elsewhere", "index.ts"), 'export const s = { id: "elsewhere-real" };\n');
    mkdirSync(path.join(decksRoot, "lonely"));
    writeFileSync(path.join(decksRoot, "lonely", "deck.meta.json"), "{}");
    writeFileSync(path.join(decksRoot, "lonely", "index.ts"), 'export const s = { id: "lonely-real" };\n');
    writeFileSync(
      path.join(decksRoot, "lonely", "deck.drawing.svg"),
      '<svg><g data-bound-slides="elsewhere-real"></g></svg>\n',
    );

    expect(() => validateDeckDrawingBindings(decksRoot, "lonely")).not.toThrow();
  });
});

describe("censusSlideOwners", () => {
  let decksRoot: string;

  beforeEach(() => {
    decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-scope-owners-"));
  });

  afterEach(() => {
    rmSync(decksRoot, { recursive: true, force: true });
  });

  it("maps every slide id to the deck whose own index.ts declares it", () => {
    mkdirSync(path.join(decksRoot, "alpha"));
    writeFileSync(path.join(decksRoot, "alpha", "deck.meta.json"), "{}");
    mkdirSync(path.join(decksRoot, "beta"));
    writeFileSync(path.join(decksRoot, "beta", "deck.meta.json"), "{}");
    writeFileSync(path.join(decksRoot, "alpha", "index.ts"), 'export const s = { id: "alpha-one" };\n');
    writeFileSync(path.join(decksRoot, "beta", "index.ts"), 'export const s = { id: "beta-one" };\n');

    const owners = censusSlideOwners(decksRoot);

    expect(owners.get("alpha-one")).toBe("alpha");
    expect(owners.get("beta-one")).toBe("beta");
    expect(owners.has("ghost")).toBe(false);
  });
});

describe("injectBorrowedSlides", () => {
  let decksRoot: string;

  beforeEach(() => {
    decksRoot = mkdtempSync(path.join(os.tmpdir(), "shuttle-scope-inject-"));
  });

  afterEach(() => {
    rmSync(decksRoot, { recursive: true, force: true });
  });

  function writeOwnerDeck(id: string, slideId: string) {
    mkdirSync(path.join(decksRoot, id));
    writeFileSync(path.join(decksRoot, id, "deck.meta.json"), "{}");
    writeFileSync(
      path.join(decksRoot, id, "index.ts"),
      `const content = { slides: [{ id: ${JSON.stringify(slideId)}, width: 10, height: 10, x: 0, y: 0 }], ` +
        "viewportTargets: [], slideRoute: [] };\nexport default content;\n",
    );
  }

  it("returns null for a file that is not the exporting deck's own entry", () => {
    mkdirSync(path.join(decksRoot, "host"));
    writeFileSync(path.join(decksRoot, "host", "index.ts"), "const content = {};\nexport default content;\n");

    expect(
      injectBorrowedSlides("const x = 1;\n", path.join(decksRoot, "host", "other.ts"), decksRoot, "host"),
    ).toBeNull();
  });

  it("returns null when the deck has no drawing sidecar", () => {
    mkdirSync(path.join(decksRoot, "host"));
    const entry = path.join(decksRoot, "host", "index.ts");
    const code = "const content = {};\nexport default content;\n";
    writeFileSync(entry, code);

    expect(injectBorrowedSlides(code, entry, decksRoot, "host")).toBeNull();
  });

  it("returns null when every bound id is already the deck's own", () => {
    mkdirSync(path.join(decksRoot, "host"));
    const entry = path.join(decksRoot, "host", "index.ts");
    const code = 'const content = { slides: [{ id: "host-a" }] };\nexport default content;\n';
    writeFileSync(entry, code);
    writeFileSync(
      path.join(decksRoot, "host", "deck.drawing.svg"),
      '<svg><g data-bound-slides="host-a"></g></svg>\n',
    );

    expect(injectBorrowedSlides(code, entry, decksRoot, "host")).toBeNull();
  });

  it("appends an import + splice for a foreign bound id, picked by reference from its owning deck", () => {
    writeOwnerDeck("guest", "guest-a");
    mkdirSync(path.join(decksRoot, "host"));
    const entry = path.join(decksRoot, "host", "index.ts");
    const code = 'const content = { slides: [], viewportTargets: [], slideRoute: [] };\nexport default content;\n';
    writeFileSync(entry, code);
    writeFileSync(
      path.join(decksRoot, "host", "deck.drawing.svg"),
      '<svg><g data-bound-slides="guest-a"></g></svg>\n',
    );

    const result = injectBorrowedSlides(code, entry, decksRoot, "host");

    expect(result).not.toBeNull();
    expect(result).toContain('"../guest/index"');
    expect(result).toContain("content.slides = [...content.slides, ...__shuttleBorrowedSlides]");
    expect(result).toContain("content.viewportTargets = [");
    expect(result).not.toContain('"guest-a" }],'); // never re-declared, only picked by id

    // Evaluate the generated module for real (as a CommonJS function body —
    // swapping the one `export default`/import line each fixture carries
    // for the plain-JS equivalent), the emitted import resolved to the
    // owning deck's own already-evaluated default export. Proves the
    // splice actually runs and produces the right shape, not just that its
    // source text looks right.
    const asCommonJs = (source: string) => source.replace(/^export default (\w+);$/m, "module.exports.default = $1;");

    const ownerModule = { exports: {} as { default?: { slides: { id: string }[] } } };
    new Function("module", asCommonJs(readFileSync(path.join(decksRoot, "guest", "index.ts"), "utf8")))(ownerModule);

    const hostSource = asCommonJs(result!).replace(
      /^import __shuttleBorrow0 from "\.\.\/guest\/index";$/m,
      "const __shuttleBorrow0 = __ownerDefault;",
    );
    const hostModule = { exports: {} as { default?: { slides: { id: string }[]; viewportTargets: { id: string }[] } } };
    new Function("module", "__ownerDefault", hostSource)(hostModule, ownerModule.exports.default);

    const content = hostModule.exports.default!;
    expect(content.slides.map((slide) => slide.id)).toEqual(["guest-a"]);
    expect(content.viewportTargets.map((target) => target.id)).toEqual(["guest-a"]);
  });

  it("returns null when the code has no export default <name>; to append after", () => {
    // "ghost" needs a real owner (censusSlideOwners must resolve it) so the
    // function actually reaches the export-shape check below, rather than
    // bailing earlier for lack of any owner at all.
    writeOwnerDeck("guest", "ghost");
    mkdirSync(path.join(decksRoot, "host"));
    const entry = path.join(decksRoot, "host", "index.ts");
    const code = 'const content = { slides: [] };\nexport { content };\n';
    writeFileSync(entry, code);
    writeFileSync(
      path.join(decksRoot, "host", "deck.drawing.svg"),
      '<svg><g data-bound-slides="ghost"></g></svg>\n',
    );

    expect(injectBorrowedSlides(code, entry, decksRoot, "host")).toBeNull();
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
