/** The fences that bind one detail file to the installed catalogue index. */

import type {
  CatalogueReadModel,
  CatalogueRecord,
  EntryDetailV5,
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
  | { kind: "accepted"; detail: EntryDetailV5 }
  | { kind: "revision"; detail: EntryDetailV5 }
  | { kind: "deployment" }
  | { kind: "rejected" };

/** The stable key of one requested detail. */
export function detailKey(request: DetailRequest): string {
  return request.snapshotId === undefined
    ? `current:${request.path}`
    : `removed:${request.snapshotId}:${request.path}`;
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
  detail: EntryDetailV5,
): DetailFence {
  if (request.snapshotId === undefined) {
    if (!("revision" in detail) || detail.revision !== index.revision)
      return { kind: "revision", detail };
    const entry = currentEntry(index, request.path);
    if (!entry) return { kind: "rejected" };
    const detailId = "detailId" in entry ? entry.detailId : undefined;
    if (detail.detailId !== detailId) return { kind: "deployment" };
    if (!sameIdentity(detail.identity, index.identity))
      return { kind: "rejected" };
    return matchesEntry(entry, detail)
      ? { kind: "accepted", detail }
      : { kind: "rejected" };
  }
  if (!sameIdentity(detail.identity, index.identity))
    return { kind: "rejected" };
  const record = index.removedEntries.find(
    (candidate) =>
      candidate.entry.path === request.path &&
      candidate.snapshotId === request.snapshotId,
  );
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

/** Compare only identity fields that this format defines. */
function sameIdentity(
  left: CatalogueReadModel["identity"],
  right: CatalogueReadModel["identity"],
): boolean {
  return left.id === right.id && left.title === right.title;
}

function matchesEntry(
  entry: Pick<CatalogueRecord, "path" | "kind">,
  detail: EntryDetailV5,
): boolean {
  return detail.path === entry.path && detail.kind === entry.kind;
}
