import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { TRANSCODE_CACHE_DIR, assetKind, ensurePacked, packingFor, type ToolRunner } from "./transcode";

const PASS_THROUGH_SETTINGS: ExportSettings = { version: 1 };

/**
 * Deck id owning `resolved`, for any decks/<id>/assets/<file> path — not
 * only the exporting deck's own. A borrowed slide (materialized by direct
 * ESM import from another deck — see decks/README.md) carries asset imports
 * rooted in ITS OWN deck folder, so transcode settings must be resolved
 * against that owner, never the deck being exported — conflating the two
 * is what shipped a borrowed slide's cargo untranscoded. Reachability, not
 * this check, keeps unrelated decks' assets out: only files a materialized
 * import graph actually resolves ever reach resolveId.
 */
function deckAssetOwner(resolved: string, decksRoot: string): string | null {
  const rel = path.relative(decksRoot, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  const [owner, kind] = rel.split(path.sep);
  return kind === "assets" ? owner : null;
}

/**
 * Master byte weights for every decks/<id>/assets/ dir, not only the
 * exporting deck's own — a borrowed slide (see decks/README.md) reads its
 * own master weight through `entry?.masterBytes` keyed by bare file name
 * (decks/freight/slides/usePackedReadout.ts), and that lookup degrades to
 * "unavailable" for a borrowed slide unless its OWN deck's assets dir was
 * walked too. Structural, not registry-driven, like deckAssetOwner: any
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
 * A deck's own committed packing posture, read off decks/<deckId>/deck.export.json
 * — whichever deck owns the asset being resolved, never the deck being
 * exported. Absent sidecar is pass-through (no kinds, matching decks/README.md's
 * "absent sidecar means the committed bytes ship unchanged"), not an error;
 * a present-but-invalid one still fails the build loudly, wherever it lives.
 */
async function loadDeckSettings(decksRoot: string, deckId: string): Promise<ExportSettings> {
  const sidecarPath = path.join(decksRoot, deckId, "deck.export.json");
  if (!existsSync(sidecarPath)) return PASS_THROUGH_SETTINGS;
  const settings = parseExportSettings(JSON.parse(await readFile(sidecarPath, "utf8")));
  if (!settings) {
    throw new Error(`decks/${deckId}/deck.export.json is not a valid export sidecar`);
  }
  return settings;
}

/**
 * Deck builds only: swap each committed master for its packed twin before
 * viteSingleFile inlines it, and bake settings plus master weights so the
 * artifact can label itself (it carries only packed bytes — master weights
 * cannot be measured there). Packing follows the asset's OWNING deck, not
 * the deck being exported, so a borrowed slide's cargo transcodes exactly
 * as it would in its owner's own artifact (decks/README.md) — settings are
 * resolved per asset and cached per owner, not once for the whole build.
 * The exporting deck's own settings (or pass-through, absent a sidecar) are
 * still baked at the top level for a deck's own self-reporting UI. An
 * export at chosen settings must not silently ship masters: transcode
 * failures fail the build.
 */
export function deckTranscodePlugin(deckId: string, runner?: ToolRunner): Plugin {
  let decksRoot = "";
  let cacheDir = "";
  const settingsByOwner = new Map<string, Promise<ExportSettings>>();

  function settingsFor(ownerId: string): Promise<ExportSettings> {
    let cached = settingsByOwner.get(ownerId);
    if (!cached) {
      cached = loadDeckSettings(decksRoot, ownerId);
      settingsByOwner.set(ownerId, cached);
    }
    return cached;
  }

  return {
    name: "shuttle:deck-transcode",
    apply: "build",
    enforce: "pre",
    async config(config) {
      const root = config.root ?? process.cwd();
      decksRoot = path.resolve(root, "..", "decks");
      cacheDir = path.resolve(root, TRANSCODE_CACHE_DIR);
      const settings = await settingsFor(deckId);
      const masterBytes = await collectMasterBytes(decksRoot, deckId);
      config.define = {
        ...config.define,
        __SHUTTLE_EXPORT_SETTINGS__: JSON.stringify({ settings, masterBytes }),
      };
    },
    async resolveId(source, importer) {
      if (!importer || !source.startsWith(".")) return null;
      // Vite lets imports carry a ?query / #hash suffix (e.g. plate.png?url).
      // Match on the bare path so a suffixed import can't slip past as "other"
      // and silently ship the master.
      const bare = source.replace(/[?#].*$/, "");
      const resolved = path.resolve(path.dirname(importer), bare);
      const owner = deckAssetOwner(resolved, decksRoot);
      if (!owner) return null;
      const settings = await settingsFor(owner);
      if (!packingFor(path.basename(resolved), settings)) return null;
      const packed = await ensurePacked(resolved, settings, { cacheDir, runner });
      if ("error" in packed) {
        throw new Error(`transcode failed for ${path.basename(resolved)}: ${packed.error}`);
      }
      return packed.packedPath;
    },
  };
}
