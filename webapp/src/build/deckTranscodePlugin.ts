import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { parseExportSettings, type ExportSettings } from "../persistence/exportSidecar";
import { TRANSCODE_CACHE_DIR, assetKind, ensurePacked, packingFor, type ToolRunner } from "./transcode";

/**
 * Deck builds only: swap each committed master for its packed twin before
 * viteSingleFile inlines it, and bake the settings plus master weights so the
 * artifact can label itself (it carries only packed bytes — master weights
 * cannot be measured there). An export at chosen settings must not silently
 * ship masters: transcode failures fail the build.
 */
export function deckTranscodePlugin(deckId: string, runner?: ToolRunner): Plugin {
  let settings: ExportSettings | null = null;
  let assetsDir = "";
  let cacheDir = "";
  return {
    name: "shuttle:deck-transcode",
    apply: "build",
    enforce: "pre",
    async config(config) {
      const root = config.root ?? process.cwd();
      assetsDir = path.resolve(root, "..", "decks", deckId, "assets");
      cacheDir = path.resolve(root, TRANSCODE_CACHE_DIR);
      const sidecarPath = path.resolve(root, "..", "decks", deckId, "deck.export.json");
      if (!existsSync(sidecarPath)) return;
      settings = parseExportSettings(JSON.parse(await readFile(sidecarPath, "utf8")));
      if (!settings) {
        throw new Error(`decks/${deckId}/deck.export.json is not a valid export sidecar`);
      }
      const masterBytes: Record<string, number> = {};
      if (existsSync(assetsDir)) {
        for (const file of await readdir(assetsDir)) {
          if (assetKind(file) === "other") continue;
          masterBytes[file] = (await stat(path.join(assetsDir, file))).size;
        }
      }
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
      if (!resolved.startsWith(assetsDir + path.sep)) return null;
      if (!packingFor(path.basename(resolved), settings)) return null;
      const packed = await ensurePacked(resolved, settings, { cacheDir, runner });
      if ("error" in packed) {
        throw new Error(`transcode failed for ${path.basename(resolved)}: ${packed.error}`);
      }
      return packed.packedPath;
    },
  };
}
