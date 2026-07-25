import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { isRecord, isValidDeckId, type EndpointResult } from "../build/devEndpointKit";
import {
  protectedRefusalReason,
  type DeckOwnership,
} from "../decks/ownership";
import { IDS_ANCHOR, IMPORT_ANCHOR, SLIDES_ANCHOR } from "./anchors";
import type { DeletePlan, DeleteRequestBody, DeleteTarget } from "../persistence/deleteWire";

type DeckMetaForDeletion = {
  id: string;
  title?: string;
  ownership?: DeckOwnership | unknown;
};

type DeleteOperations = {
  writes: { file: string; contents: string }[];
  deleteFiles: string[];
  deleteDirs: string[];
};

export type ResolvedDeleteRequest = {
  intent: "plan" | "execute";
  plan: DeletePlan;
  operations: DeleteOperations;
  lockKey: string;
};

type PlannedDelete = {
  plan: DeletePlan;
  operations: DeleteOperations;
};

type DeleteError = { error: { status: number; reason: string } };

const STRING_ID_PATTERN = /\bid:\s*(["'`])((?:(?!\1).)*)\1/g;

function slashPath(value: string): string {
  return value.split(path.sep).join("/");
}

function relativeToDecksRoot(decksRoot: string, file: string): string {
  return slashPath(path.relative(decksRoot, file));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isTarget(value: unknown): value is DeleteTarget {
  if (!isRecord(value) || !isValidDeckId(value.deckId)) {
    return false;
  }

  return (
    value.kind === "deck" ||
    (value.kind === "slide" && typeof value.slideId === "string" && value.slideId.length > 0)
  );
}

function deckDirFor(decksRoot: string, deckId: string): string {
  return path.join(decksRoot, deckId);
}

function readDeckMeta(decksRoot: string, deckId: string): DeckMetaForDeletion | DeleteError {
  const deckDir = deckDirFor(decksRoot, deckId);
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
        reason: `Deck "${deckId}" has malformed ownership metadata, so Shuttle treats it as protected.`,
      },
    };
  }

  if (!isRecord(parsed) || parsed.id !== deckId) {
    return {
      error: {
        status: 409,
        reason: `Deck "${deckId}" has malformed ownership metadata, so Shuttle treats it as protected.`,
      },
    };
  }

  return {
    id: deckId,
    title: typeof parsed.title === "string" ? parsed.title : undefined,
    ownership: parsed.ownership,
  };
}

function requireUserOwned(meta: DeckMetaForDeletion): DeleteError | null {
  const protectedReason = protectedRefusalReason(meta);

  return protectedReason ? { error: { status: 409, reason: protectedReason } } : null;
}

function registeredDeckIds(decksRoot: string): string[] {
  if (!existsSync(decksRoot)) {
    return [];
  }

  return readdirSync(decksRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(decksRoot, entry.name, "deck.meta.json")))
    .map((entry) => entry.name);
}

function slideIdsFromIndex(indexTs: string): string[] {
  return [...indexTs.matchAll(STRING_ID_PATTERN)].map((match) => match[2]);
}

function findBalancedBraceEnd(source: string, openIndex: number): number | null {
  let depth = 0;
  let quote: string | null = null;

  for (let index = openIndex; index < source.length; index++) {
    const char = source[index];

    if (quote) {
      if (char === "\\") {
        index++;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }

    if (char === '"' || char === "'" || char === "`") {
      quote = char;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        return index;
      }
    }
  }

  return null;
}

function findSlideEntryRange(
  indexTs: string,
  slideId: string,
): { start: number; end: number; text: string } | DeleteError {
  const idNeedle = `id: ${JSON.stringify(slideId)}`;
  const idIndex = indexTs.indexOf(idNeedle);

  if (idIndex === -1) {
    return { error: { status: 404, reason: `slide "${slideId}" is not registered` } };
  }

  const lineStart = indexTs.lastIndexOf("\n  {", idIndex);
  const start = lineStart === -1 ? indexTs.lastIndexOf("  {", idIndex) : lineStart + 1;
  const openIndex = indexTs.indexOf("{", start);
  const closeIndex = openIndex === -1 ? null : findBalancedBraceEnd(indexTs, openIndex);

  if (start < 0 || openIndex === -1 || closeIndex === null) {
    return {
      error: {
        status: 409,
        reason: `slide "${slideId}" is not in a scaffold-shaped definition entry`,
      },
    };
  }

  let end = closeIndex + 1;
  const trailer = indexTs.slice(end).match(/^,\r?\n/);
  if (trailer) {
    end += trailer[0].length;
  }

  return { start, end, text: indexTs.slice(start, end) };
}

