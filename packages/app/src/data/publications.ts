import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
} from "../api/client";
import type {
  AccessGrant,
  Branch,
  Publication,
  PullRequest,
  Screen,
} from "../api/types";

/** The ref a viewer entry names before a publication is resolved. */
export type PublicationRef =
  { kind: "branch"; name: string } | { kind: "pull-request"; number: number };

/**
 * One page of a cursor-paginated list, and the cursor that continues it.
 *
 * The cursor is the whole reason the envelope is returned rather than its
 * items: a caller handed only the items cannot tell a complete list from the
 * first fifty rows of one, and would show a reader a repository missing every
 * branch after the fiftieth without anything saying so.
 */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * How many rows one page carries when a read asks for no `limit`, which is the
 * OpenAPI `Limit` parameter's default.
 *
 * Exported because the cap's capacity is stated in terms of it — in the comment
 * below, in `docs/protocol/cloud/viewer.md` and in the browser test that plants past
 * the cap — and a number restated in four places is one that drifts in three.
 */
export const defaultPageSize = 50;

/**
 * How many pages of one viewer reference or Share screen list are read.
 *
 * The switcher shows every branch and pull request, so it follows the cursor
 * until the list is exhausted. The cap is what keeps a pathological repository
 * from being an unbounded read. Share follows the same bound: twenty pages is
 * `referencePageLimit` times `defaultPageSize` rows, which these reads request — the API's
 * maximum is a hundred. Recorded in `docs/protocol/cloud/viewer.md`.
 */
export const referencePageLimit = 20;

/**
 * Every row a bounded walk read, and whether the bound stopped it early.
 *
 * `truncated` is the reason this is not a bare array. A helper that bounds a
 * read must return the fact that it bounded it: a list that stopped at the cap
 * looks exactly like a complete one, and a reader who cannot find their branch
 * in a thousand rows has no way to learn whether it is missing or merely
 * elsewhere. It is the same rule `Page<T>` exists for, one level up.
 */
export interface PagedItems<T> {
  items: T[];
  truncated: boolean;
}

/** Read pages in API order, until the cursor ends or the caller's limit is met. */
async function* pages<T>(
  read: (cursor?: string) => Promise<Page<T>>,
  limit: number,
): AsyncGenerator<Page<T>> {
  let cursor: string | undefined;
  for (let asked = 0; asked < limit; asked += 1) {
    const page = await read(cursor);
    yield page;
    // A page that offers no cursor is the last one, whichever page it is.
    if (page.nextCursor === null) return;
    cursor = page.nextCursor;
  }
}

/**
 * Follow one list's cursor until it is exhausted or the page limit, the cap by
 * default, is reached, in the order the API returned the rows, saying which of
 * the two stopped it. A read that must see the whole list passes `Infinity`.
 *
 * The lists are live, so a row can move from a page already read to a later
 * one. `keyOf` names a row by a value that no two rows of the list share, and
 * a row read twice is kept once: its later copy, at the place of its first. So
 * the first branch read stays first, which a project address takes as the
 * default.
 */
export async function followKeyedPages<T>(
  read: (cursor?: string) => Promise<Page<T>>,
  keyOf: (row: T) => string | number,
  limit = referencePageLimit,
): Promise<PagedItems<T>> {
  const rows = new Map<string | number, T>();
  let truncated = false;
  for await (const page of pages(read, limit)) {
    for (const row of page.items) rows.set(keyOf(row), row);
    truncated = page.nextCursor !== null;
  }
  return { items: [...rows.values()], truncated };
}

/** `followKeyedPages` for a list whose rows carry their key as their `id`. */
export function followPages<T extends { id: string }>(
  read: (cursor?: string) => Promise<Page<T>>,
  limit = referencePageLimit,
): Promise<PagedItems<T>> {
  return followKeyedPages(read, (row) => row.id, limit);
}

/** One page of branches, the repository default first, then name ascending. */
export function listBranches(
  projectId: string,
  cursor?: string,
): Promise<Page<Branch>> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/branches", {
      params: { path: { projectId }, query: { cursor } },
      headers: correlationHeader(id),
    }),
  );
}

/** Every branch of the project, to the last page or to the cap. */
export function everyBranch(projectId: string): Promise<PagedItems<Branch>> {
  return followKeyedPages(
    (cursor) => listBranches(projectId, cursor),
    (branch) => branch.name,
  );
}

