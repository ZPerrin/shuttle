import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS } from "../persistence/exportSidecar";
import {
  assetKind,
  cacheKey,
  ensurePacked,
  packedFileName,
  toolsAvailable,
  transcodeCommand,
} from "./transcode";

describe("assetKind and packedFileName", () => {
  it("derives kind from extension and passes unknown kinds through", () => {
    expect(assetKind("plate.png")).toBe("image");
    expect(assetKind("chime.wav")).toBe("audio");
    expect(assetKind("reel.mp4")).toBe("video");
    expect(assetKind("README.md")).toBe("other");
    expect(packedFileName("README.md", DEFAULT_EXPORT_SETTINGS)).toBe("README.md");
  });

  it("swaps the extension to the codec's container", () => {
    expect(packedFileName("plate.png", DEFAULT_EXPORT_SETTINGS)).toBe("plate.webp");
    expect(packedFileName("chime.wav", DEFAULT_EXPORT_SETTINGS)).toBe("chime.m4a");
    expect(packedFileName("reel.mp4", DEFAULT_EXPORT_SETTINGS)).toBe("reel.mp4");
    expect(
      packedFileName("reel.mp4", { version: 1, video: { codec: "vp9", crf: 30, maxHeight: 540 } }),
    ).toBe("reel.webm");
  });
});

describe("transcodeCommand", () => {
  it("builds cwebp for webp images and ffmpeg for the rest", () => {
    expect(transcodeCommand("p.png", DEFAULT_EXPORT_SETTINGS, "/in/p.png", "/out/p.webp")).toEqual({
      tool: "cwebp",
      args: ["-quiet", "-q", "80", "/in/p.png", "-o", "/out/p.webp"],
    });
    const audio = transcodeCommand("c.wav", DEFAULT_EXPORT_SETTINGS, "/in/c.wav", "/out/c.m4a");
    expect(audio?.tool).toBe("ffmpeg");
    expect(audio?.args).toContain("aac");
    expect(audio?.args).toContain("64k");
    const video = transcodeCommand("r.mp4", DEFAULT_EXPORT_SETTINGS, "/in/r.mp4", "/out/r.mp4");
    expect(video?.args).toContain("libx264");
    // The reel's ethereal track is kept: audio re-encoded to AAC, not stripped.
    expect(video?.args).not.toContain("-an");
    expect(video?.args).toEqual(expect.arrayContaining(["-c:a", "aac"]));
    // x264 alone takes -preset; libvpx-vp9 would silently drop it.
    expect(video?.args).toContain("-preset");
  });

  it("packs vp9 off -deadline, not the x264-only -preset", () => {
    const vp9 = transcodeCommand(
      "r.mp4",
      { version: 1, video: { codec: "vp9", crf: 30, maxHeight: 540 } },
      "/in/r.mp4",
      "/out/r.webm",
    );
    expect(vp9?.tool).toBe("ffmpeg");
    expect(vp9?.args).toContain("libvpx-vp9");
    expect(vp9?.args).toEqual(expect.arrayContaining(["-deadline", "good"]));
    expect(vp9?.args).not.toContain("-preset");
  });

  it("packs avif via SVT-AV1 with an explicit pixel format, no still-picture flag", () => {
    const avif = transcodeCommand(
      "p.png",
      { version: 1, image: { codec: "avif", quality: 50 } },
      "/in/p.png",
      "/out/p.avif",
    );
    expect(avif?.tool).toBe("ffmpeg");
    expect(avif?.args).toContain("libsvtav1");
    expect(avif?.args).toEqual(expect.arrayContaining(["-pix_fmt", "yuv420p"]));
    expect(avif?.args).not.toContain("libaom-av1");
    expect(avif?.args).not.toContain("-still-picture");
  });

  it("returns null for pass-through files", () => {
    expect(transcodeCommand("notes.md", DEFAULT_EXPORT_SETTINGS, "/a", "/b")).toBeNull();
    expect(transcodeCommand("p.png", { version: 1 }, "/a", "/b")).toBeNull();
  });
});

describe("cacheKey", () => {
  it("changes with content and with settings, and is stable otherwise", () => {
    const bytes = Buffer.from("master");
    const a = cacheKey(bytes, { codec: "webp", quality: 80 });
    expect(cacheKey(Buffer.from("master"), { codec: "webp", quality: 80 })).toBe(a);
    expect(cacheKey(Buffer.from("other"), { codec: "webp", quality: 80 })).not.toBe(a);
    expect(cacheKey(bytes, { codec: "webp", quality: 70 })).not.toBe(a);
  });
});

describe("ensurePacked", () => {
  it("spawns once, caches, and reports both weights", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "transcode-"));
    const master = path.join(dir, "plate.png");
    await writeFile(master, Buffer.alloc(1000, 7));
    let spawns = 0;
    const runner = async (_tool: string, args: string[]) => {
      spawns += 1;
      await writeFile(args[args.length - 1], Buffer.alloc(80, 1));
      return { ok: true, stderr: "" };
    };
    const first = await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner });
    const second = await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner });
    expect(first).toMatchObject({ masterBytes: 1000, packedBytes: 80, packedFileName: "plate.webp" });
    expect(second).toEqual(first);
    expect(spawns).toBe(1);
  });

  it("survives concurrent cold-cache runs without tearing the slot", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "transcode-"));
    const master = path.join(dir, "plate.png");
    await writeFile(master, Buffer.alloc(1000, 7));
    // Each run writes its own temp path (the command's last arg), so simultaneous
    // writers never interleave into the final slot.
    const runner = async (_tool: string, args: string[]) => {
      await writeFile(args[args.length - 1], Buffer.alloc(80, 1));
      return { ok: true, stderr: "" };
    };
    const [a, b] = await Promise.all([
      ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner }),
      ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner }),
    ]);
    expect(a).toMatchObject({ masterBytes: 1000, packedBytes: 80, packedFileName: "plate.webp" });
    expect(b).toEqual(a);
    // No stray temp files left behind in the cache dir.
    const { readdir } = await import("node:fs/promises");
    const leftovers = (await readdir(dir)).filter((name) => name.includes(".tmp-"));
    expect(leftovers).toEqual([]);
  });

  it("passes through unpacked kinds and surfaces tool failures", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "transcode-"));
    const master = path.join(dir, "notes.md");
    await writeFile(master, Buffer.alloc(10));
    const failing = async () => ({ ok: false, stderr: "boom\nreal reason" });
    expect(await ensurePacked(master, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner: failing })).toMatchObject({
      packedBytes: 10,
      masterBytes: 10,
    });
    const image = path.join(dir, "p.png");
    await writeFile(image, Buffer.alloc(10));
    expect(await ensurePacked(image, DEFAULT_EXPORT_SETTINGS, { cacheDir: dir, runner: failing })).toMatchObject({
      error: expect.stringContaining("real reason"),
    });
  });
});

describe("toolsAvailable", () => {
  it("requires both tools", async () => {
    expect(await toolsAvailable(async () => ({ ok: true, stderr: "" }))).toBe(true);
    expect(await toolsAvailable(async (tool) => ({ ok: tool === "ffmpeg", stderr: "" }))).toBe(false);
  });
});
