/** Read the wire detail and expand its record table for shell consumers. */

import type {
  DetailFileView,
  DetailRecords,
  DetailView,
  EntryDetail,
  EntryDetailV5,
  EntryDetailVersion,
} from "@mokly/model";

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

/** Expand the members in file order, with each view's records in its own order. */
export function decodeEntryDetail(value: EntryDetailV5): EntryDetail[] {
  const file = checkEntryDetail(value);
  const { schemaVersion, identity, detailId, kind, records } = file;
  const { propSchema, controls, controlOrder, usedBy, affected } = file;
  const schema = {
    ...(propSchema === undefined ? {} : { propSchema }),
    ...(controls === undefined ? {} : { controls }),
    ...(controlOrder === undefined ? {} : { controlOrder }),
  };
  const lists = {
    ...(usedBy === undefined ? {} : { usedBy }),
    ...(affected === undefined ? {} : { affected }),
  };
  return file.entries.map((member, at) => {
    const {
      path,
      details,
      reasons,
      before,
      views,
      props,
      documentKey,
      documentKeys,
      resourceEvidence,
      workspace,
    } = member;
    const ownsHead = kind === "screen" || (kind === "component" && at === 0);
    return {
      schemaVersion,
      identity,
      detailId,
      ...("revision" in file ? { revision: file.revision } : {}),
      entry: {
        kind,
        path,
        ...("snapshotId" in file ? { snapshotId: file.snapshotId } : {}),
      },
      details,
      ...(reasons === undefined ? {} : { reasons }),
      ...(before === undefined ? {} : { before }),
      views: views.map((view) => decodeView(view, records)),
      ...(props === undefined ? {} : { props }),
      ...(ownsHead ? schema : {}),
      ...(documentKey === undefined ? {} : { documentKey }),
      ...(documentKeys === undefined ? {} : { documentKeys }),
      ...(resourceEvidence === undefined ? {} : { resourceEvidence }),
      ...(workspace === undefined
        ? {}
        : {
            workspace: {
              comparisonEligible: workspace.comparisonEligible,
              relatedComponents: workspace.relatedComponents,
              inputChanges: workspace.inputChanges,
              ...(ownsHead ? lists : {}),
            },
          }),
    };
  });
}

function decodeView(view: DetailFileView, records: DetailRecords): DetailView {
  const {
    viewport,
    colorScheme,
    documentKey,
    usage,
    state,
    ignoredIds,
    resourceEvidence,
    sameDocument,
  } = view;
  return {
    viewport,
    colorScheme,
    documentKey,
    usage:
      usage.status === "ready"
        ? {
            status: "ready",
            instances: lookup(records.instances, usage.instances),
            slots: lookup(records.slots, usage.slots),
            ranges: lookup(records.ranges, usage.ranges),
          }
        : { status: usage.status },
    ...(state === undefined ? {} : { state }),
    ...(ignoredIds === undefined ? {} : { ignoredIds }),
    ...(resourceEvidence === undefined ? {} : { resourceEvidence }),
    ...(sameDocument === undefined ? {} : { sameDocument }),
  };
}

/** A table position that the file cannot decode. */
export class DetailPositionError extends Error {}

function lookup<T>(table: readonly T[], positions: readonly number[]): T[] {
  return positions.map((position) => recordAt(table, position));
}

function recordAt<T>(table: readonly T[], position: unknown): T {
  const index = typeof position === "string" ? Number(position) : position;
  if (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < table.length &&
    (typeof position !== "string" || String(index) === position)
  ) {
    const value = table[index];
    if (value !== undefined) return value;
  }
  const reference =
    typeof position === "number" || typeof position === "string"
      ? position
      : typeof position;
  throw new DetailPositionError(
    `Missing detail record at position ${reference}`,
  );
}