function removeLineContaining(source: string, needle: string): string | null {
  const pattern = new RegExp(`^.*${escapeRegExp(needle)}.*\\r?\\n?`, "m");

  return pattern.test(source) ? source.replace(pattern, "") : null;
}

function removeShapeId(shapeTest: string, slideId: string): string | DeleteError {
  const next = removeLineContaining(shapeTest, JSON.stringify(slideId));

  if (next === null) {
    return {
      error: {
        status: 409,
        reason: `deck.shape.test.ts does not carry slide "${slideId}"`,
      },
    };
  }

  return next;
}

function importedSlideFile(deckDir: string, indexTs: string, componentName: string): string | DeleteError {
  const pattern = new RegExp(
    `^import \\{ ${escapeRegExp(componentName)} \\} from "(\\./slides/[^"]+)";\\r?\\n`,
    "m",
  );
  const match = indexTs.match(pattern);

  if (!match) {
    return {
      error: {
        status: 409,
        reason: `slide component "${componentName}" is not a scaffold-shaped slide import`,
      },
    };
  }

  const file = path.join(deckDir, `${match[1]}.tsx`);
  if (!existsSync(file)) {
    return {
      error: {
        status: 409,
        reason: `slide component file "${slashPath(match[1])}.tsx" is missing`,
      },
    };
  }

  return file;
}

function removeComponentImport(indexTs: string, componentName: string): string | DeleteError {
  const next = removeLineContaining(indexTs, `import { ${componentName} } from "./slides/`);

  if (next === null) {
    return {
      error: {
        status: 409,
        reason: `slide component "${componentName}" is not a scaffold-shaped slide import`,
      },
    };
  }

  return next;
}

function removeDiagramImports(indexTs: string): string | DeleteError {
  const withoutComponent = removeLineContaining(
    indexTs,
    'import { DiagramSlide } from "../../webapp/src/slides/DiagramSlide";',
  );
  const withoutSvg =
    withoutComponent === null
      ? null
      : removeLineContaining(withoutComponent, 'import svgMarkup from "./deck.drawing.svg?raw";');

  if (withoutSvg === null) {
    return {
      error: {
        status: 409,
        reason: "diagram slide imports are not scaffold-shaped",
      },
    };
  }

  return withoutSvg;
}

function parseComponentName(entryText: string, slideId: string): string | DeleteError {
  const match = entryText.match(/\bcontent:\s*createElement\((\w+)/);

  if (!match) {
    return {
      error: {
        status: 409,
        reason: `slide "${slideId}" is not a scaffold-shaped createElement entry`,
      },
    };
  }

  return match[1];
}

function slideIdsInDrawingJson(file: string): Set<string> {
  const ids = new Set<string>();
  if (!existsSync(file)) return ids;

  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!isRecord(parsed) || !isRecord(parsed.bindings)) return ids;
    for (const binding of Object.values(parsed.bindings)) {
      if (!isRecord(binding) || !Array.isArray(binding.slideIds)) continue;
      for (const slideId of binding.slideIds) {
        if (typeof slideId === "string") ids.add(slideId);
      }
    }
  } catch {
    return ids;
  }

  return ids;
}

function slideIdsInDrawingSvg(file: string): Set<string> {
  const ids = new Set<string>();
  if (!existsSync(file)) return ids;

  const svg = readFileSync(file, "utf8");
  for (const match of svg.matchAll(/data-bound-slides="([^"]*)"/g)) {
    for (const slideId of match[1].split(/\s+/).filter(Boolean)) {
      ids.add(slideId);
    }
  }

  return ids;
}

