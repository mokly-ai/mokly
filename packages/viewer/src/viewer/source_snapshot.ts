import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";

import {
  currentEntry,
  entryDetailRequest,
  fenceDetail,
} from "../catalogue/detail_fences.js";
import { heldEntryDetail, holdDetail } from "../catalogue/held_details.js";
import type { ViewerSourceSnapshot } from "../host/source_change.js";
import type { ViewerEvents } from "../host/types.js";
import { useInstalledCatalogue } from "../shell/data_context.js";

import type { ViewerSource } from "./shown_source.js";

/** Publish the stage's installed index and stop picks before it changes. */
export function useSourceSnapshot(
  source: ViewerSource | undefined,
  callbacks: RefObject<ViewerEvents>,
  endPick: () => void,
): void {
  const data = useInstalledCatalogue();
  const index = data?.index;
  const reader = useMemo(() => {
    if (!source || !index) return undefined;
    const held = { details: data?.details };
    const snapshot: ViewerSourceSnapshot = {
      index,
      source: source.identity.sourceKey,
      tag: source.identity.tag,
      async readDetail(
        path,
        snapshotId,
        signal = new AbortController().signal,
      ) {
        signal.throwIfAborted();
        const entry =
          snapshotId === undefined
            ? currentEntry(index, path)
            : index.removedEntries.find(
                (record) =>
                  record.entry.path === path &&
                  record.snapshotId === snapshotId,
              )?.entry;
        if (!entry) return undefined;
        const ready =
          held.details && heldEntryDetail(held.details, entry, snapshotId);
        if (ready) return ready;
        const request = entryDetailRequest(
          entry,
          snapshotId === undefined,
          snapshotId,
        );
        const detail = await source.data.loadDetail(request, index, signal);
        signal.throwIfAborted();
        const fenced = fenceDetail(index, request, detail);
        if (fenced.kind !== "accepted") return undefined;
        return holdDetail(request, fenced.detail).entries.get(path);
      },
    };
    return { snapshot, held };
  }, [source, index]);
  const published = useRef<ViewerSourceSnapshot>(undefined);
  useLayoutEffect(() => {
    if (!reader || !data) return;
    reader.held.details = data.details;
    if (published.current === reader.snapshot) return;
    if (published.current) endPick();
    published.current = reader.snapshot;
    callbacks.current.onSourceChange?.({
      kind: "installed",
      snapshot: reader.snapshot,
    });
  }, [callbacks, data?.details, endPick, reader]);
}
