import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportPanel } from "./ExportPanel";

const clientMocks = vi.hoisted(() => ({
  fetchExportStatus: vi.fn(),
  saveExportSettings: vi.fn(),
  requestTranscode: vi.fn(),
  runExport: vi.fn(),
}));

vi.mock("../persistence/exportClient", () => clientMocks);

describe("ExportPanel", () => {
  beforeEach(() => {
    clientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: true,
      settings: null,
    });
    clientMocks.requestTranscode.mockResolvedValue({ toolsAvailable: true, items: [] });
    clientMocks.saveExportSettings.mockResolvedValue(true);
    clientMocks.runExport.mockResolvedValue({
      artifactPath: "dist/deck.tar",
      artifactBytes: 123456,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("renders one row per transcoded item, weights or the error tail", async () => {
    clientMocks.requestTranscode.mockResolvedValue({
      toolsAvailable: true,
      items: [
        { file: "poster.png", kind: "image", masterBytes: 2048, packedBytes: 1024, packedFileName: "poster.webp" },
        { file: "score.mp3", kind: "audio", masterBytes: 1_500_000, packedBytes: 500_000 },
        { file: "reel.mp4", kind: "video", masterBytes: 0, error: "ffprobe failed" },
      ],
    });

    render(<ExportPanel deckId="fixture" onDismiss={() => {}} />);

    const dialog = await screen.findByRole("dialog", { name: "Export deck" });

    await waitFor(() => expect(dialog).toHaveTextContent("poster.png"));
    expect(dialog).toHaveTextContent("2.0 KB");
    expect(dialog).toHaveTextContent("1.0 KB");
    expect(dialog).toHaveTextContent("score.mp3");
    expect(dialog).toHaveTextContent("reel.mp4");
    expect(dialog).toHaveTextContent("ffprobe failed");
    // Gross totals across the two weighed items plus the errored master.
    expect(dialog).toHaveTextContent("master");
    expect(dialog).toHaveTextContent("packed");
    expect(dialog).toHaveTextContent("inlined ≈");
  });

  it("lists master weights and reports missing bench tools, Export disabled", async () => {
    clientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: false,
      settings: null,
    });
    // A toolless bench fails each spawn, so items carry an error yet still bring
    // master weights — the BOM must list masters, not the ENOENT noise.
    clientMocks.requestTranscode.mockResolvedValue({
      toolsAvailable: false,
      items: [
        { file: "poster.png", kind: "image", masterBytes: 2048, error: "spawn cwebp ENOENT" },
        { file: "reel.mp4", kind: "video", masterBytes: 1_500_000, error: "spawn ffmpeg ENOENT" },
      ],
    });

    render(<ExportPanel deckId="fixture" onDismiss={() => {}} />);

    const dialog = await screen.findByRole("dialog", { name: "Export deck" });
    await waitFor(() => expect(dialog).toHaveTextContent("poster.png"));
    // Master weights render alongside the unavailable line.
    expect(dialog).toHaveTextContent("2.0 KB");
    expect(dialog).toHaveTextContent("reel.mp4");
    expect(dialog).toHaveTextContent("1.4 MB");
    expect(dialog).toHaveTextContent("bench tools unavailable (ffmpeg, cwebp)");
    // The per-file ENOENT noise is suppressed in favour of the single note.
    expect(dialog).not.toHaveTextContent("ENOENT");
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled();
  });

  it("saves immediately and requests a transcode after the debounce", async () => {
    vi.useFakeTimers();
    clientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: false,
      settings: null,
    });

    render(<ExportPanel deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

    // The mount probe already fired one transcode; isolate the debounced one.
    clientMocks.requestTranscode.mockClear();

    fireEvent.change(screen.getByLabelText("Image quality"), { target: { value: "90" } });

    expect(clientMocks.saveExportSettings).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({ image: expect.objectContaining({ quality: 90 }) }),
    );
    expect(clientMocks.requestTranscode).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(clientMocks.requestTranscode).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({ image: expect.objectContaining({ quality: 90 }) }),
    );
  });

  it("does not save when a numeric field is cleared, and saves once on a valid value", async () => {
    clientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: false,
      settings: null,
    });

    render(<ExportPanel deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

    const quality = await screen.findByLabelText("Image quality");

    // Clearing the field is a transient empty draft — no clamp-to-min write.
    fireEvent.change(quality, { target: { value: "" } });
    expect(clientMocks.saveExportSettings).not.toHaveBeenCalled();
    expect(quality).toHaveValue(null);

    // A valid value commits exactly once, with that value (not the minimum).
    fireEvent.change(quality, { target: { value: "42" } });
    expect(clientMocks.saveExportSettings).toHaveBeenCalledTimes(1);
    expect(clientMocks.saveExportSettings).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({ image: expect.objectContaining({ quality: 42 }) }),
    );
  });

  it("runs the export and shows the artifact path and weight", async () => {
    render(<ExportPanel deckId="fixture" onDismiss={() => {}} />);

    const exportButton = await screen.findByRole("button", { name: "Export" });
    await waitFor(() => expect(exportButton).toBeEnabled());

    fireEvent.click(exportButton);

    const result = await screen.findByText(/dist\/deck\.tar/);
    expect(result).toHaveTextContent("dist/deck.tar");
    expect(result).toHaveTextContent("120.6 KB");
  });
});
