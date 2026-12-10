/** Accepted detail files and lookup of their decoded members. */

import type { EntryDetail, EntryDetailV5 } from "@mokly/model";

import {
  detailKey,
  entryDetailRequest,
  type DetailRequest,
} from "./detail_fences.js";
import { decodeEntryDetail } from "./detail_reader.js";

/** One file's decoded members, indexed by entry path. */
export interface HeldDetailFile {
  request: DetailRequest;
  detailId: string;
  revision?: number;
  entries: ReadonlyMap<string, EntryDetail>;
}

/** Accepted files by the key of their request. */
export type HeldDetails = ReadonlyMap<string, HeldDetailFile>;

/** Decode an accepted file once, before the store publishes it. */
export function holdDetail(
  request: DetailRequest,
  file: EntryDetailV5,
): HeldDetailFile {
  return {
    request,
    detailId: file.detailId,
    ...("revision" in file ? { revision: file.revision } : {}),
    entries: new Map(
      decodeEntryDetail(file).map((detail) => [detail.entry.path, detail]),
    ),
  };
}

/** Find the decoded member of the file that serves this entry. */
export function heldEntryDetail(
  details: HeldDetails,
  entry: { path: string; variantOf?: string },
  snapshotId?: string,
): EntryDetail | undefined {
  const request = entryDetailRequest(
    entry,
    snapshotId === undefined,
    snapshotId,
  );
  return details.get(detailKey(request))?.entries.get(entry.path);
}
