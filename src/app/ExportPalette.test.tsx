import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExportPalette } from "./ExportPalette";
import { NoticeLayer } from "./notices";

const clientMocks = vi.hoisted(() => ({
  fetchExportStatus: vi.fn(),
  saveExportSettings: vi.fn(),
  requestTranscode: vi.fn(),
  runExport: vi.fn(),
}));

vi.mock("../persistence/exportClient", () => clientMocks);

describe("ExportPalette", () => {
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

  it("renders one row per transcoded item, weights or the error tail, with shipped totals", async () => {
    clientMocks.requestTranscode.mockResolvedValue({
      toolsAvailable: true,
      items: [
        { file: "poster.png", kind: "image", masterBytes: 2048, packedBytes: 1024, packedFileName: "poster.webp" },
        { file: "score.mp3", kind: "audio", masterBytes: 1_500_000, packedBytes: 500_000 },
        { file: "reel.mp4", kind: "video", masterBytes: 0, error: "ffprobe failed" },
      ],
    });

    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);

    // Export now renders as in-drawer content (the shelf panel is the dialog);
    // scope assertions to the palette container.
    const dialog = document.querySelector(".export-palette") as HTMLElement;

    await waitFor(() => expect(dialog).toHaveTextContent("poster.png"));
    expect(dialog).toHaveTextContent("2.0 KB");
    expect(dialog).toHaveTextContent("1.0 KB");
    expect(dialog).toHaveTextContent("score.mp3");
    expect(dialog).toHaveTextContent("reel.mp4");
    expect(dialog).toHaveTextContent("ffprobe failed");
    // The renamed totals: master, compressed, and the base64 shipped figure.
    expect(dialog).toHaveTextContent("master");
    expect(dialog).toHaveTextContent("compressed");
    expect(dialog).toHaveTextContent("shipped ≈");
  });

  it("scrolls the file list within itself beyond five rows", async () => {
    clientMocks.requestTranscode.mockResolvedValue({
      toolsAvailable: true,
      items: Array.from({ length: 7 }, (_unused, index) => ({
        file: `asset-${index}.png`,
        kind: "image" as const,
        masterBytes: 2048,
        packedBytes: 1024,
      })),
    });

    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);

    await screen.findByText(/asset-0\.png/);
    // The rows live in the fixed-height, self-scrolling container.
    const rows = document.querySelector(".export-palette-rows");
    expect(rows).not.toBeNull();
    expect(rows?.querySelectorAll(".export-palette-row")).toHaveLength(7);
  });

  it("lists master weights and reports missing bench tools, Export disabled", async () => {
    clientMocks.fetchExportStatus.mockResolvedValue({
      available: true,
      toolsAvailable: false,
      settings: null,
    });
    clientMocks.requestTranscode.mockResolvedValue({
      toolsAvailable: false,
      items: [
        { file: "poster.png", kind: "image", masterBytes: 2048, error: "spawn cwebp ENOENT" },
        { file: "reel.mp4", kind: "video", masterBytes: 1_500_000, error: "spawn ffmpeg ENOENT" },
      ],
    });

    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);

    // Export now renders as in-drawer content (the shelf panel is the dialog);
    // scope assertions to the palette container.
    const dialog = document.querySelector(".export-palette") as HTMLElement;
    await waitFor(() => expect(dialog).toHaveTextContent("poster.png"));
    expect(dialog).toHaveTextContent("2.0 KB");
    expect(dialog).toHaveTextContent("reel.mp4");
    expect(dialog).toHaveTextContent("1.4 MB");
    expect(dialog).toHaveTextContent("bench tools unavailable (ffmpeg, cwebp)");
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

    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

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

    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

    const quality = await screen.findByLabelText("Image quality");

    fireEvent.change(quality, { target: { value: "" } });
    expect(clientMocks.saveExportSettings).not.toHaveBeenCalled();
    expect(quality).toHaveValue(null);

    fireEvent.change(quality, { target: { value: "42" } });
    expect(clientMocks.saveExportSettings).toHaveBeenCalledTimes(1);
    expect(clientMocks.saveExportSettings).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({ image: expect.objectContaining({ quality: 42 }) }),
    );
  });

  it("omits an unchecked kind from the saved settings and disables its controls", async () => {
    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

    const videoToggle = screen.getByLabelText("compress video");
    expect(videoToggle).toBeChecked();

    fireEvent.click(videoToggle);

    // Video drops out of the payload; image and audio remain (pass-through kind).
    expect(clientMocks.saveExportSettings).toHaveBeenCalledWith(
      "fixture",
      expect.not.objectContaining({ video: expect.anything() }),
    );
    const payload = clientMocks.saveExportSettings.mock.calls.at(-1)?.[1];
    expect(payload).toHaveProperty("image");
    expect(payload).toHaveProperty("audio");
    expect(screen.getByLabelText("Video CRF")).toBeDisabled();

    // Re-checking restores the kind with its retained value.
    fireEvent.click(videoToggle);
    expect(clientMocks.saveExportSettings).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({ video: expect.objectContaining({ codec: "h264" }) }),
    );
    expect(screen.getByLabelText("Video CRF")).toBeEnabled();
  });

  it("type-selects a different deck and re-probes it", async () => {
    render(<ExportPalette deckId="fixture" onDismiss={() => {}} />);
    await act(async () => {});

    clientMocks.fetchExportStatus.mockClear();
    clientMocks.requestTranscode.mockClear();

    const deckInput = screen.getByLabelText("Select deck");
    fireEvent.focus(deckInput);
    fireEvent.change(deckInput, { target: { value: "freight" } });

    const listbox = screen.getByRole("listbox", { name: "Decks" });
    // The substring filter narrows the catalog to the matching deck.
    expect(within(listbox).getByRole("option", { name: "Freight" })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: "Clockwork" })).not.toBeInTheDocument();

    fireEvent.click(within(listbox).getByRole("option", { name: "Freight" }));

    // Switching decks re-probes status and transcode for the chosen deck.
    await waitFor(() =>
      expect(clientMocks.fetchExportStatus).toHaveBeenCalledWith("freight"),
    );
    await waitFor(() =>
      expect(clientMocks.requestTranscode).toHaveBeenCalledWith("freight", expect.anything()),
    );
  });

  it("posts an export-success notice instead of an inline result line", async () => {
    render(
      <>
        <ExportPalette deckId="fixture" onDismiss={() => {}} />
        <NoticeLayer />
      </>,
    );

    const exportButton = await screen.findByRole("button", { name: "Export" });
    await waitFor(() => expect(exportButton).toBeEnabled());

    fireEvent.click(exportButton);

    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("Exported dist/deck.tar · 120.6 KB");
  });
});
