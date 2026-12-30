import { useCallback, useEffect, useRef, useState } from "react";

import { watchAgentBranch } from "./agent-branch-watch";
import { resolveAgentEntry } from "./entry";
import type { AgentBranchEntry, EntryReads } from "./entry";
import { latestPollIntervalMs } from "./latest";
import { liveScreensKey } from "./live-screen-access";
import type { LiveScreens } from "./live-screens";

interface StageUpdate {
  entry: AgentBranchEntry;
  latest?: { commit: string | null };
}

/** What the stage holds of the agent address that the route resolved. */
type HeldStage = StageUpdate & { initial: AgentBranchEntry };

function nextStage(
  shown: AgentBranchEntry,
  answer: AgentBranchEntry,
  acceptLatest: boolean,
): StageUpdate {
  const current = shown.stage;
  const candidate = answer.stage;
  if (
    acceptLatest ||
    current.kind !== "publication" ||
    current.publication.state !== "ready" ||
    candidate.kind === "live"
  ) {
    return { entry: answer };
  }
  return {
    entry: { ...answer, stage: current },
    latest:
      candidate.kind === "publication" &&
      candidate.publication.state === "ready" &&
      candidate.publication.id !== current.publication.id
        ? { commit: candidate.publication.headSha }
        : undefined,
  };
}

/**
 * Follow a resolved agent address. The route owns its first read and retry.
 * While the socket is up, the reads of each minute stop only once
 * `liveScreens` says that the viewer shows the branch's live screens.
 */
export function useAgentStage(
  initial: AgentBranchEntry | undefined,
  projectId: string,
  publishingAllowed: boolean,
  reads: EntryReads,
  liveScreens: LiveScreens,
) {
  const [held, setHeld] = useState<HeldStage>();
  const controls = useRef<{
    refresh: () => void;
    openLatest: () => void;
    restore: (update: HeldStage) => boolean;
  }>(undefined);

  useEffect(() => {
    if (!initial || typeof document === "undefined") return;
    const first = initial;
    let shown = first;
    let stopped = false;
    let reading = false;
    let queued = false;
    let acceptLatest = false;
    let revision = 0;
    let retryDelay: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let connected = false;
    const sandbox = liveScreensKey({ branchId: first.branch.id });
    const visible = () => document.visibilityState === "visible";

    function schedule() {
      clearTimeout(timer);
      if (stopped || reading || !visible()) return;
      const delay =
        retryDelay ??
        (shown.stage.kind === "live" && connected && liveScreens.shows(sandbox)
          ? undefined
          : latestPollIntervalMs);
      if (delay !== undefined) timer = setTimeout(wake, delay);
    }

    async function refresh() {
      if (stopped || !visible()) return;
      if (reading) {
        queued = true;
        return;
      }
      clearTimeout(timer);
      reading = true;
      queued = false;
      const replace = acceptLatest;
      const started = revision;
      acceptLatest = false;
      try {
        const branch = await reads.getAgentBranch(projectId, shown.branch.id);
        if (stopped || started !== revision) return;
        liveScreens.retry.read(sandbox, branch.sandbox.link?.online === true);
        const answer = await resolveAgentEntry(
          { projectId, publishingAllowed, viewSandbox: false },
          branch,
          reads,
          shown.stage,
        );
        if (stopped || started !== revision) return;
        const update = nextStage(shown, answer, replace);
        shown = update.entry;
        setHeld({ initial: first, ...update });
        retryDelay = undefined;
      } catch {
        if (stopped || started !== revision) return;
        acceptLatest ||= replace;
        retryDelay =
          retryDelay === undefined
            ? 1_000
            : Math.min(retryDelay * 2, latestPollIntervalMs);
      } finally {
        reading = false;
        if (queued && retryDelay === undefined) wake();
        else schedule();
      }
    }

    function wake() {
      void refresh();
    }

    function visibilityChanged() {
      if (visible()) wake();
      else clearTimeout(timer);
    }

    controls.current = {
      refresh: wake,
      openLatest() {
        acceptLatest = true;
        wake();
      },
      restore(update) {
        if (update.initial !== first) return false;
        revision += 1;
        acceptLatest = false;
        shown = update.entry;
        setHeld({ ...update });
        schedule();
        return true;
      },
    };
    const unsubscribe = watchAgentBranch(
      projectId,
      () => shown.branch,
      wake,
      (state) => {
        connected = state === "up";
        schedule();
      },
    );
    const unwatch = liveScreens.watch(schedule);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unwatch();
      document.removeEventListener("visibilitychange", visibilityChanged);
      unsubscribe();
      controls.current = undefined;
    };
  }, [initial, projectId, publishingAllowed, reads, liveScreens]);

  const refresh = useCallback(() => controls.current?.refresh(), []);
  const openLatest = useCallback(() => controls.current?.openLatest(), []);
  const active = held?.initial === initial ? held : undefined;
  return {
    entry: active?.entry ?? initial,
    refresh: initial === undefined ? undefined : refresh,
    onLatest: active?.latest ? openLatest : undefined,
    latestCommit: active?.latest?.commit ?? undefined,
    /** Show the held stage again, or answer false once the route moved on. */
    restore: active
      ? () => controls.current?.restore(active) ?? false
      : undefined,
  };
}
