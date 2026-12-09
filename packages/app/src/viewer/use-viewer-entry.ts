import { useCallback, useEffect, useRef } from "react";

import type { AgentBranch, PullRequest } from "../api/types";
import { getAgentBranch, listAgentSessions } from "../data/agent-branches";
import {
  everyBranch,
  getPublication,
  listBranches,
  listPullRequests,
} from "../data/publications";
import type { PagedItems } from "../data/publications";
import {
  projectResourceScope,
  useInvalidateResources,
} from "../data/resource-invalidation";
import { isRefreshing, useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useSettled } from "../data/use-settled";

import { watchAgentBranch } from "./agent-branch-watch";
import { resolveAgentEntry, resolveEntry } from "./entry";
import type { EntryReads, ViewerAddress, ViewerEntry } from "./entry";

const apiReads: EntryReads = {
  getAgentBranch,
  listAgentSessions,
  getPublication,
  everyBranch,
  listBranches,
  listPullRequests,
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
} {
  const routePulls = useSettled(pullRequests);
  const { projectId } = address;
  const key = projectId + "|" + addressKey(address);
  const lastAgent = useRef<{ key: string; branch: AgentBranch } | undefined>(
    undefined,
  );
  const resource = useResource(async () => {
    const known = lastAgent.current;
    if (known?.key === key) {
      const branch = await getAgentBranch(projectId, known.branch.id);
      return resolveAgentEntry(projectId, branch, apiReads);
    }
    return resolveEntry(address, apiReads, routePulls);
  }, key);
  const { reload: reloadEntry } = resource;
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
  }, [invalidate, reloadEntry]);
  const entry: ViewerEntry =
    resource.state.status === "loading"
      ? { kind: "loading" }
      : resource.state.status === "error"
        ? { kind: "error", error: resource.state.error }
        : resource.state.value;
  const agent = entry.kind === "agent-branch" ? entry.branch : undefined;
  const agentId = agent?.id;
  useEffect(() => {
    if (agent) lastAgent.current = { key, branch: agent };
    else if (lastAgent.current?.key !== key) lastAgent.current = undefined;
  }, [agent, key]);
  useEffect(() => {
    if (agentId === undefined) return;
    return watchAgentBranch(
      projectId,
      () => lastAgent.current?.branch,
      reloadEntry,
    );
  }, [agentId, key, projectId, reloadEntry]);
  return { entry, reload };
}