/** One page of pull requests of the bound repository, open and newest first. */
export function listPullRequests(
  projectId: string,
  cursor?: string,
): Promise<Page<PullRequest>> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/pull-requests", {
      params: { path: { projectId }, query: { cursor } },
      headers: correlationHeader(id),
    }),
  );
}

/** Every pull request of the bound repository, to the last page or to the cap. */
export function everyPullRequest(
  projectId: string,
): Promise<PagedItems<PullRequest>> {
  return followKeyedPages(
    (cursor) => listPullRequests(projectId, cursor),
    (pullRequest) => pullRequest.number,
  );
}

/** The page reads shared by alias resolution and the latest-publication poll. */
export interface ReferenceReads {
  listBranches: typeof listBranches;
  listPullRequests: typeof listPullRequests;
}

/**
 * Follow one list's cursor for the first row that `match` accepts, and stop
 * at the page that holds it, at the last page or at the page limit, the cap
 * by default. It answers the row, or nothing when the list or the limit ended
 * first, so a row past the limit counts as not found.
 */
export async function findRow<T>(
  read: (cursor?: string) => Promise<Page<T>>,
  match: (row: T) => boolean,
  limit = referencePageLimit,
): Promise<T | undefined> {
  for await (const page of pages(read, limit)) {
    const row = page.items.find(match);
    if (row !== undefined) return row;
  }
  return undefined;
}

/** Read one reference's row, stopping at its page or the given list limit. */
export function readReferenceRow(
  projectId: string,
  ref: PublicationRef,
  reads: ReferenceReads = { listBranches, listPullRequests },
  limit = referencePageLimit,
): Promise<Branch | PullRequest | undefined> {
  if (ref.kind === "branch")
    return findRow(
      (cursor) => reads.listBranches(projectId, cursor),
      (branch) => branch.name === ref.name,
      limit,
    );
  return findRow(
    (cursor) => reads.listPullRequests(projectId, cursor),
    (pullRequest) => pullRequest.number === ref.number,
    limit,
  );
}

/** Find the first ready catalogue of a filter in its newest-first history. */
function firstReady(
  projectId: string,
  filter: { branch: string } | { commit: string },
  accepts: (row: Publication) => boolean = () => true,
): Promise<Publication | undefined> {
  return findRow(
    (cursor) =>
      expectBody((id) =>
        api.GET("/v1/projects/{projectId}/publications", {
          params: { path: { projectId }, query: { ...filter, cursor } },
          headers: correlationHeader(id),
        }),
      ),
    (row) => row.state === "ready" && row.catalogueUrl !== null && accepts(row),
    Infinity,
  );
}

/** Find the first ready catalogue in the branch's newest-first history. */
export function newestReadyPublication(
  projectId: string,
  branch: string,
): Promise<Publication | undefined> {
  return firstReady(projectId, { branch });
}

/**
 * The project's newest ready publication whose head is `commit`, whichever
 * branch or pull request uploaded it. A row whose head differs is never
 * taken, so a server that ignores the filter shows no wrong commit.
 */
export function readyPublicationAt(
  projectId: string,
  commit: string,
): Promise<Publication | undefined> {
  return firstReady(projectId, { commit }, (row) => row.headSha === commit);
}

/** One immutable publication, scoped to the project that owns it. */
export function getPublication(
  projectId: string,
  publicationId: string,
): Promise<Publication> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/publications/{publicationId}", {
      params: { path: { projectId, publicationId } },
      headers: correlationHeader(id),
    }),
  );
}

/** Current shareable screens in API order, to the last page or the viewer cap. */
export function listScreens(
  projectId: string,
  publicationId: string,
): Promise<PagedItems<Screen>> {
  return followKeyedPages(
    (cursor) =>
      expectBody((id) =>
        api.GET(
          "/v1/projects/{projectId}/publications/{publicationId}/screens",
          {
            params: { path: { projectId, publicationId }, query: { cursor } },
            headers: correlationHeader(id),
          },
        ),
      ),
    (screen) => screen.path,
  );
}

/** One one-use grant and the publication host that exchanges it for a cookie. */
export function issueCatalogueGrant(
  projectId: string,
  publicationId: string,
): Promise<AccessGrant> {
  return expectBody((id) =>
    api.POST(
      "/v1/projects/{projectId}/publications/{publicationId}/access-grants",
      {
        params: {
          path: { projectId, publicationId },
          header: mutationHeaders(),
        },
        headers: correlationHeader(id),
        body: {},
      },
    ),
  );
}
