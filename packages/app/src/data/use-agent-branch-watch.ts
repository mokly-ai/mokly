import { useCallback, useEffect, useRef, useState } from "react";

import { getAgentBranch, reportAgentBranchReader } from "./agent-branches";
import type { AgentBranchCreated } from "./agent-branches";
import {
  initialAgentFollowState,
  selectedAgentSession,
} from "./agent-follow-state";
import type {
  AgentFollowState,
  AgentFollowWrite,
  AgentTab,
} from "./agent-follow-state";
import type { AgentWatchSchedule } from "./agent-reader";
import {
  getAgentSession,
  listAgentSessions,
  listAgentSessionEvents,
} from "./agent-sessions";
import { watchAgentBranch } from "./agent-watch";
import type { AgentBranchWatch } from "./agent-watch";
import { liveClient } from "./live-client";

const schedule: AgentWatchSchedule = {
  visible: () =>
    typeof document !== "undefined" && document.visibilityState === "visible",
  every(run, ms) {
    const timer = setInterval(run, ms);
    return () => clearInterval(timer);
  },
  onVisibilityChange(change) {
    if (typeof document === "undefined") return () => undefined;
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  },
};

export interface AgentBranchWatchOptions {
  projectId: string;
  /** Leave undefined when the viewer has no branch to follow or no access. */
  branchName?: string;
  tab: AgentTab;
  /** Pass the start answer when navigating to the branch it made. */
  initial?: AgentBranchCreated;
}

/**
 * Call once in the viewer. The Agent tab and the reader report share its
 * branch read.
 */
export function useAgentBranchWatch({
  projectId,
  branchName,
  tab,
  initial,
}: AgentBranchWatchOptions): {
  state: AgentFollowState | undefined;
  apply: (write: AgentFollowWrite) => void;
  refresh: () => void;
} {
  const [held, setHeld] = useState<{ key: string; state: AgentFollowState }>();
  const owner = useRef<{
    key: string;
    watch: AgentBranchWatch;
    initial?: AgentBranchCreated;
  }>(undefined);
  const inputs = useRef({ tab, initial });
  const key = JSON.stringify([projectId, branchName]);

  useEffect(() => {
    inputs.current = { tab, initial };
  }, [tab, initial]);

  useEffect(() => {
    if (branchName === undefined) return;
    const seed = inputs.current.initial;
    const watch = watchAgentBranch({
      projectId,
      branchName,
      tab: inputs.current.tab,
      initial: seed,
      reads: {
        getAgentBranch,
        getAgentSession,
        listAgentSessions,
        listAgentSessionEvents,
      },
      report: reportAgentBranchReader,
      schedule,
      live: liveClient,
      show: (state) => setHeld({ key, state }),
    });
    const current = { key, watch, initial: seed };
    owner.current = current;
    return () => {
      watch.stop();
      if (owner.current === current) owner.current = undefined;
    };
  }, [projectId, branchName, key]);

  useEffect(() => {
    const current = owner.current;
    if (current?.key !== key) return;
    current.watch.select(tab);
    if (initial && current.initial !== initial) {
      current.initial = initial;
      current.watch.apply({ kind: "start", answer: initial });
    }
  }, [tab, initial, key]);

  const refresh = useCallback(() => {
    if (owner.current?.key === key) owner.current.watch.refresh();
  }, [key]);
  const apply = useCallback(
    (write: AgentFollowWrite) => {
      if (owner.current?.key === key) owner.current.watch.apply(write);
    },
    [key],
  );

  if (branchName === undefined) return { state: undefined, refresh, apply };
  const state =
    held?.key === key
      ? held.state
      : initialAgentFollowState(projectId, branchName, initial);
  const sessionId = selectedAgentSession(tab);
  const events =
    sessionId === undefined
      ? undefined
      : state.events?.sessionId === sessionId
        ? state.events
        : { sessionId, state: { status: "loading" as const } };
  return { state: { ...state, events }, refresh, apply };
}
