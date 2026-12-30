import { useMemo, useState } from "react";

import { asApiError } from "../../api/errors";
import type { components } from "../../api/generated/schema";
import { listStartBranches } from "../../data/agent-branches";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";

import { threadCopy } from "./copy";

/** One branch that the start branches route offers. */
export type StartBranch = components["schemas"]["StartBranch"];

/** One page of the start branches route. */
export interface BranchPage {
  items: readonly StartBranch[];
  nextCursor: string | null;
}

/** One row of a list of branches. */
export interface BranchRow {
  name: string;
  /** What the row says after the name, such as the thread that has the branch. */
  detail?: string;
  /** Whether the row refuses the press. */
  disabled?: boolean;
}

/**
 * The page of a search of the branches. The route refuses a text that no
 * search can hold, such as one with a control character, and the same text
 * meets that refusal each time, so it matches no branch. Every other failure
 * stays one.
 */
export async function searchPage(
  read: Promise<BranchPage>,
): Promise<BranchPage> {
  try {
    return await read;
  } catch (caught) {
    if (asApiError(caught)?.reason === "validation-failed")
      return { items: [], nextCursor: null };
    throw caught;
  }
}

/** The rows of Start from: the route's branches in the route's order. */
export function startRows(branches: readonly StartBranch[]): BranchRow[] {
  return branches.map(({ name }) => ({ name }));
}

/**
 * The rows of Change branch: the thread's own branch, then the branches that
 * belong to no thread, then those of other threads, which name their thread
 * and refuse the press. The default branch belongs to no thread, so it has no
 * row. The route lists one page, so the own branch leads also when that page
 * does not hold it, as long as its name holds the search.
 */
export function changeRows(
  thread: { id: string; branch: string },
  branches: readonly StartBranch[],
  search: string,
): BranchRow[] {
  const own = thread.branch.toLowerCase().includes(search.trim().toLowerCase());
  const others = branches.filter(
    (branch) => !branch.default && branch.name !== thread.branch,
  );
  const taken = (branch: StartBranch) =>
    branch.thread !== null && branch.thread.id !== thread.id;
  return [
    ...(own ? [{ name: thread.branch }] : []),
    ...others.filter((branch) => !taken(branch)).map(({ name }) => ({ name })),
    ...others.filter(taken).map(({ name, thread: other }) => ({
      name,
      detail: threadCopy.taken(other?.title ?? ""),
      disabled: true,
    })),
  ];
}

/** The search of a list of branches, and the rows that it finds. */
export interface BranchSearch {
  query: string;
  setQuery: (query: string) => void;
  rows: Resource<readonly BranchRow[]>;
  reload: () => void;
}

/**
 * The project's branches for the list's search, which the start branches
 * route answers. Nothing is read until `enabled`.
 */
export function useBranchSearch(
  projectId: string,
  enabled: boolean,
  rowsOf: (branches: readonly StartBranch[], search: string) => BranchRow[],
): BranchSearch {
  const [query, setQuery] = useState("");
  const search = query.trim();
  const { state, reload } = useResource(
    (): Promise<BranchPage> =>
      search === ""
        ? listStartBranches(projectId)
        : searchPage(listStartBranches(projectId, { search })),
    "start-branches:" + projectId + ":" + search,
    enabled,
  );
  const rows = useMemo(
    (): BranchSearch["rows"] =>
      state.status === "ready"
        ? { status: "ready", value: rowsOf(state.value.items, search) }
        : state,
    [state, rowsOf, search],
  );
  return { query, setQuery, rows, reload };
}
