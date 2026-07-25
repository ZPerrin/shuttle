import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { TRANSCODE_CACHE_DIR, assetKind, ensurePacked, packingFor, type ToolRunner } from "./transcode";

/**
 * True for any decks/<id>/assets/<file> path, not only the exporting deck's
 * own. A borrowed slide (materialized by direct ESM import from another
 * deck — see decks/README.md) carries asset imports rooted in ITS OWN deck
 * folder, so packing must recognize every deck's assets dir; scoping to a
 * single assetsDir was the cargo gap that shipped a borrowed slide's master
 * bytes unpacked. Reachability, not this check, keeps unrelated decks'
 * assets out: only files a materialized import graph actually resolves ever
 * reach resolveId.
 */
function isDeckAssetPath(resolved: string, decksRoot: string): boolean {
  const rel = path.relative(decksRoot, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return false;
  const [, kind] = rel.split(path.sep);
  return kind === "assets";
}

/**
 * Master byte weights for every decks/<id>/assets/ dir, not only the
 * exporting deck's own — a borrowed slide (see decks/README.md) reads its
 * own master weight through `entry?.masterBytes` keyed by bare file name
 * (decks/freight/slides/usePackedReadout.ts), and that lookup degrades to
 * "unavailable" for a borrowed slide unless its OWN deck's assets dir was
 * walked too. Structural, not registry-driven, like isDeckAssetPath: any
 * folder under decksRoot with an assets/ subdir counts, deck.meta.json or
 * not. The exporting deck is walked last so its own bytes win a same-name
 * collision against a borrowed deck's asset — a residual limit of the flat,
 * unnamespaced key the consumer already reads by.
 */
async function collectMasterBytes(decksRoot: string, deckId: string): Promise<Record<string, number>> {
  const masterBytes: Record<string, number> = {};
  if (!existsSync(decksRoot)) return masterBytes;

  const otherDeckIds = (await readdir(decksRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name !== deckId)
    .map((entry) => entry.name)
    .sort();

  for (const id of [...otherDeckIds, deckId]) {
    const dir = path.join(decksRoot, id, "assets");
    if (!existsSync(dir)) continue;
    for (const file of await readdir(dir)) {
      if (assetKind(file) === "other") continue;
      masterBytes[file] = (await stat(path.join(dir, file))).size;
    }
  }

  return masterBytes;
}

/**
 * Deck builds only: swap each committed master for its packed twin before
 * viteSingleFile inlines it, and bake the settings plus master weights so the
 * artifact can label itself (it carries only packed bytes — master weights
 * cannot be measured there). An export at chosen settings must not silently
 * ship masters: transcode failures fail the build.
 */
export function deckTranscodePlugin(deckId: string, runner?: ToolRunner): Plugin {
  let settings: ExportSettings | null = null;
  let decksRoot = "";
  let cacheDir = "";
  return {
    name: "shuttle:deck-transcode",
    apply: "build",
    enforce: "pre",
    async config(config) {
      const root = config.root ?? process.cwd();
      decksRoot = path.resolve(root, "..", "decks");
      cacheDir = path.resolve(root, TRANSCODE_CACHE_DIR);
      const sidecarPath = path.resolve(root, "..", "decks", deckId, "deck.export.json");
      if (!existsSync(sidecarPath)) return;
      settings = parseExportSettings(JSON.parse(await readFile(sidecarPath, "utf8")));
      if (!settings) {
        throw new Error(`decks/${deckId}/deck.export.json is not a valid export sidecar`);
      }
      const masterBytes = await collectMasterBytes(decksRoot, deckId);
      config.define = {
        ...config.define,
        __SHUTTLE_EXPORT_SETTINGS__: JSON.stringify({ settings, masterBytes }),
      };
    },
    async resolveId(source, importer) {
      if (!settings || !importer || !source.startsWith(".")) return null;
      // Vite lets imports carry a ?query / #hash suffix (e.g. plate.png?url).
      // Match on the bare path so a suffixed import can't slip past as "other"
      // and silently ship the master.
      const bare = source.replace(/[?#].*$/, "");
      const resolved = path.resolve(path.dirname(importer), bare);
      if (!isDeckAssetPath(resolved, decksRoot)) return null;
      if (!packingFor(path.basename(resolved), settings)) return null;
      const packed = await ensurePacked(resolved, settings, { cacheDir, runner });
      if ("error" in packed) {
        throw new Error(`transcode failed for ${path.basename(resolved)}: ${packed.error}`);
      }
      return packed.packedPath;
    },
  };
}
