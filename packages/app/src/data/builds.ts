import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
} from "../api/client";
import type { Build, BuildLog, HistoryEntry, Publication } from "../api/types";

import { getPublication } from "./publications";
import type { PublicationRef } from "./publications";

/**
 * How many chunks one log window asks for: the API's maximum. A window that
 * comes back with this many may have more behind it, so the reader asks again.
 */
export const logWindowLimit = 100;

/** The query one reference narrows a history read to. */
function referenceQuery(ref: PublicationRef): {
  branch?: string;
  pullRequest?: number;
} {
  return ref.kind === "branch"
    ? { branch: ref.name }
    : { pullRequest: ref.number };
}

/** One page of commits or uploads of a reference, newest first. */
async function listHistory(
  projectId: string,
  ref: PublicationRef,
): Promise<HistoryEntry[]> {
  const page = await expectBody((id) =>
    api.GET("/v1/projects/{projectId}/history", {
      params: { path: { projectId }, query: referenceQuery(ref) },
      headers: correlationHeader(id),
    }),
  );
  return page.items;
}

/** The entry the stage shows, which History always lists. */
export interface ShownEntry {
  /** The publication the stage shows, or the one a build page published. */
  publicationId?: string;
  /** The build the stage shows, before it has a publication. */
  buildId?: string;
}

/** The stage's entry from its own read, when History's page does not name it. */
export type HistoryPin =
  | { kind: "publication"; publication: Publication }
  | { kind: "build"; build: Build };

/** History's page, and the entry the stage shows when the page lacks it. */
export interface HistoryPage {
  items: HistoryEntry[];
  /** The entry the stage shows, read on its own: History lists it first. */
  pinned?: HistoryPin;
}

/** Whether History's page holds the entry the stage shows. */
function holds(items: HistoryEntry[], shown: ShownEntry): boolean {
  return items.some(({ publicationId, failedBuildId }) =>
    shown.publicationId === undefined
      ? failedBuildId === shown.buildId
      : publicationId === shown.publicationId,
  );
}

/**
 * The entry the stage shows, read on its own. A published build is listed as
 * its publication, so a build that has published has no row of its own. The
 * page still answers when this read fails: the pill and the stage already
 * name the entry, so History draws its page without the pinned row.
 */
async function readShown(
  projectId: string,
  shown: ShownEntry,
): Promise<HistoryPin | undefined> {
  try {
    if (shown.publicationId !== undefined)
      return {
        kind: "publication",
        publication: await getPublication(projectId, shown.publicationId),
      };
    if (shown.buildId === undefined) return undefined;
    const build = await getBuild(projectId, shown.buildId);
    return build.state === "published" ? undefined : { kind: "build", build };
  } catch {
    return undefined;
  }
}

/**
 * History's one page, newest first, and the entry the stage shows. An old
 * link can open a publication older than every entry of the page; then that
 * entry is read on its own, so History always lists what the stage shows.
 */
export async function readHistory(
  projectId: string,
  ref: PublicationRef | undefined,
  shown: ShownEntry,
): Promise<HistoryPage> {
  const items = ref ? await listHistory(projectId, ref) : [];
  if (holds(items, shown)) return { items };
  const pinned = await readShown(projectId, shown);
  return pinned === undefined ? { items } : { items, pinned };
}

/** One build of the project; a build the reader may not see is `not-found`. */
export function getBuild(projectId: string, buildId: string): Promise<Build> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/builds/{buildId}", {
      params: { path: { projectId, buildId } },
      headers: correlationHeader(id),
    }),
  );
}

/** The build's retained log after one sequence, in order. */
export function listBuildLog(
  projectId: string,
  buildId: string,
  after: number,
): Promise<BuildLog> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/builds/{buildId}/log", {
      params: {
        path: { projectId, buildId },
        query: { after, limit: logWindowLimit },
      },
      headers: correlationHeader(id),
    }),
  );
}

/** Publish the current head of one branch or pull request. */
export function requestBuild(
  projectId: string,
  ref: PublicationRef,
): Promise<Build> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/builds", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body:
        ref.kind === "branch"
          ? { branch: ref.name }
          : { pullRequest: ref.number },
    }),
  );
}

/** Cancel a queued or running build; a finished build comes back unchanged. */
export function cancelBuild(
  projectId: string,
  buildId: string,
): Promise<Build> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/builds/{buildId}/cancel", {
      params: { path: { projectId, buildId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  );
}
