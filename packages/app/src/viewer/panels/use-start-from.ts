import { listStartBranches } from "../../data/agent-branches";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";

import { lookUpShown, searchPage } from "./start-from";
import type { StartPage } from "./start-from";

/** Where a start begins, from the bar's branch and the route's facts. */
export interface StartFrom {
  /** The bar's branch when the start branches route lists it, else none. */
  shown: string | undefined;
  /** The default branch, once the route's first page names it. */
  defaultBranch: string | undefined;
}

/**
 * The one resolver of the start branch, for the New branch dialog and for
 * the Agent tab's draft on a branch that Mokly did not make: the branch that
 * the bar names, kept only when the start branches route lists that exact
 * name, else the default branch. When the route's first page, which the
 * caller reads, does not list it and has a next page, it reads the first
 * page of the route's search for the name, which lists the exact name
 * directly after the default branch. A name that the search refuses is not
 * listed. A start waits for its answer, and `reload` repeats the read that
 * failed.
 */
export function useStartFrom(input: {
  projectId: string;
  /** The branch that the bar names. */
  named: string | undefined;
  /** The route's first page. */
  first: Resource<StartPage>;
  reloadFirst: () => void;
}): { state: Resource<StartFrom>; reload: () => void } {
  const { projectId, named, first } = input;
  const page = first.status === "ready" ? first.value : undefined;
  const lookup = page && lookUpShown(named, page, undefined);
  const name = lookup?.status === "search" ? lookup.name : undefined;
  const found = useResource(
    () => searchPage(listStartBranches(projectId, { search: name ?? "" })),
    "start-branch-name:" + projectId + ":" + (name ?? ""),
    name !== undefined,
  );
  if (first.status !== "ready")
    return { state: first, reload: input.reloadFirst };
  const defaultBranch = first.value.items.find(
    (branch) => branch.default,
  )?.name;
  if (lookup?.status === "known")
    return {
      state: { status: "ready", value: { shown: lookup.shown, defaultBranch } },
      reload: input.reloadFirst,
    };
  if (found.state.status !== "ready")
    return { state: found.state, reload: found.reload };
  const known = lookUpShown(named, first.value, found.state.value);
  return {
    state: {
      status: "ready",
      value: {
        shown: known.status === "known" ? known.shown : undefined,
        defaultBranch,
      },
    },
    reload: found.reload,
  };
}

/**
 * `useStartFrom` with its own read of the route's first page, for the Agent
 * tab's draft on a branch that Mokly did not make. It reads only while
 * `enabled`.
 */
export function useDraftStart(input: {
  projectId: string;
  named: string | undefined;
  enabled: boolean;
}): { state: Resource<StartFrom>; reload: () => void } {
  const { projectId, named, enabled } = input;
  const first = useResource(
    () => listStartBranches(projectId),
    "start-branches:" + projectId,
    enabled,
  );
  return useStartFrom({
    projectId,
    named: enabled ? named : undefined,
    first: first.state,
    reloadFirst: first.reload,
  });
}