function referencedDrawingDecks(
  decksRoot: string,
  targetDeckId: string,
  slideIds: Set<string>,
): string[] {
  const references: string[] = [];

  for (const deckId of registeredDeckIds(decksRoot)) {
    if (deckId === targetDeckId) continue;

    const deckDir = deckDirFor(decksRoot, deckId);
    const jsonIds = slideIdsInDrawingJson(path.join(deckDir, "deck.drawing.json"));
    const svgIds = slideIdsInDrawingSvg(path.join(deckDir, "deck.drawing.svg"));
    const referenced = [...slideIds].some((slideId) => jsonIds.has(slideId) || svgIds.has(slideId));

    if (referenced) {
      references.push(deckId);
    }
  }

  return references.sort();
}

function planLayoutEdit(
  deckDir: string,
  decksRoot: string,
  slideId: string,
): Pick<DeleteOperations, "writes" | "deleteFiles"> | DeleteError {
  const layoutPath = path.join(deckDir, "deck.layout.json");

  if (!existsSync(layoutPath)) {
    return { writes: [], deleteFiles: [] };
  }

  let layout: unknown;
  try {
    layout = JSON.parse(readFileSync(layoutPath, "utf8"));
  } catch {
    return {
      error: {
        status: 409,
        reason: `${relativeToDecksRoot(decksRoot, layoutPath)} is malformed; fix or delete it before deleting slides.`,
      },
    };
  }

  if (!isRecord(layout)) {
    return {
      error: {
        status: 409,
        reason: `${relativeToDecksRoot(decksRoot, layoutPath)} is malformed; fix or delete it before deleting slides.`,
      },
    };
  }

  const route = Array.isArray(layout.slideRoute)
    ? layout.slideRoute.filter((candidate): candidate is string => typeof candidate === "string")
    : [];
  const nextRoute = route.filter((candidate) => candidate !== slideId);
  const nextSlides = isRecord(layout.slides) ? { ...layout.slides } : undefined;

  if (nextSlides) {
    delete nextSlides[slideId];
  }

  if (nextRoute.length === 0) {
    return { writes: [], deleteFiles: [layoutPath] };
  }

  const nextLayout = {
    ...layout,
    slideRoute: nextRoute,
    ...(nextSlides ? { slides: nextSlides } : {}),
  };

  return {
    writes: [{ file: layoutPath, contents: `${JSON.stringify(nextLayout, null, 2)}\n` }],
    deleteFiles: [],
  };
}

function pruneSameDeckDrawing(
  deckDir: string,
  decksRoot: string,
  slideIds: Set<string>,
): Pick<DeleteOperations, "writes"> | DeleteError {
  const drawingPath = path.join(deckDir, "deck.drawing.json");
  const svgPath = path.join(deckDir, "deck.drawing.svg");
  const writes: DeleteOperations["writes"] = [];

  if (existsSync(drawingPath)) {
    let drawing: unknown;
    try {
      drawing = JSON.parse(readFileSync(drawingPath, "utf8"));
    } catch {
      return {
        error: {
          status: 409,
          reason: `${relativeToDecksRoot(decksRoot, drawingPath)} is malformed; fix it before deleting slides.`,
        },
      };
    }

    if (!isRecord(drawing) || !isRecord(drawing.bindings)) {
      return {
        error: {
          status: 409,
          reason: `${relativeToDecksRoot(decksRoot, drawingPath)} is malformed; fix it before deleting slides.`,
        },
      };
    }

    let changed = false;
    const bindings = { ...drawing.bindings };
    for (const [elementId, binding] of Object.entries(bindings)) {
      if (!isRecord(binding) || !Array.isArray(binding.slideIds)) continue;
      const next = binding.slideIds.filter(
        (candidate): candidate is string =>
          typeof candidate === "string" && !slideIds.has(candidate),
      );
      if (next.length !== binding.slideIds.length) {
        changed = true;
        if (next.length === 0) {
          delete bindings[elementId];
        } else {
          bindings[elementId] = { ...binding, slideIds: next };
        }
      }
    }

    if (changed) {
      writes.push({
        file: drawingPath,
        contents: `${JSON.stringify({ ...drawing, bindings }, null, 2)}\n`,
      });
    }
  }

  if (existsSync(svgPath)) {
    const svg = readFileSync(svgPath, "utf8");
    const nextSvg = svg.replace(/\sdata-bound-slides="([^"]*)"/g, (_match, rawIds: string) => {
      const next = rawIds.split(/\s+/).filter((slideId) => slideId && !slideIds.has(slideId));

      return next.length > 0 ? ` data-bound-slides="${next.join(" ")}"` : "";
    });

    if (nextSvg !== svg) {
      writes.push({ file: svgPath, contents: nextSvg.endsWith("\n") ? nextSvg : `${nextSvg}\n` });
    }
  }

  return { writes };
}

