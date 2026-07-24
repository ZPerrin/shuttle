import { useEffect, useState } from "react";
import { DEFAULT_EXPORT_SETTINGS } from "../../../webapp/src/persistence/exportSidecar";
import type { CargoItem } from "./cargo";
import {
  bakedExport,
  fetchExportStatus,
  requestTranscode,
  type TranscodeItem,
} from "./exportService";
import { useCargoWeights } from "./useCargoWeights";

export type PackedEntry = { masterBytes?: number; packedBytes?: number };

/**
 * Weigh a slide's cargo as master → packed, keyed by cargo id, correct in both
 * worlds:
 *
 * - In an exported artifact (bakedExport() non-null) the master weight comes
 *   from the bake (keyed by master file name, which equals CargoItem.file) and
 *   the packed weight is the shipped bytes measured through fetch — the build
 *   already swapped masters for packed bytes.
 * - In dev the URLs serve masters, so the shipped measurement is the master
 *   weight; the packed weight comes from a one-shot transcode on the bench.
 *   When the export service is offline the packed weight simply stays
 *   undefined.
 *
 * fetch is guarded so jsdom stays quiet, and the hook leaves no timers running.
 */
export function usePackedReadout(items: CargoItem[]): Record<string, PackedEntry> {
  const measured = useCargoWeights(items);
  const baked = bakedExport();
  const [reportItems, setReportItems] = useState<TranscodeItem[] | null>(null);

  useEffect(() => {
    if (baked) {
      return;
    }
    if (typeof fetch !== "function") {
      return;
    }
    let cancelled = false;
    void fetchExportStatus("freight").then((status) => {
      if (cancelled || !status.available) {
        return;
      }
      void requestTranscode("freight", status.settings ?? DEFAULT_EXPORT_SETTINGS).then(
        (report) => {
          if (!cancelled) {
            setReportItems(report?.items ?? null);
          }
        },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [baked]);

  const readout: Record<string, PackedEntry> = {};
  for (const item of items) {
    if (baked) {
      readout[item.id] = {
        masterBytes: baked.masterBytes[item.file],
        packedBytes: measured[item.id],
      };
    } else if (reportItems) {
      const match = reportItems.find((reported) => reported.file === item.file);
      readout[item.id] = {
        masterBytes: match?.masterBytes ?? measured[item.id],
        packedBytes: match?.packedBytes,
      };
    } else {
      readout[item.id] = { masterBytes: measured[item.id], packedBytes: undefined };
    }
  }
  return readout;
}
