// The node half of scaffolding: validate a raw request against the real
// decks/ tree, read the files planScaffold needs, and execute the planned
// writes. This is the ONLY code path allowed to create decks/<id>/ folders;
// every other dev endpoint keeps the never-scaffold invariant.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isRecord, isValidDeckId } from "../build/devEndpointKit";
import { protectedRefusalReason } from "../decks/ownership";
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

// Stricter than the shared `isValidDeckId` gate (which admits a digit-leading
// slug like "2024-review"): every stamped component/experiment name is built
// from the slug via `pascalCase`, and a digit-leading slug produces output
// that is not a legal JS identifier start — that breaks tsc on the stamped
// file, not just the write. This is the scaffold's own, narrower gate.
const IDENTIFIER_SAFE_SLUG_PATTERN = /^[a-z][a-z0-9-]*$/;

const MAX_NAME_LENGTH = 80;

// The brief lands verbatim (JSON-quoted, so inert) in three stamped files;
// a cap keeps a paste accident from bloating index.ts and deck.meta.json.
const MAX_BRIEF_LENGTH = 500;

function readDeckMeta(deckDir: string, deckId: string): { id: string; title?: string; ownership?: unknown } | ScaffoldError {
  const metaPath = path.join(deckDir, "deck.meta.json");

  if (!existsSync(metaPath)) {
    return { error: { status: 404, reason: `unknown deck "${deckId}"` } };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(metaPath, "utf8"));
  } catch {
    return {
      error: {
        status: 409,
        reason: `deck "${deckId}" has malformed ownership metadata, so Shuttle treats it as protected.`,
      },
    };
  }

  if (!isRecord(parsed) || parsed.id !== deckId) {
    return {
      error: {
        status: 409,
        reason: `deck "${deckId}" has malformed ownership metadata, so Shuttle treats it as protected.`,
      },
    };
  }

  return {
    id: deckId,
    title: typeof parsed.title === "string" ? parsed.title : undefined,
    ownership: parsed.ownership,
  };
}

// The two anchored files a slide stamp is always allowed to rewrite (they
// carry the anchor comments planScaffold appends above). Every other planned
// write must land on a path that doesn't exist yet — otherwise a stamp would
// silently clobber a hand-authored file (or a duplicate stamp would
// overwrite its own prior output without warning).
function anchoredRewritePaths(deckId: string): Set<string> {
  return new Set([`${deckId}/index.ts`, `${deckId}/deck.shape.test.ts`]);
}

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
  if (name.length > MAX_NAME_LENGTH) {
    return { error: { status: 400, reason: "name too long" } };
  }
  if (brief !== undefined && typeof brief !== "string") {
    return { error: { status: 400, reason: "brief must be a string" } };
  }
  if (typeof brief === "string" && brief.length > MAX_BRIEF_LENGTH) {
    return { error: { status: 400, reason: "brief too long" } };
  }

  const slug = slugify(name);

  if (!isValidDeckId(slug) || !IDENTIFIER_SAFE_SLUG_PATTERN.test(slug)) {
    return { error: { status: 400, reason: `"${name}" does not slugify to a usable id` } };
  }

  let request: ScaffoldRequest;
  let deckId: string;
  // Captured only for kind "slide" — the pre-append index.ts text, used
  // below to refuse a repeat stamp of a slide id that's already registered.
  let existingIndexTs: string | null = null;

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
    const meta = readDeckMeta(deckDir, deckId);
    if ("error" in meta) return meta;
    const protectedReason = protectedRefusalReason(meta);
    if (protectedReason) {
      return {
        error: {
          status: 409,
          reason: `${protectedReason} New slides cannot be appended until per-slide ownership is designed.`,
        },
      };
    }
    const indexPath = path.join(deckDir, "index.ts");
    if (!existsSync(indexPath)) {
      return { error: { status: 404, reason: `deck "${deckId}" has no index.ts` } };
    }
    const shapeTestPath = path.join(deckDir, "deck.shape.test.ts");
    existingIndexTs = readFileSync(indexPath, "utf8");
    request = {
      kind: "slide",
      deckId,
      slug,
      title: name.trim(),
      template,
      brief,
      existing: {
        indexTs: existingIndexTs,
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

  // Repeat-stamp guard: the id is already registered in the deck's index.
  // Checked before the generic overwrite sweep below so a repeat stamp gets
  // this more specific message instead of the generic "would overwrite" one
  // (both would technically fire — the component/sidecar file the first
  // stamp wrote would also collide).
  if (existingIndexTs !== null && existingIndexTs.includes(`"${plan.slideId}"`)) {
    return { error: { status: 409, reason: `slide "${plan.slideId}" already exists` } };
  }

  // Overwrite guard: every planned write except the two anchored rewrites
  // must land on a path that doesn't exist yet.
  const rewritable = anchoredRewritePaths(deckId);
  for (const write of plan.writes) {
    if (rewritable.has(write.path)) continue;
    if (existsSync(path.join(decksRoot, write.path))) {
      return { error: { status: 409, reason: `would overwrite "${write.path}"` } };
    }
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
