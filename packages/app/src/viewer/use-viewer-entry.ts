import { useCallback, useEffect, useRef, useState } from "react";

import type { ViewerLiveStart } from "@mokly/viewer";

import type { Publication, PullRequest } from "../api/types";
import { getAgentBranch } from "../data/agent-branches";
import { grantedDiscovery } from "../data/agent-discovery";
import type { DiscoveryAnswer } from "../data/agent-discovery";
import { listAgentSessions } from "../data/agent-sessions";
import {
  everyBranch,
  getPublication,
  listBranches,
  listPublications,
  listPullRequests,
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
import { referenceCanStartLive } from "./live-eligibility";
import { LiveScreens } from "./live-screens";
import {
  propEditLiveStart,
  storedCommit,
  storedCommitKey,
} from "./prop-edit-start";
import { usePublishedWhileStarting } from "./start-card-publication";
import { useAgentStage } from "./use-agent-stage";
import { useViewSandbox } from "./use-view-sandbox";
import type { ViewSandboxStage } from "./view-sandbox";

const apiReads: EntryReads = {
  getAgentBranch,
  listAgentSessions,
  getPublication,
  everyBranch,
  listBranches,
  listPublications,
  listPullRequests,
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
 * project's socket admits the reader. On the stored screens of a commit, a
 * reader who `canStartProjectLive` gets a live start if the resolved
 * reference allows it. A pull request uses its row from the route's list.
 * The first prop edit starts a view sandbox pinned to that commit. Its live
 * screens show over the stored screens at the same address.
 */
export function useViewerEntry(
  address: ViewerAddress,
  discovery: DiscoveryAnswer,
  pullRequests: Resource<PagedItems<PullRequest>> | undefined,
  repositoryConnected: boolean,
  noticed: boolean,
  canStartProjectLive: boolean,
): {
  entry: ViewerEntry;
  resolved: ViewerEntry | undefined;
  reload: () => void;
  restore: () => void;
  onLatest?: () => void;
  latestCommit?: string;
  /** What this entry's reads and the stage tell each other of live screens. */
  liveScreens: LiveScreens;
  liveStart?: ViewerLiveStart;
  /** The prop edit's view sandbox while it starts behind the stored screens. */
  behind?: ViewSandboxStage;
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
  const { reload: reloadEntry, set: setEntry } = resource;
  const [liveScreens] = useState(() => new LiveScreens());
  const first: ViewerEntry =
    resource.state.status === "loading"
      ? { kind: "loading" }
      : resource.state.status === "error"
        ? { kind: "error", error: resource.state.error }
        : decidedEntry(resource.state.value, address.viewSandbox);
  const {
    entry,
    refresh,
    onLatest,
    latestCommit,
    restore: restoreAgent,
  } = useAgentStage(
    first.kind === "agent-branch" ? first : undefined,
    projectId,
    address.publishingAllowed,
    apiReads,
    liveScreens,
  );
  const candidate = canStartProjectLive
    ? storedCommit(first, address.ref)
    : undefined;
  const ref = candidate?.reference;
  const pull =
    ref?.kind === "pull-request" && pullRequests?.status === "ready"
      ? pullRequests.value.items.find((row) => row.number === ref.number)
      : undefined;
  const stored = referenceCanStartLive(ref, pull) ? candidate : undefined;
  const storedKey = stored ? storedCommitKey(stored) : undefined;
  const [requested, setRequested] = useState<string>();
  const asked = stored !== undefined && requested === storedKey;
  const sandboxEntry = first.kind === "view-sandbox" ? first : undefined;
  const visit = sandboxEntry ?? (asked ? stored : undefined);
  const view = useViewSandbox(
    visit && {
      projectId,
      reference: visit.reference,
      commit: visit.commit,
      repositoryConnected,
      noticed,
      stored: asked,
      liveScreens,
    },
  );
  const startLive = useCallback(() => setRequested(storedKey), [storedKey]);
  const showPublished = useCallback(
    (publication: Publication) => {
      if (!sandboxEntry) return;
      setRequested(undefined);
      setEntry({
        kind: "publication",
        publication,
        reference: sandboxEntry.reference,
      });
    },
    [sandboxEntry, setEntry],
  );
  usePublishedWhileStarting(
    projectId,
    sandboxEntry ? view.stage : undefined,
    {
      pinned: sandboxEntry?.commit ?? null,
      checkedOut: view.headSha,
    },
    showPublished,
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
  const previous =
    entry ??
    (resource.state.status === "ready" ? resource.state.value : undefined);
  const restore =
    restoreAgent ??
    (() => {
      if (!previous) return;
      pendingReload.current = undefined;
      setEntry(previous);
    });
  const shown: ViewerEntry =
    first.kind === "view-sandbox"
      ? { ...first, sandbox: view.stage, onRetry: view.retry }
      : asked && stored && view.stage.kind === "live"
        ? {
            kind: "view-sandbox",
            reference: stored.reference,
            commit: stored.commit,
            sandbox: view.stage,
            onRetry: view.retry,
            stored: stored.publication,
          }
        : (entry ?? first);
  const liveStart =
    stored &&
    propEditLiveStart(asked ? view.stage : undefined, {
      start: startLive,
      retry: view.retry,
    });
  const behind =
    asked && view.stage.kind === "starting" ? view.stage : undefined;
  return {
    entry: shown,
    resolved: previous,
    reload,
    restore,
    onLatest,
    latestCommit,
    liveScreens,
    liveStart,
    behind,
  };
}
