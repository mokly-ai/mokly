import { useEffect } from "react";
import type { RefObject } from "react";

import type { AgentWatchSchedule } from "./agent-reader";

/**
 * How old the configuration answer of an open tab gets before the tab reads
 * it again: at this interval while the tab is visible, and at once when the
 * tab becomes visible with an older answer. The operator's notice and
 * switches change rarely, so a slow read is enough.
 */
export const configurationRefreshMs = 5 * 60 * 1000;

/** The tab's visibility, its timers and its clock, which a test replaces. */
export interface ConfigurationSchedule extends AgentWatchSchedule {
  now: () => number;
}

/**
 * Read the configuration answer again while the tab is open: every
 * `configurationRefreshMs` while it is visible, and when it becomes visible
 * after its last read is that old. `readAt` holds the time of the last
 * settled read, on the schedule's clock.
 */
export function useConfigurationRefresh(
  refresh: () => void,
  readAt: RefObject<number>,
  schedule: ConfigurationSchedule,
): void {
  useEffect(() => {
    const stopEvery = schedule.every(() => {
      if (schedule.visible()) refresh();
    }, configurationRefreshMs);
    const stopVisibility = schedule.onVisibilityChange(() => {
      if (
        schedule.visible() &&
        schedule.now() - readAt.current >= configurationRefreshMs
      )
        refresh();
    });
    return () => {
      stopEvery();
      stopVisibility();
    };
  }, [refresh, readAt, schedule]);
}
