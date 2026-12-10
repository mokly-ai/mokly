import { useEffect, useRef } from "react";

import type { AgentWatchSchedule } from "../../data/agent-reader";

/** The browser's clock and signals that the read again of the project takes. */
export interface SpentRecheckSchedule extends AgentWatchSchedule {
  /** Call `change` each time the window gets focus. */
  onFocus: (change: () => void) => () => void;
}

/**
 * How often a shown spent notice reads the project again. An owner can raise
 * the limit in another tab, and a Free pool resets at a time that no single
 * timer can wait for, so the notice asks once a minute, as the latest offer
 * does.
 */
export const spentRecheckIntervalMs = 60_000;

/**
 * While a spent notice shows, read the project again on window focus, when
 * the tab becomes visible, and once a minute, each only in a visible tab.
 * Answers how to stop.
 */
export function watchSpentRecheck(
  recheck: () => void,
  schedule: SpentRecheckSchedule,
): () => void {
  let stopped = false;
  // Each source calls with no argument, so a browser event never reaches it.
  const ask = () => {
    if (!stopped && schedule.visible()) recheck();
  };
  const stopTimer = schedule.every(ask, spentRecheckIntervalMs);
  const stopVisible = schedule.onVisibilityChange(() => ask());
  const stopFocus = schedule.onFocus(() => ask());
  return () => {
    stopped = true;
    stopTimer();
    stopVisible();
    stopFocus();
  };
}

const browser: SpentRecheckSchedule = {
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
  onFocus(change) {
    if (typeof window === "undefined") return () => undefined;
    window.addEventListener("focus", change);
    return () => window.removeEventListener("focus", change);
  },
};

/** `watchSpentRecheck` for the lifetime of one shown spent notice. */
export function useSpentRecheck(recheck: () => void): void {
  const latest = useRef(recheck);
  useEffect(() => {
    latest.current = recheck;
  });
  useEffect(() => watchSpentRecheck(() => latest.current(), browser), []);
}
