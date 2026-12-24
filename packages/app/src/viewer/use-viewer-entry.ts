import { useCallback, useEffect, useRef } from "react";

import type { PullRequest } from "../api/types";
import { getAgentBranch } from "../data/agent-branches";
import { grantedDiscovery } from "../data/agent-discovery";
import type { DiscoveryAnswer } from "../data/agent-discovery";
import { listAgentSessions } from "../data/agent-sessions";
import {
  everyBranch,
  getPublication,
  listBranches,
  listPullRequests,
  newestReadyPublication,
  readyPublicationAt,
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
import { useViewSandbox } from "./use-view-sandbox";

const apiReads: EntryReads = {
  getAgentBranch,
  listAgentSessions,
  getPublication,
  everyBranch,
  listBranches,
  listPullRequests,
  newestReadyPublication,
  readyPublicationAt,
};

/**
 * Whether the address resolves through a branch, which can be an agent branch:
 * a branch address, or a project address, which shows one of its branches. A
 * build or a publication that the address names wins.
 */
function showsBranch(address: ViewerAddress): boolean {
  return (
    address.buildId === undefined &&
    address.publicationId === undefined &&
    address.commit === undefined &&
    address.ref?.kind !== "pull-request"
  );
}

function addressKey(
  address: ViewerAddress,
  discovery: DiscoveryAnswer,
): string {
  const plan = address.publishingAllowed ? "allowed" : "refused";
  if (address.buildId) return "build:" + address.buildId;
  if (address.publicationId) return "publication:" + address.publicationId;
  const at = address.commit ? "@" + address.commit : "";
  const agents = discovery.kind === "on" && !at ? "|agents" : "";
  if (address.ref?.kind === "branch") {
    return plan + "|branch:" + address.ref.name + at + agents;
  }
  if (address.ref?.kind === "pull-request") {
    return plan + "|pull:" + address.ref.number + at;
  }
  return plan + "|standalone" + agents;
}

/**
 * What a resolved address shows: its entry, or the view sandbox that the entry
 * carries once a later configuration answer allows one. Only a reference with
 * no ready publication carries one, so a late answer leaves an open viewer
 * alone.
 */
function decidedEntry(
  entry: ViewerEntry,
  viewSandbox: boolean | undefined,
): ViewerEntry {
  const live = "viewSandbox" in entry ? entry.viewSandbox : undefined;
  return viewSandbox && live ? live : entry;
}

/**
 * Resolve one viewer address with the API's reads. `discovery` is what the
 * page's configuration answer says of agent discovery: a project or branch
 * address waits while it is pending, because an agent branch has a stage of its
 * own and an ordinary branch shows its publication, and every other address
 * resolves at once and reads nothing again when the answer comes later.
 * `pullRequests` is the pull request list the route read for the chrome, when
 * it read one: the entry waits for that read rather than listing the same rows
 * again. A reference that shows its view sandbox starts and follows it here:
 * `repositoryConnected` says whether it can start, and `noticed` whether the
 * project's socket admits the reader.
 */
export function useViewerEntry(
  address: ViewerAddress,
  discovery: DiscoveryAnswer,
  pullRequests: Resource<PagedItems<PullRequest>> | undefined,
  repositoryConnected: boolean,
  noticed: boolean,
): {
  entry: ViewerEntry;
  reload: () => void;
  onLatest?: () => void;
} {
  const routePulls = useSettled(pullRequests);
  const { projectId } = address;
  const key = projectId + "|" + addressKey(address, discovery);
  const resource = useResource(
    () =>
      resolveEntry(address, apiReads, routePulls, grantedDiscovery(discovery)),
    key,
    !(showsBranch(address) && discovery.kind === "pending"),
  );
  const { reload: reloadEntry } = resource;
  const first: ViewerEntry =
    resource.state.status === "loading"
      ? { kind: "loading" }
      : resource.state.status === "error"
        ? { kind: "error", error: resource.state.error }
        : decidedEntry(resource.state.value, address.viewSandbox);
  const { entry, refresh, onLatest } = useAgentStage(
    first.kind === "agent-branch" ? first : undefined,
    projectId,
    address.publishingAllowed,
    apiReads,
  );
  const view = useViewSandbox(
    first.kind === "view-sandbox"
      ? {
          projectId,
          reference: first.reference,
          commit: first.commit,
          repositoryConnected,
          noticed,
        }
      : undefined,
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
  const shown: ViewerEntry =
    first.kind === "view-sandbox"
      ? { ...first, sandbox: view.stage, onRetry: view.retry }
      : (entry ?? first);
  return { entry: shown, reload, onLatest };
}
