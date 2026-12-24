import { useEffect } from "react";
import type { RefObject } from "react";

import { browserSchedule } from "./agent-reader";
import type { AgentWatchSchedule } from "./agent-reader";

/** The tab's visibility, its timers and its clock, which a test replaces. */
export interface TabSchedule extends AgentWatchSchedule {
  now: () => number;
}

/** The browser tab's visibility, timers and clock. */
export const browserTabSchedule: TabSchedule = {
  ...browserSchedule,
  now: () => Date.now(),
};

/**
 * Read an answer again while the tab is open: every `refreshMs` while the tab
 * is visible, and when it becomes visible after its last read is that old.
 * `readAt` holds the time of the last settled read, on the schedule's clock.
 */
export function useTabRefresh(
  refresh: () => void,
  readAt: RefObject<number>,
  schedule: TabSchedule,
  refreshMs: number,
): void {
  useEffect(() => {
    const stopEvery = schedule.every(() => {
      if (schedule.visible()) refresh();
    }, refreshMs);
    const stopVisibility = schedule.onVisibilityChange(() => {
      if (schedule.visible() && schedule.now() - readAt.current >= refreshMs)
        refresh();
    });
    return () => {
      stopEvery();
      stopVisibility();
    };
  }, [refresh, readAt, schedule, refreshMs]);
}