function planDeckDelete(decksRoot: string, deckId: string): PlannedDelete | DeleteError {
  const meta = readDeckMeta(decksRoot, deckId);
  if ("error" in meta) return meta;
  const ownershipError = requireUserOwned(meta);
  if (ownershipError) return ownershipError;

  if (registeredDeckIds(decksRoot).length <= 1) {
    return {
      error: {
        status: 409,
        reason: "Cannot delete the final registered deck.",
      },
    };
  }

  const deckDir = deckDirFor(decksRoot, deckId);
  const indexPath = path.join(deckDir, "index.ts");
  const slideIds = existsSync(indexPath)
    ? new Set(slideIdsFromIndex(readFileSync(indexPath, "utf8")))
    : new Set<string>();
  const references = referencedDrawingDecks(decksRoot, deckId, slideIds);

  if (references.length > 0) {
    return {
      error: {
        status: 409,
        reason: `Cannot delete "${deckId}" while drawing bindings in ${references.join(", ")} still reference its slides.`,
      },
    };
  }

  return {
    plan: {
      target: { kind: "deck", deckId },
      title: meta.title ?? deckId,
      summary: `Delete user-authored deck "${meta.title ?? deckId}".`,
      deletePaths: [`${deckId}/`],
      writePaths: [],
      warnings: [],
      nextAddress: "?",
    },
    operations: { writes: [], deleteFiles: [], deleteDirs: [deckDir] },
  };
}

