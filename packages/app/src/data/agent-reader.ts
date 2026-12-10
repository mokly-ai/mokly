import type { reportAgentBranchReader } from "./agent-branches";

export interface AgentWatchSchedule {
  visible: () => boolean;
  every: (run: () => void, intervalMs: number) => () => void;
  onVisibilityChange: (change: () => void) => () => void;
}

/** The browser tab's visibility and timers, which the watches run on. */
export const browserSchedule: AgentWatchSchedule = {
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

const readerIntervalMs = 60_000;

/** Report the visible branch at once, then each minute it stays visible. */
export function watchAgentBranchReader(input: {
  projectId: string;
  branchId: string;
  report: typeof reportAgentBranchReader;
  schedule: AgentWatchSchedule;
}): () => void {
  const { projectId, branchId, report, schedule } = input;
  let stopped = false;
  let cancelTimer: (() => void) | undefined;

  function send() {
    if (!stopped && schedule.visible()) {
      void report(projectId, branchId).catch(() => undefined);
    }
  }

  function visibilityChanged() {
    if (!schedule.visible()) {
      cancelTimer?.();
      cancelTimer = undefined;
    } else if (!cancelTimer && !stopped) {
      send();
      cancelTimer = schedule.every(send, readerIntervalMs);
    }
  }

  const leave = schedule.onVisibilityChange(visibilityChanged);
  visibilityChanged();
  return () => {
    stopped = true;
    cancelTimer?.();
    leave();
  };
}
