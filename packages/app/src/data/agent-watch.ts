import type { LiveNotice } from "../api/types";

import type { reportAgentBranchReader } from "./agent-branches";
import { followAgentBranch } from "./agent-follow";
import type {
  AgentFollowInput,
  AgentFollowReads,
  AgentReadScope,
} from "./agent-follow";
import type { AgentFollowWrite, AgentTab } from "./agent-follow-state";
import { watchAgentBranchReader } from "./agent-reader";
import type { AgentWatchSchedule } from "./agent-reader";
import type { getAgentSession } from "./agent-sessions";
import type { LiveClient, LiveState } from "./live-client";

export interface AgentWatchInput extends Omit<
  AgentFollowInput,
  "reads" | "visible"
> {
  reads: AgentFollowReads & { getAgentSession: typeof getAgentSession };
  report: typeof reportAgentBranchReader;
  schedule: AgentWatchSchedule;
  live: LiveClient;
}

export interface AgentBranchWatch {
  refresh: () => void;
  select: (tab: AgentTab) => void;
  apply: (write: AgentFollowWrite) => void;
  stop: () => void;
}

const pollIntervalMs: Record<LiveState, number> = { down: 3_000, up: 30_000 };

/**
 * Connect the branch follower to project notices, the poll and reader reports.
 * Notices, polls and resyncs share the running read and one catch-up read. A
 * reader's own action, a new selection or the return to a visible tab, reads
 * at once through `readNow`, also while a read runs.
 */
export function watchAgentBranch(input: AgentWatchInput): AgentBranchWatch {
  const { projectId, reads, report, schedule, live, show } = input;
  let stopped = false;
  // The number of the newest read, and of the read that holds the slot.
  let started = 0;
  let running: number | undefined;
  let queued: AgentReadScope | undefined;
  let socket: LiveState = "down";
  let reportingBranch: string | undefined;
  let leaveReader: (() => void) | undefined;
  const otherSessions = new Set<string>();
  const checkingSessions = new Set<string>();

  const follower = followAgentBranch({
    ...input,
    visible: schedule.visible,
    show(view) {
      if (view.branchId !== reportingBranch) {
        leaveReader?.();
        reportingBranch = view.branchId;
        leaveReader =
          reportingBranch === undefined
            ? undefined
            : watchAgentBranchReader({
                projectId,
                branchId: reportingBranch,
                report,
                schedule,
              });
      }
      show(view);
    },
  });

  function start(scope: AgentReadScope) {
    const read = ++started;
    running = read;
    const end = () => settled(read);
    void follower.read(scope).then(end, end);
  }

  // Only the read that holds the slot frees it, so the end of an older read
  // neither frees a newer read's slot nor starts the queued read beside it.
  function settled(read: number) {
    if (read !== running) return;
    running = undefined;
    const next = queued;
    queued = undefined;
    if (next) wake(next);
  }

  function wake(scope: AgentReadScope) {
    if (stopped || !schedule.visible()) return;
    if (running !== undefined) {
      if (scope === "all" || queued === undefined) queued = scope;
      return;
    }
    start(scope);
  }

  // Registered callbacks take no argument, so a browser event never becomes a scope.
  const refreshAll = () => wake("all");
  const refreshBranch = () => wake("branch");
  // A read that does not wait: the follower then drops the answers of the
  // older read, and the new read covers the scope that waited.
  const readNow = () => {
    if (stopped || !schedule.visible()) return;
    queued = undefined;
    start("all");
  };

  function sessionNotice(sessionId: string) {
    if (follower.hasSession(sessionId)) {
      refreshAll();
      return;
    }
    if (otherSessions.has(sessionId) || checkingSessions.has(sessionId)) return;

    // A new session's notice gives only its ID. Read it once to find its branch.
    checkingSessions.add(sessionId);
    void reads.getAgentSession(projectId, sessionId).then(
      (session) => {
        checkingSessions.delete(sessionId);
        if (stopped) return;
        if (follower.identifySession(session)) refreshAll();
        else otherSessions.add(sessionId);
      },
      () => checkingSessions.delete(sessionId),
    );
  }

  function notice(notice: LiveNotice) {
    if (stopped || !schedule.visible()) return;
    const { branchId, branch } = follower.state();
    switch (notice.kind) {
      case "agent-branch":
        if (branchId === undefined || branchId === notice.id) refreshAll();
        break;
      case "agent-session":
      case "agent-event":
        sessionNotice(notice.id);
        break;
      case "connect-link":
        if (branchId === undefined) break;
        if (
          branch.status !== "ready" ||
          branch.value?.sandbox.link === null ||
          branch.value?.sandbox.link?.id === notice.id
        )
          refreshBranch();
        break;
    }
  }

  let cancelTimer = schedule.every(refreshAll, pollIntervalMs.down);
  const cancelVisibility = schedule.onVisibilityChange(readNow);
  const leaveLive = live.subscribe(projectId, {
    kinds: ["agent-branch", "agent-session", "agent-event", "connect-link"],
    onNotice: notice,
    onResync: refreshAll,
    onState(next) {
      if (stopped || socket === next) return;
      socket = next;
      cancelTimer();
      cancelTimer = schedule.every(refreshAll, pollIntervalMs[next]);
    },
  });
  refreshAll();

  return {
    refresh: refreshAll,
    select(tab) {
      if (follower.select(tab)) readNow();
    },
    apply(write) {
      if (follower.apply(write)) refreshAll();
    },
    stop() {
      stopped = true;
      follower.stop();
      leaveReader?.();
      leaveLive();
      cancelTimer();
      cancelVisibility();
    },
  };
}
