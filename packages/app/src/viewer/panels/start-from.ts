import type { components } from "../../api/generated/schema";
import type { Build, Publication, PullRequest } from "../../api/types";
import type { StartBranchesQuery } from "../../data/agent-branches";
import { findRow } from "../../data/publications";
import type { Page, PublicationRef } from "../../data/publications";

import { newBranchCopy } from "./new-branch-copy";

/** One branch that the start branches route offers. */
export type StartBranch = components["schemas"]["StartBranch"];

/** One row of the Start from list: a branch, and what its detail says. */
export interface StartRow {
  name: string;
  /** "This branch", "Default", the time since its newest commit, or none. */
  detail: string | undefined;
}

/**
 * The branch that the bar names, which a start begins from when the start
 * branches route lists it (`lookUpShown`): the branch that the address names,
 * the head branch of a pull request that is not from a fork, the branch of
 * the publication that the address names, or the branch of the build that a
 * build address shows, once the build read answers. A pull request whose
 * fork the route has not read and a project name no branch.
 */
export function shownStartBranch(input: {
  ref: PublicationRef | undefined;
  publication: Publication | undefined;
  /** The route's read of the pull request that the address names. */
  pullRequest: PullRequest | undefined;
  /** The build that the stage shows, once read. */
  build: Build | undefined;
}): string | undefined {
  const { ref, publication, pullRequest, build } = input;
  if (ref?.kind === "branch") return ref.name;
  if (ref?.kind === "pull-request")
    return pullRequest && !pullRequest.fork ? pullRequest.branch : undefined;
  if (publication) return publication.branch ?? undefined;
  return build?.branch;
}

/**
 * The time since a branch's newest commit, as the Start from list shows it:
 * whole minutes under an hour, whole hours under a day, and whole days, such
 * as "40m", "2h" or "1d". A commit of the last minute, or one that the clock
 * puts ahead of now, says "1m". A branch with no commit date shows no time.
 */
export function sinceCommit(
  committedAt: string | null,
  now: number,
): string | undefined {
  if (committedAt === null) return undefined;
  const at = Date.parse(committedAt);
  if (Number.isNaN(at)) return undefined;
  const minutes = Math.max(1, Math.floor((now - at) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** Whether a branch's name holds the search's text, ignoring case. */
function matches(name: string, query: string): boolean {
  return name.toLowerCase().includes(query.trim().toLowerCase());
}

/**
 * The rows of the Start from list, as `viewer-chrome-agent.md` orders them:
 * the shown branch with "This branch", the default branch with "Default",
 * then the other branches in the route's order, newest commit first, each
 * with the time since its newest commit, and those with no commit date last
 * with no time. When the shown branch is the default branch, one row stands
 * for both, with "Default". While the reader searches, the route gives the
 * branches that hold the search's text, and the shown branch leads only when
 * its name holds it too.
 */
export function startRows(input: {
  shown: string | undefined;
  branches: readonly StartBranch[];
  query: string;
  now: number;
}): StartRow[] {
  const { shown, branches, query, now } = input;
  const found = branches.find((branch) => branch.default);
  const rows: StartRow[] = [];
  if (
    shown !== undefined &&
    shown !== found?.name &&
    (query.trim() === "" || matches(shown, query))
  )
    rows.push({ name: shown, detail: newBranchCopy.shown });
  if (found)
    rows.push({ name: found.name, detail: newBranchCopy.defaultBranch });
  for (const branch of branches) {
    if (branch.default || branch.name === shown) continue;
    rows.push({
      name: branch.name,
      detail: sinceCommit(branch.committedAt, now),
    });
  }
  return rows;
}

/**
 * The branch that the dialog starts from: the reader's pick, else the shown
 * branch, else the default branch once the route names it.
 */
export function startBranch(input: {
  picked: string | undefined;
  shown: string | undefined;
  defaultBranch: string | undefined;
}): string | undefined {
  return input.picked ?? input.shown ?? input.defaultBranch;
}

/** One page of the start branches route. */
export interface StartPage {
  items: readonly StartBranch[];
  nextCursor: string | null;
}

/** What the start branches route says of the bar's branch. */
export type ShownLookup =
  | { status: "search"; name: string }
  | { status: "known"; shown: string | undefined };

/** Whether a page of the route lists this exact branch name. */
function lists(page: StartPage, name: string): boolean {
  return page.items.some((branch) => branch.name === name);
}

/** How many names one read of the search for the bar's branch asks for. */
const nameSearchLimit = 100;

/**
 * Whether the start branches route lists this exact branch name: a walk of
 * the route's search for the name, 100 names a page, under the page cap of
 * the reference reads. The search matches every name that holds the text,
 * so the exact name can stand on a later page. A walk that the cap stops
 * counts as not listed, so a start from that name begins at the default
 * branch.
 */
export async function listsName(
  read: (query: StartBranchesQuery) => Promise<Page<StartBranch>>,
  name: string,
): Promise<boolean> {
  const row = await findRow(
    (cursor) => read({ search: name, limit: nameSearchLimit, cursor }),
    (branch) => branch.name === name,
  );
  return row !== undefined;
}

/**
 * Whether the bar's branch is a branch that a start can begin from: only
 * when the start branches route lists that exact name, on its first page or
 * in a search for the name. An agent branch that is not on GitHub, a branch
 * that GitHub deleted and a branch that only an upload named are not listed,
 * so a start from them begins at the default branch. `search` asks for the
 * search of the name; `listed` is its answer, from `listsName`.
 */
export function lookUpShown(
  named: string | undefined,
  first: StartPage,
  listed: boolean | undefined,
): ShownLookup {
  if (named === undefined || lists(first, named))
    return { status: "known", shown: named };
  if (first.nextCursor === null) return { status: "known", shown: undefined };
  if (listed === undefined) return { status: "search", name: named };
  return { status: "known", shown: listed ? named : undefined };
}
