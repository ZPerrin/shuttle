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