function planSlideDelete(
  decksRoot: string,
  deckId: string,
  slideId: string,
): PlannedDelete | DeleteError {
  const meta = readDeckMeta(decksRoot, deckId);
  if ("error" in meta) return meta;
  const ownershipError = requireUserOwned(meta);
  if (ownershipError) {
    return {
      error: {
        status: ownershipError.error.status,
        reason: "This slide belongs to a protected Shuttle demo deck. Only user-authored slides/decks can be deleted from the UI.",
      },
    };
  }

  const deckDir = deckDirFor(decksRoot, deckId);
  const indexPath = path.join(deckDir, "index.ts");
  const shapePath = path.join(deckDir, "deck.shape.test.ts");

  if (!existsSync(indexPath) || !existsSync(shapePath)) {
    return {
      error: {
        status: 409,
        reason: `deck "${deckId}" is missing scaffold registration files`,
      },
    };
  }

  const indexTs = readFileSync(indexPath, "utf8");
  const shapeTest = readFileSync(shapePath, "utf8");
  if (
    !indexTs.includes(IMPORT_ANCHOR) ||
    !indexTs.includes(SLIDES_ANCHOR) ||
    !shapeTest.includes(IDS_ANCHOR)
  ) {
    return {
      error: {
        status: 409,
        reason: `deck "${deckId}" is not scaffold-shaped enough for slide deletion`,
      },
    };
  }

  const slideIds = slideIdsFromIndex(indexTs);
  if (!slideIds.includes(slideId)) {
    return { error: { status: 404, reason: `slide "${slideId}" is not registered` } };
  }
  if (slideIds.length <= 1) {
    return planDeckDelete(decksRoot, deckId);
  }

  const references = referencedDrawingDecks(decksRoot, deckId, new Set([slideId]));
  if (references.length > 0) {
    return {
      error: {
        status: 409,
        reason: `Cannot delete "${slideId}" while drawing bindings in ${references.join(", ")} still reference it.`,
      },
    };
  }

  const entry = findSlideEntryRange(indexTs, slideId);
  if ("error" in entry) return entry;
  const componentName = parseComponentName(entry.text, slideId);
  if (typeof componentName !== "string") return componentName;

  let nextIndex = indexTs.slice(0, entry.start) + indexTs.slice(entry.end);
  const deleteFiles: string[] = [];
  const writePaths = [relativeToDecksRoot(decksRoot, indexPath), relativeToDecksRoot(decksRoot, shapePath)];

  if (componentName === "DiagramSlide") {
    const withoutImports = removeDiagramImports(nextIndex);
    if (typeof withoutImports !== "string") return withoutImports;
    nextIndex = withoutImports;
    for (const sidecar of ["deck.drawing.json", "deck.drawing.svg"]) {
      const file = path.join(deckDir, sidecar);
      if (existsSync(file)) deleteFiles.push(file);
    }
  } else {
    const file = importedSlideFile(deckDir, indexTs, componentName);
    if (typeof file !== "string") return file;
    const withoutImport = removeComponentImport(nextIndex, componentName);
    if (typeof withoutImport !== "string") return withoutImport;
    nextIndex = withoutImport;
    deleteFiles.push(file);
  }

  const nextShape = removeShapeId(shapeTest, slideId);
  if (typeof nextShape !== "string") return nextShape;

  const layoutEdit = planLayoutEdit(deckDir, decksRoot, slideId);
  if ("error" in layoutEdit) return layoutEdit;
  const drawingEdit =
    componentName === "DiagramSlide"
      ? { writes: [] }
      : pruneSameDeckDrawing(deckDir, decksRoot, new Set([slideId]));
  if ("error" in drawingEdit) return drawingEdit;

  const writes = [
    { file: indexPath, contents: nextIndex },
    { file: shapePath, contents: nextShape },
    ...layoutEdit.writes,
    ...drawingEdit.writes,
  ];
  const allDeleteFiles = [...deleteFiles, ...layoutEdit.deleteFiles];
  const nextSlideId =
    slideIds[Math.max(0, slideIds.indexOf(slideId) - 1)] === slideId
      ? slideIds.find((candidate) => candidate !== slideId)
      : slideIds[Math.max(0, slideIds.indexOf(slideId) - 1)];

  for (const write of [...layoutEdit.writes, ...drawingEdit.writes]) {
    writePaths.push(relativeToDecksRoot(decksRoot, write.file));
  }

  return {
    plan: {
      target: { kind: "slide", deckId, slideId },
      title: slideId,
      summary: `Delete user-authored slide "${slideId}" from "${deckId}".`,
      deletePaths: allDeleteFiles.map((file) => relativeToDecksRoot(decksRoot, file)),
      writePaths,
      warnings: [],
      nextAddress: nextSlideId ? `?slide=${encodeURIComponent(nextSlideId)}` : "?",
    },
    operations: { writes, deleteFiles: allDeleteFiles, deleteDirs: [] },
  };
}

export function planDelete(decksRoot: string, target: DeleteTarget): PlannedDelete | DeleteError {
  return target.kind === "deck"
    ? planDeckDelete(decksRoot, target.deckId)
    : planSlideDelete(decksRoot, target.deckId, target.slideId);
}

export function resolveDeleteRequest(
  decksRoot: string,
  body: unknown,
): EndpointResult<ResolvedDeleteRequest> {
  if (!isRecord(body) || (body.intent !== "plan" && body.intent !== "execute") || !isTarget(body.target)) {
    return { error: { status: 400, reason: "malformed delete request" } };
  }

  const planned = planDelete(decksRoot, body.target);
  if ("error" in planned) return planned;

  return {
    intent: body.intent,
    plan: planned.plan,
    operations: planned.operations,
    lockKey: body.target.deckId,
  };
}

export async function executeDelete(resolved: ResolvedDeleteRequest): Promise<DeletePlan> {
  for (const write of resolved.operations.writes) {
    await mkdir(path.dirname(write.file), { recursive: true });
    await writeFile(write.file, write.contents, "utf8");
  }

  for (const file of resolved.operations.deleteFiles) {
    if (existsSync(file)) {
      await unlink(file);
    }
  }

  for (const dir of resolved.operations.deleteDirs) {
    await rm(dir, { recursive: true, force: false });
  }

  return resolved.plan;
}

export type { DeleteRequestBody };
