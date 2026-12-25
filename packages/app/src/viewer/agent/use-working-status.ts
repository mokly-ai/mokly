import { useEffect, useMemo, useRef, useState } from "react";

import type { AgentFollowState } from "../../data/agent-follow-state";

import { agentCopy } from "./copy";
import { shownRun, works } from "./working";

/**
 * How long the tab's status stands empty before it says a run, so a screen
 * reader finds the status before its word, also in a tab that just opened.
 */
const emptyMs = 100;

/**
 * How long the status keeps its word. It then empties, so a reader who opens
 * the sheet or moves through the tab later finds the word only in the log.
 */
const saidMs = 5_000;

/**
 * What the Agent tab's status says: "Working" once for each run that starts
 * while the shown session's log shows, and nothing otherwise. A run that the
 * log already holds when the tab or the session opens is not said, because the
 * reader finds it in the log. The one exception is the first run of a session
 * that this page started, whose IDs `started` gives: the reader sent its
 * message, and the log opens after that.
 */
export function useWorkingStatus(
  follow: AgentFollowState | undefined,
  started: readonly (string | undefined)[],
): string | undefined {
  const events = follow?.events;
  const session =
    follow?.sessions.status === "ready" && follow.caughtUp !== undefined
      ? follow.sessions.value.find(({ id }) => id === follow.caughtUp)
      : undefined;
  const log =
    events !== undefined &&
    events.sessionId === session?.id &&
    events.state.status === "ready"
      ? events.state.value
      : undefined;
  const id = log && session?.id;
  const waits = works(session);
  const run = useMemo(() => log && shownRun(log, waits), [log, waits]);

  const [says, setSays] = useState(false);
  const own = useRef(started);
  useEffect(() => {
    own.current = started;
  });
  const opened = useRef<string>(undefined);
  // The last run of each session whose log showed.
  const known = useRef(new Map<string, string | undefined>());
  useEffect(() => {
    const opens = opened.current !== id;
    opened.current = id;
    if (id === undefined) return;
    const first = !known.current.has(id);
    const last = known.current.get(id);
    known.current.set(id, run ?? last);
    if (run === undefined || run === last) return;
    if (opens && !(first && own.current.includes(id))) return;
    const say = setTimeout(() => setSays(true), emptyMs);
    const end = setTimeout(() => setSays(false), emptyMs + saidMs);
    return () => {
      clearTimeout(say);
      clearTimeout(end);
      setSays(false);
    };
  }, [id, run]);
  return says ? agentCopy.working : undefined;
}
