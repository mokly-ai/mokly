import { useCallback, useEffect, useRef } from "react";

import type { PullRequest } from "../api/types";
import { getAgentBranch } from "../data/agent-branches";
import { listAgentSessions } from "../data/agent-sessions";
import {
  everyBranch,
  getPublication,
  listBranches,
  listPullRequests,
  newestReadyPublication,
} from "../data/publications";
import type { PagedItems } from "../data/publications";
import {
  projectResourceScope,
  useInvalidateResources,
} from "../data/resource-invalidation";
import { isRefreshing, useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useSettled } from "../data/use-settled";

import { resolveEntry } from "./entry";
import type { EntryReads, ViewerAddress, ViewerEntry } from "./entry";
import { useAgentStage } from "./use-agent-stage";

const apiReads: EntryReads = {
  getAgentBranch,
  listAgentSessions,
  getPublication,
  everyBranch,
  listBranches,
  listPullRequests,
  newestReadyPublication,
};

function addressKey(address: ViewerAddress): string {
  const plan = address.publishingAllowed ? "allowed" : "refused";
  if (address.buildId) return "build:" + address.buildId;
  if (address.publicationId) return "publication:" + address.publicationId;
  if (address.ref?.kind === "branch") {
    return plan + "|branch:" + address.ref.name;
  }
  if (address.ref?.kind === "pull-request") {
    return plan + "|pull:" + address.ref.number;
  }
  return plan + "|standalone";
}

/**
 * Resolve one viewer address with the API's reads. `pullRequests` is the pull
 * request list the route read for the chrome, when it read one: the entry
 * waits for that read rather than listing the same rows again.
 */
export function useViewerEntry(
  address: ViewerAddress,
  pullRequests?: Resource<PagedItems<PullRequest>>,
): {
  entry: ViewerEntry;
  reload: () => void;
  onLatest?: () => void;
} {
  const routePulls = useSettled(pullRequests);
  const { projectId } = address;
  const key = projectId + "|" + addressKey(address);
  const resource = useResource(
    () => resolveEntry(address, apiReads, routePulls),
    key,
  );
  const { reload: reloadEntry } = resource;
  const first: ViewerEntry =
    resource.state.status === "loading"
      ? { kind: "loading" }
      : resource.state.status === "error"
        ? { kind: "error", error: resource.state.error }
        : resource.state.value;
  const { entry, refresh, onLatest } = useAgentStage(
    first.kind === "agent-branch" ? first : undefined,
    projectId,
    address.publishingAllowed,
    apiReads,
  );
  const invalidate = useInvalidateResources();
  const latest = useRef({ address, key, pullRequests });
  const pendingReload = useRef<
    { key: string; previous: typeof pullRequests } | undefined
  >(undefined);
  useEffect(() => {
    latest.current = { address, key, pullRequests };
    const pending = pendingReload.current;
    if (!pending) return;
    if (pending.key !== key) {
      pendingReload.current = undefined;
      return;
    }
    // Invalidation renders before the route starts its refresh. Wait for a
    // different settled resource, so that first render cannot reuse the old row.
    if (
      pullRequests === pending.previous ||
      pullRequests?.status === "loading" ||
      isRefreshing(pullRequests)
    ) {
      return;
    }
    pendingReload.current = undefined;
    reloadEntry();
  });
  const reload = useCallback(() => {
    if (refresh) {
      refresh();
      return;
    }
    const current = latest.current;
    if (current.address.ref?.kind === "pull-request" && current.pullRequests) {
      pendingReload.current = {
        key: current.key,
        previous: current.pullRequests,
      };
      invalidate([projectResourceScope(current.address.projectId)]);
    } else {
      reloadEntry();
    }
  }, [invalidate, refresh, reloadEntry]);
  return { entry: entry ?? first, reload, onLatest };
}
