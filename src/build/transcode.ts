import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import type { ExportSettings } from "../persistence/exportSidecar";

export type AssetKind = "image" | "audio" | "video" | "other";

/** Kind by extension; anything unrecognized passes through untranscoded. */
export function assetKind(fileName: string): AssetKind {
  const ext = path.extname(fileName).toLowerCase();
  if ([".png", ".webp", ".avif"].includes(ext)) return "image";
  if ([".wav", ".m4a", ".opus"].includes(ext)) return "audio";
  if ([".mp4", ".webm"].includes(ext)) return "video";
  return "other";
}

const PACKED_EXT = {
  webp: ".webp",
  avif: ".avif",
  aac: ".m4a",
  opus: ".opus",
  h264: ".mp4",
  vp9: ".webm",
} as const;

/** The per-kind settings that apply to a file, or null for pass-through. */
export function packingFor(fileName: string, settings: ExportSettings) {
  const kind = assetKind(fileName);
  if (kind === "image" && settings.image) return { kind, packing: settings.image } as const;
  if (kind === "audio" && settings.audio) return { kind, packing: settings.audio } as const;
  if (kind === "video" && settings.video) return { kind, packing: settings.video } as const;
  return null;
}

export type ToolCommand = { tool: "cwebp" | "ffmpeg"; args: string[] };

/** The exact bench command for one master → one packed file. */
export function transcodeCommand(
  fileName: string,
  settings: ExportSettings,
  masterPath: string,
  packedPath: string,
): ToolCommand | null {
  const applied = packingFor(fileName, settings);
  if (!applied) return null;
  const { kind, packing } = applied;
  if (kind === "image") {
    if (packing.codec === "webp") {
      return { tool: "cwebp", args: ["-quiet", "-q", String(packing.quality), masterPath, "-o", packedPath] };
    }
    // AVIF via ffmpeg's still-picture AV1; map quality 1–100 onto crf 63–0.
    const crf = Math.round(63 - (packing.quality / 100) * 63);
    return {
      tool: "ffmpeg",
      args: ["-hide_banner", "-loglevel", "error", "-y", "-i", masterPath, "-c:v", "libaom-av1", "-still-picture", "1", "-crf", String(crf), packedPath],
    };
  }
  if (kind === "audio") {
    const codecArgs = packing.codec === "aac" ? ["-c:a", "aac"] : ["-c:a", "libopus"];
    return {
      tool: "ffmpeg",
      args: ["-hide_banner", "-loglevel", "error", "-y", "-i", masterPath, ...codecArgs, "-b:a", `${packing.bitrate}k`, packedPath],
    };
  }
  const codecArgs = packing.codec === "h264" ? ["-c:v", "libx264", "-pix_fmt", "yuv420p"] : ["-c:v", "libvpx-vp9", "-b:v", "0"];
  return {
    tool: "ffmpeg",
    args: [
      "-hide_banner", "-loglevel", "error", "-y", "-i", masterPath,
      ...codecArgs, "-crf", String(packing.crf), "-preset", "slow",
      // Muted loops per doctrine; never upscale, keep even dimensions.
      "-an", "-vf", `scale=-2:'min(ih,${packing.maxHeight})'`,
      packedPath,
    ],
  };
}

/** Packed twin's file name (extension follows the codec). */
export function packedFileName(fileName: string, settings: ExportSettings): string {
  const applied = packingFor(fileName, settings);
  if (!applied) return fileName;
  const base = fileName.slice(0, fileName.length - path.extname(fileName).length);
  return `${base}${PACKED_EXT[applied.packing.codec]}`;
}

export function cacheKey(masterBytes: Buffer | Uint8Array, packing: unknown): string {
  return createHash("sha256")
    .update(masterBytes)
    .update(JSON.stringify(packing))
    .digest("hex")
    .slice(0, 24);
}

export type ToolRunner = (tool: string, args: string[]) => Promise<{ ok: boolean; stderr: string }>;

export const spawnRunner: ToolRunner = (tool, args) =>
  new Promise((resolve) => {
    const child = spawn(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => resolve({ ok: false, stderr: String(error) }));
    child.on("close", (code) => resolve({ ok: code === 0, stderr }));
  });

/** Both bench tools answer a version probe. */
export async function toolsAvailable(runner: ToolRunner = spawnRunner): Promise<boolean> {
  const [ffmpeg, cwebp] = await Promise.all([
    runner("ffmpeg", ["-version"]),
    runner("cwebp", ["-version"]),
  ]);
  return ffmpeg.ok && cwebp.ok;
}

export type PackedResult =
  | { packedPath: string; packedFileName: string; masterBytes: number; packedBytes: number }
  | { error: string };

/**
 * Transcode one master at the given settings through the cache. Cache hits
 * never spawn. Pass-through files come back with packedBytes === masterBytes.
 */
export async function ensurePacked(
  masterPath: string,
  settings: ExportSettings,
  options: { cacheDir: string; runner?: ToolRunner },
): Promise<PackedResult> {
  const runner = options.runner ?? spawnRunner;
  const fileName = path.basename(masterPath);
  const master = await readFile(masterPath);
  const applied = packingFor(fileName, settings);
  if (!applied) {
    return { packedPath: masterPath, packedFileName: fileName, masterBytes: master.length, packedBytes: master.length };
  }
  const packedName = packedFileName(fileName, settings);
  const key = cacheKey(master, applied.packing);
  mkdirSync(options.cacheDir, { recursive: true });
  const packedPath = path.join(options.cacheDir, `${key}-${packedName}`);
  const cached = await stat(packedPath).catch(() => null);
  if (!cached) {
    const command = transcodeCommand(fileName, settings, masterPath, packedPath);
    if (!command) {
      return { packedPath: masterPath, packedFileName: fileName, masterBytes: master.length, packedBytes: master.length };
    }
    const run = await runner(command.tool, command.args);
    if (!run.ok) {
      return { error: run.stderr.trim().split("\n").slice(-4).join("\n") || `${command.tool} failed` };
    }
  }
  const packed = await stat(packedPath);
  return { packedPath, packedFileName: packedName, masterBytes: master.length, packedBytes: packed.size };
}

export const TRANSCODE_CACHE_DIR = path.join("node_modules", ".cache", "shuttle-transcode");
