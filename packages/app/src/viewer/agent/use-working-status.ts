import { useCallback, useEffect, useRef, useState } from "react";

import type { AgentBranchCreated } from "../../data/agent-branches";
import type {
  AgentFollowState,
  AgentFollowWrite,
} from "../../data/agent-follow-state";

import { agentCopy } from "./copy";
import { workingStarts } from "./working-starts";
import type { WorkingStarts } from "./working-starts";

/**
 * How long the status stands empty before its word, so that a screen reader
 * finds the status first, and hears a start that follows another one.
 */
const emptyMs = 100;

/**
 * How long the status keeps its word. It then empties, so a reader who opens
 * the sheet or moves through the tab later finds the word only in the log.
 */
const saidMs = 5_000;

/**
 * The starts of work of the viewer's Agent tab, which outlive the tab's
 * content, and the follow's `apply`, through which they hear the writes of the
 * tab. `started` is what a start from the default branch or the New branch
 * dialog made.
 */
export function useWorkingStarts(
  apply: (write: AgentFollowWrite) => void,
  started: AgentBranchCreated | undefined,
) {
  const [starts] = useState(workingStarts);
  useEffect(() => {
    if (started) starts.wrote({ kind: "start", answer: started });
  }, [starts, started]);
  const write = useCallback(
    (made: AgentFollowWrite) => {
      starts.wrote(made);
      apply(made);
    },
    [starts, apply],
  );
  return { starts, apply: write };
}

/**
 * What the status of the mounted Agent tab says: "Working" for each start of
 * work that `starts` finds in the follow's complete reads, and nothing
 * otherwise. A tab that mounts again beside a log that the follow still reads
 * asks for one read, so that work which starts later is not taken for work
 * that was there before.
 */
export function useWorkingStatus(
  starts: WorkingStarts | undefined,
  follow: AgentFollowState | undefined,
  refresh: () => void,
): string | undefined {
  const [says, setSays] = useState(false);
  const opened = useRef<{ sessionId: string | undefined }>(undefined);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const sessionId = follow?.events?.sessionId;
  const settled = follow?.settled;
  useEffect(() => {
    const empty = () => {
      for (const timer of timers.current.splice(0)) clearTimeout(timer);
      setSays(false);
    };
    if (opened.current?.sessionId !== sessionId || !opened.current) {
      opened.current = { sessionId };
      empty();
      starts?.open(settled);
      if (settled) refresh();
      return;
    }
    if (!settled || !starts?.read(settled)) return;
    empty();
    timers.current = [
      setTimeout(() => setSays(true), emptyMs),
      setTimeout(() => setSays(false), emptyMs + saidMs),
    ];
  }, [starts, sessionId, settled, refresh]);
  useEffect(
    () => () => {
      for (const timer of timers.current.splice(0)) clearTimeout(timer);
      opened.current = undefined;
    },
    [],
  );
  return says ? agentCopy.working : undefined;
}
