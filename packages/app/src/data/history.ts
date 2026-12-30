import { api, correlationHeader, expectBody } from "../api/client";
import type { HistoryEntry } from "../api/types";

import { findRow } from "./publications";
import type { Page, PublicationRef } from "./publications";

/** The query one reference narrows a history read to. */
function referenceQuery(ref: PublicationRef): {
  branch?: string;
  pullRequest?: number;
} {
  return ref.kind === "branch"
    ? { branch: ref.name }
    : { pullRequest: ref.number };
}

/**
 * One page of the commits or uploads of a reference, newest first, or only
 * the rows of one commit.
 */
async function listHistory(
  projectId: string,
  ref: PublicationRef,
  commit?: string,
  cursor?: string,
): Promise<Page<HistoryEntry>> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/history", {
      params: {
        path: { projectId },
        query: {
          ...referenceQuery(ref),
          ...(commit ? { commit } : {}),
          cursor,
        },
      },
      headers: correlationHeader(id),
    }),
  );
}

/**
 * The publication that a row names: its upload, also a failed one, or the
 * newest render of a linked project's commit. An API older than `uploadId`
 * names a ready upload by its render, and a failed one not at all.
 */
export function rowPublication(row: HistoryEntry): string | null {
  return row.uploadId ?? row.publicationId;
}

/** The commit on the stage, which History always lists. */
export interface ShownCommit {
  /** The full SHA of the commit on the stage. */
  commit?: string;
  /** The stored render on the stage, which names one upload of the commit. */
  publicationId?: string;
}

/** History's page, and the row of what the stage shows when the page lacks it. */
export interface HistoryPage {
  items: HistoryEntry[];
  /** The row of what the stage shows, read on its own: History lists it first. */
  pinned?: HistoryEntry;
}

/**
 * The row to pin for the commit on the stage, read through the commit filter:
 * the upload on the stage, on whichever page of the commit's rows it is, else
 * the commit's first row unless the page already lists the commit, as `listed`
 * says. A linked project has one row for a commit, which names its newest
 * render, so an older render on the stage has no row of its own. The page still
 * answers when this read fails, so History draws its page alone.
 */
async function readPinned(
  projectId: string,
  ref: PublicationRef,
  shown: ShownCommit & { commit: string },
  listed: boolean,
): Promise<HistoryEntry | undefined> {
  const { commit, publicationId } = shown;
  let first: HistoryEntry | undefined;
  try {
    const own = await findRow(
      async (cursor) => {
        const page = await listHistory(projectId, ref, commit, cursor);
        first ??= page.items[0];
        return page;
      },
      (row) =>
        publicationId === undefined || rowPublication(row) === publicationId,
      Infinity,
    );
    return own ?? (listed ? undefined : first);
  } catch {
    return undefined;
  }
}

/**
 * History's one page, newest first, and what the stage shows. An old link can
 * open a commit older than every row of the page, or an upload whose commit
 * has only another upload there; then its row is read on its own, so History
 * always lists what the stage shows.
 */
export async function readHistory(
  projectId: string,
  ref: PublicationRef | undefined,
  shown: ShownCommit,
): Promise<HistoryPage> {
  if (!ref) return { items: [] };
  const { items } = await listHistory(projectId, ref);
  const { commit, publicationId } = shown;
  if (commit === undefined) return { items };
  const ofCommit = items.filter((row) => row.sha === commit);
  const listed = ofCommit.length > 0;
  if (
    listed &&
    (publicationId === undefined ||
      ofCommit.some((row) => rowPublication(row) === publicationId))
  )
    return { items };
  const pinned = await readPinned(projectId, ref, { ...shown, commit }, listed);
  return pinned === undefined ? { items } : { items, pinned };
}
