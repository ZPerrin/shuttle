import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { isValidDeckId } from "./devEndpointKit";

const DECK_GLOB_SEGMENT = "decks/*/";

/**
 * Narrow the registry's all-decks `import.meta.glob` literals to a single
 * deck. Runs before Vite expands the glob, so a deck build's module graph
 * never contains the other decks — `__SHUTTLE_DECK__` picks what the
 * artifact shows; this makes it also pick what the artifact contains.
 */
export function scopeDeckGlobs(code: string, deckId: string): string | null {
  if (!isValidDeckId(deckId)) {
    throw new Error(`Cannot scope deck globs to invalid deck id "${deckId}"`);
  }

  if (!code.includes(DECK_GLOB_SEGMENT)) {
    return null;
  }

  return code.replaceAll(DECK_GLOB_SEGMENT, `decks/${deckId}/`);
}

/** Every folder directly under decksRoot that carries a deck.meta.json. */
export function listDeckIds(decksRoot: string): string[] {
  if (!existsSync(decksRoot)) return [];
  return readdirSync(decksRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(decksRoot, entry.name, "deck.meta.json")))
    .map((entry) => entry.name);
}

// Matches a slide/viewport-target `id: "literal"` object property — never a
// type annotation (`id: string`, unquoted) and never a JSX/SVG attribute
// (`id="foo"`, no colon). Any of the three quote styles is accepted, but the
// closing quote must match the opener.
const SLIDE_ID_PATTERN = /\bid:\s*(["'`])((?:(?!\1).)*)\1/g;

// Captures a whole `import <clause> from "<specifier>"` declaration (clause
// in group 1, specifier in group 3) so the matched text can both be resolved
// AND stripped from the file before the materialization check below —
// `export ... from` re-exports deliberately excluded: they introduce no local
// binding this file's own expressions could reference.
const IMPORT_DECLARATION_PATTERN = /\bimport\s+([^;]+?)\s+from\s+(["'])([^"']+)\2;?/g;
const DECK_SOURCE_EXTENSIONS = [".ts", ".tsx"];

/** Local binding names an import clause introduces into this file's scope. */
function importedLocalNames(clause: string): string[] {
  const normalized = clause.replace(/^\s*type\s+/, ""); // `import type { X }` binds no runtime value
  const names: string[] = [];

  const namespaceMatch = normalized.match(/\*\s+as\s+(\w+)/);
  if (namespaceMatch) names.push(namespaceMatch[1]);

  const braceMatch = normalized.match(/\{([^}]*)\}/);
  if (braceMatch) {
    for (const part of braceMatch[1].split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const asMatch = trimmed.match(/\bas\s+(\w+)\s*$/);
      names.push(asMatch ? asMatch[1] : trimmed);
    }
  }

  const beforeBraceOrStar = normalized.split(/[{*]/)[0];
  const defaultMatch = beforeBraceOrStar.match(/^\s*(\w+)/);
  if (defaultMatch) names.push(defaultMatch[1]);

  return names;
}

/** The index just past the `(` at `openIndex`'s balancing `)`, skipping string contents. */
function findBalancedParenEnd(source: string, openIndex: number): number | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIndex; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return null;
}

// A bare top-level call statement — `console.log(betaSlides.length);` — uses
// an imported binding without contributing it to this file's own exported
// content, so it must not read as a materializing reference. Anchored to
// line start: a call nested inside a declaration's initializer never matches
// this, and is exactly what SHOULD keep counting.
const BARE_CALL_STATEMENT_START = /^[ \t]*[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*\(/gm;

function stripBareCallStatements(source: string): string {
  let result = source;
  for (const match of [...source.matchAll(BARE_CALL_STATEMENT_START)].reverse()) {
    const openIndex = match.index! + match[0].length - 1;
    const closeIndex = findBalancedParenEnd(source, openIndex);
    if (closeIndex === null) continue;
    const semi = source.slice(closeIndex + 1).match(/^\s*;/);
    if (!semi) continue;
    result = result.slice(0, match.index!) + result.slice(closeIndex + 1 + semi[0].length);
  }
  return result;
}

/**
 * The text a file's import edges are checked against to decide whether an
 * imported binding is actually materialized (as opposed to merely imported).
 * Import declarations are stripped first — every import trivially mentions
 * its own local name — then bare call statements, leaving only the
 * declaration/export expressions that make up this file's own content.
 */
function materializationScanSource(source: string): string {
  let scan = source;
  for (const match of [...source.matchAll(IMPORT_DECLARATION_PATTERN)].reverse()) {
    scan = scan.slice(0, match.index!) + scan.slice(match.index! + match[0].length);
  }
  return stripBareCallStatements(scan);
}

/** Resolve a relative import specifier to an on-disk `.ts`/`.tsx` file, or null. */
function resolveRelativeImport(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null; // bare specifiers (react, ../webapp/src/...) never carry slide ids
  const bare = specifier.replace(/[?#].*$/, ""); // strip ?raw / ?url suffixes
  const base = path.resolve(path.dirname(fromFile), bare);

  if (DECK_SOURCE_EXTENSIONS.some((ext) => base.endsWith(ext)) && existsSync(base)) {
    return base;
  }
  for (const ext of DECK_SOURCE_EXTENSIONS) {
    if (existsSync(base + ext)) return base + ext;
  }
  for (const ext of DECK_SOURCE_EXTENSIONS) {
    const indexed = path.join(base, `index${ext}`);
    if (existsSync(indexed)) return indexed;
  }
  return null;
}

/**
 * Every slide/viewport id reachable by relative ESM import from `entryFiles`,
 * staying within `decksRoot` — but an import edge is only followed when the
 * imported binding is actually referenced in a declaration/export expression
 * (the file's own materialized content), not merely imported-through: a
 * binding that's only, say, logged (`console.log(betaSlides.length)`) never
 * lands in this file's own exported shape, so following it would count a
 * slide as present when the artifact never ships it. A direct import of
 * another deck's file that IS referenced this way (the materialization
 * convention — see decks/README.md) resolves into a sibling `decks/<id>/`
 * folder, so walking the same edges that make materialization work also
 * censuses it; a shared `webapp/src/...` import is never followed since it
 * resolves outside decksRoot, so shared UI code cannot pollute the census.
 * Best-effort: any other `id: "literal"` reachable from these files (a DOM
 * id, say) is indistinguishable from a slide id by this text-level scan and
 * is folded into the same set — over-inclusion of an id VALUE only loosens
 * the existence check and never hides a real dead link; the materialization
 * gate above is what keeps an import EDGE from doing the same.
 *
 * Residual limits of this text-level check (all loosen, never hide a dead
 * link): a binding used anywhere outside a bare call statement counts as
 * materializing even if it's actually assigned to something unrelated to
 * slide content; a multi-name import is followed whole once any one of its
 * names is referenced, so an unused sibling name's ids ride along; and
 * `export { x } from`/`export * from` re-exports are never followed at all
 * (they bind no local name this file's own expressions could reference).
 */
export function censusSlideIds(decksRoot: string, entryFiles: string[]): Set<string> {
  const ids = new Set<string>();
  const visited = new Set<string>();
  const stack = [...entryFiles];

  while (stack.length > 0) {
    const file = stack.pop();
    if (!file || visited.has(file) || !existsSync(file)) continue;
    visited.add(file);

    const source = readFileSync(file, "utf8");

    for (const match of source.matchAll(SLIDE_ID_PATTERN)) {
      ids.add(match[2]);
    }

    const scanSource = materializationScanSource(source);
    for (const match of source.matchAll(IMPORT_DECLARATION_PATTERN)) {
      const resolved = resolveRelativeImport(file, match[3]);
      if (!resolved || visited.has(resolved) || !resolved.startsWith(decksRoot + path.sep)) continue;

      const isMaterialized = importedLocalNames(match[1]).some((name) => new RegExp(`\\b${name}\\b`).test(scanSource));
      if (isMaterialized) stack.push(resolved);
    }
  }

  return ids;
}

/**
 * Export-time dead-link guard. The shipped binding carrier is the
 * `data-bound-slides` attribute baked into `deck.drawing.svg` (never the
 * json sidecar — see drawingSidecar.ts), so this reads the SVG directly. A
 * bound id must resolve within THIS deck's own materialized slide set —
 * the census walked from just this deck's `index.ts` — because that is
 * exactly what the exported artifact's single-deck build ends up
 * containing; a real slide id that lives in some other, un-borrowed deck
 * is still a dead link in this artifact. No diagram (no sidecar file) is
 * not an error — most decks carry no drawing at all.
 */
export function validateDeckDrawingBindings(decksRoot: string, deckId: string): void {
  const svgPath = path.join(decksRoot, deckId, "deck.drawing.svg");
  if (!existsSync(svgPath)) return;

  const svg = readFileSync(svgPath, "utf8");
  const boundIds = new Set<string>();
  for (const match of svg.matchAll(/data-bound-slides="([^"]*)"/g)) {
    for (const id of match[1].split(/\s+/).filter(Boolean)) {
      boundIds.add(id);
    }
  }
  if (boundIds.size === 0) return;

  const materialized = censusSlideIds(decksRoot, [path.join(decksRoot, deckId, "index.ts")]);
  const dead = [...boundIds].filter((id) => !materialized.has(id)).sort();

  if (dead.length > 0) {
    throw new Error(
      `decks/${deckId}/deck.drawing.svg binds to slide id(s) not materialized into decks/${deckId}/index.ts: ` +
        `${dead.join(", ")}. A borrowed slide must be imported by reference into the deck's own \`slides\` ` +
        `array (decks/README.md), never re-declared.`,
    );
  }
}

/** Build-time module scoping for `SHUTTLE_DECK` exports, plus the export-time dead-link guard. */
export function deckScopePlugin(deckId: string): Plugin {
  let decksRoot = "";

  return {
    name: "shuttle:deck-scope",
    enforce: "pre",
    apply: "build",
    config(config) {
      decksRoot = path.resolve(config.root ?? process.cwd(), "..", "decks");
    },
    buildStart() {
      validateDeckDrawingBindings(decksRoot, deckId);
    },
    transform(code, id) {
      if (!/\.tsx?$/.test(id)) {
        return null;
      }

      const scoped = scopeDeckGlobs(code, deckId);

      return scoped === null ? null : { code: scoped };
    },
  };
}
