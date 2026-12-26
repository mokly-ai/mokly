import assert from "node:assert/strict";

import type { Branch, Publication, PullRequest } from "../../api/types";
import type { PagedItems } from "../../data/publications";
import type { EntryReads, RoutePullRequests } from "../../viewer/entry";

import { publication } from "./fixtures";

/** One list as a bounded walk returns it. */
export function paged<T>(items: T[]): PagedItems<T> {
  return { items, truncated: false };
}

/** The publication that a reference's ready target, `ready`, is read as. */
export const readTarget = publication({ id: "ready" });

/**
 * The entry's reads, answered from the rows a test gives, with every read
 * recorded in order so a test sees exactly which lists the entry read.
 */
export function reads(
  rows: {
    branches?: Branch[];
    pulls?: PullRequest[];
    /** The ready publications of each commit, by full SHA. */
    commits?: Record<string, Publication>;
  } = {},
): {
  double: EntryReads;
  calls: string[];
} {
  const calls: string[] = [];
  const double: EntryReads = {
    getAgentBranch: async () => {
      assert.fail("The session list did not name an agent branch.");
    },
    listAgentSessions: async () => {
      calls.push("listAgentSessions");
      return { items: [], nextCursor: null };
    },
    getPublication: async (_projectId, id) => {
      calls.push("getPublication");
      if (id === readTarget.id) return readTarget;
      return publication({ id, state: "failed", catalogueUrl: null });
    },
    everyBranch: async () => {
      calls.push("everyBranch");
      return paged(rows.branches ?? []);
    },
    listPublications: async () => ({ items: [readTarget], nextCursor: null }),
    readyPublicationAt: async (_projectId, commit) => {
      calls.push("readyPublicationAt");
      return rows.commits?.[commit];
    },
    listBranches: async () => {
      calls.push("listBranches");
      return { items: rows.branches ?? [], nextCursor: null };
    },
    listPullRequests: async () => {
      calls.push("listPullRequests");
      return { items: rows.pulls ?? [], nextCursor: null };
    },
  };
  return { double, calls };
}

/** The route read no pull request list. */
export const noRouteList: RoutePullRequests = async () => undefined;

/** The route's settled pull request list, holding these rows. */
export function routeList(pulls: PullRequest[]): RoutePullRequests {
  return async () => paged(pulls);
}
