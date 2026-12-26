import { api, correlationHeader, expectBody } from "../api/client";
import type { HistoryEntry } from "../api/types";

import type { PublicationRef } from "./publications";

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
): Promise<HistoryEntry[]> {
  const page = await expectBody((id) =>
    api.GET("/v1/projects/{projectId}/history", {
      params: {
        path: { projectId },
        query: { ...referenceQuery(ref), ...(commit ? { commit } : {}) },
      },
      headers: correlationHeader(id),
    }),
  );
  return page.items;
}

/** The commit on the stage, which History always lists. */
export interface ShownCommit {
  /** The full SHA of the commit on the stage. */
  commit?: string;
  /** The stored render on the stage, which names one upload of the commit. */
  publicationId?: string;
}

/** History's page, and the row of the commit on the stage when the page lacks it. */
export interface HistoryPage {
  items: HistoryEntry[];
  /** The row of the commit on the stage, read on its own: History lists it first. */
  pinned?: HistoryEntry;
}

/**
 * The row of the commit on the stage, read through the commit filter: the
 * upload on the stage when the commit has several, else its first row. The
 * page still answers when this read fails, so History draws its page alone.
 */
async function readPinned(
  projectId: string,
  ref: PublicationRef,
  shown: ShownCommit & { commit: string },
): Promise<HistoryEntry | undefined> {
  try {
    const rows = await listHistory(projectId, ref, shown.commit);
    return (
      rows.find((row) => row.publicationId === shown.publicationId) ?? rows[0]
    );
  } catch {
    return undefined;
  }
}

/**
 * History's one page, newest first, and the commit on the stage. An old link
 * can open a commit older than every row of the page; then that commit's row
 * is read on its own, so History always lists what the stage shows.
 */
export async function readHistory(
  projectId: string,
  ref: PublicationRef | undefined,
  shown: ShownCommit,
): Promise<HistoryPage> {
  if (!ref) return { items: [] };
  const items = await listHistory(projectId, ref);
  const { commit } = shown;
  if (commit === undefined || items.some((row) => row.sha === commit))
    return { items };
  const pinned = await readPinned(projectId, ref, { ...shown, commit });
  return pinned === undefined ? { items } : { items, pinned };
}
