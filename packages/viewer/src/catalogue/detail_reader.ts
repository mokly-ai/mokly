/** The entry detail version gate and readers. */

import type { EntryDetailV5, EntryDetailVersion } from "@mokly/model";

import { record } from "../components/data.js";

import type { FetchedJson } from "./sources.js";
import { MoklyVersionError } from "./version_error.js";

/** The only entry detail number this viewer reads. */
export const ENTRY_DETAIL_VERSION: EntryDetailVersion = 5;

/** The receiver checks content. Delivery fences bind this copy to its index. */
export function readEntryDetail(value: unknown): EntryDetailV5 {
  return structuredClone(checkEntryDetail(value));
}

/** Adopt the parsed detail. The caller must hold the only reference to it. */
export function adoptFetchedEntryDetail(value: FetchedJson): EntryDetailV5 {
  return checkEntryDetail(value);
}

function checkEntryDetail(value: unknown): EntryDetailV5 {
  const version = record(value) ? value.schemaVersion : undefined;
  if (version !== ENTRY_DETAIL_VERSION)
    throw new MoklyVersionError("detail", version, ENTRY_DETAIL_VERSION);
  return value as EntryDetailV5;
}
