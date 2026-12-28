/** The fences that bind one detail file to the installed catalogue index. */

import type {
  CatalogueReadModel,
  CatalogueRecord,
  EntryDetailV6,
} from "@mokly/model";

/** One requested detail: a current path, or a removed record's identity. */
export interface DetailRequest {
  path: string;
  snapshotId?: string;
}

/** The file that serves an entry. Current variants use their family's path. */
export function entryDetailRequest(
  entry: { path: string; variantOf?: string },
  current: boolean,
  snapshotId?: string,
): DetailRequest {
  const path = current ? (entry.variantOf ?? entry.path) : entry.path;
  return {
    path,
    ...(snapshotId === undefined ? {} : { snapshotId }),
  };
}

/** The outcome of binding one detail to the installed index. */
export type DetailFence =
  | { kind: "accepted"; detail: EntryDetailV6 }
  | { kind: "revision"; detail: EntryDetailV6 }
  | { kind: "deployment" }
  | { kind: "rejected" };

/** The stable key of one requested detail. */
export function detailKey(request: DetailRequest): string {
  return request.snapshotId === undefined
    ? `current:${request.path}`
    : `removed:${request.snapshotId}:${request.path}`;
}

/**
 * The identity of the file that the index names for a request, or none when it
 * names no file. A historical file also belongs to its comparison.
 */
export function detailFileId(
  index: CatalogueReadModel,
  request: DetailRequest,
): string | undefined {
  if (request.snapshotId === undefined) {
    const entry = currentEntry(index, request.path);
    return entry && "detailId" in entry ? entry.detailId : undefined;
  }
  const record = removedRecord(index, request);
  return record && `${index.comparisonUrl}:${record.entry.detailId}`;
}

/**
 * Bind a detail to its index record without checking its other content.
 * A current family file must match the index revision, then its parent
 * record's detail id, then the index identity, then that record's path and
 * kind. A revision mismatch runs first so a newer detail can refetch its own
 * index. A historical file must carry no revision and match the index
 * identity and its removed record's path, snapshot id, detail id, and kind.
 */
export function fenceDetail(
  index: CatalogueReadModel,
  request: DetailRequest,
  detail: EntryDetailV6,
): DetailFence {
  if (request.snapshotId === undefined) {
    if (!("revision" in detail) || detail.revision !== index.revision)
      return { kind: "revision", detail };
    const entry = currentEntry(index, request.path);
    if (!entry) return { kind: "rejected" };
    if (detail.detailId !== detailFileId(index, request))
      return { kind: "deployment" };
    if (!sameIdentity(detail.identity, index.identity))
      return { kind: "rejected" };
    return matchesEntry(entry, detail)
      ? { kind: "accepted", detail }
      : { kind: "rejected" };
  }
  if (!sameIdentity(detail.identity, index.identity))
    return { kind: "rejected" };
  const record = removedRecord(index, request);
  if (
    !record ||
    "revision" in detail ||
    detail.snapshotId !== request.snapshotId ||
    detail.detailId !== record.entry.detailId ||
    !matchesEntry(record.entry, detail)
  )
    return { kind: "rejected" };
  return { kind: "accepted", detail };
}

/** The current entry a path names in the installed index. */
export function currentEntry(
  index: CatalogueReadModel,
  path: string,
): CatalogueRecord | undefined {
  return [
    ...index.screens,
    ...index.components,
    ...index.pages,
    ...index.documents,
    ...index.useCases,
  ].find((entry) => entry.path === path);
}

/** The removed record that a historical request names in the index. */
function removedRecord(index: CatalogueReadModel, request: DetailRequest) {
  return index.removedEntries.find(
    ({ entry, snapshotId }) =>
      entry.path === request.path && snapshotId === request.snapshotId,
  );
}

/** Compare only identity fields that this format defines. */
function sameIdentity(
  left: CatalogueReadModel["identity"],
  right: CatalogueReadModel["identity"],
): boolean {
  return left.id === right.id && left.title === right.title;
}

function matchesEntry(
  entry: Pick<CatalogueRecord, "path" | "kind">,
  detail: EntryDetailV6,
): boolean {
  return detail.path === entry.path && detail.kind === entry.kind;
}
