import { useCallback, useEffect, useRef, useState } from "react";

import { browserSchedule } from "./agent-reader";
import { getThread, listScreenThreads } from "./comments";
import type { Comment, Thread } from "./comments";
import { liveClient } from "./live-client";
import { watchThreads } from "./thread-watch";
import type { ThreadWatch, ThreadWatchInput } from "./thread-watch";
import type { Resource } from "./use-resource";

/** The screen whose threads the watch follows. */
export type ThreadWatchScope = Pick<
  ThreadWatchInput,
  "projectId" | "publicationId" | "branch" | "entry"
>;

/** What the viewer reads of the watch of one screen's threads. */
export interface ThreadWatchRead {
  /** The threads of the screen, or nothing while no watch runs. */
  state: Resource<readonly Thread[]> | undefined;
  refresh: () => void;
  refreshThread: (threadId: string) => Promise<Thread | undefined>;
  put: (thread: Thread) => void;
  putComment: (threadId: string, comment: Comment) => Promise<unknown>;
}

/** The parts of the watch that the hook passes in, which a test replaces. */
export type ThreadWatchParts = Pick<
  ThreadWatchInput,
  "reads" | "schedule" | "live"
>;

const browserParts: ThreadWatchParts = {
  reads: { listScreenThreads, getThread },
  schedule: browserSchedule,
  live: liveClient,
};

/**
 * Call once in the viewer: the one watch of the shown screen's threads, while
 * `scope` names one. A change of the scope stops the watch and starts another,
 * and the state of the old scope never shows beside the new one.
 */
export function useThreadWatch(
  scope: ThreadWatchScope | undefined,
  parts: ThreadWatchParts = browserParts,
): ThreadWatchRead {
  const key = scope === undefined ? undefined : JSON.stringify(scope);
  const [held, setHeld] = useState<{
    key: string;
    state: Resource<readonly Thread[]>;
  }>();
  const owner = useRef<{ key: string; watch: ThreadWatch }>(undefined);
  const scoped = useRef(scope);
  scoped.current = scope;
  const used = useRef(parts);
  used.current = parts;

  useEffect(() => {
    const current = scoped.current;
    if (key === undefined || current === undefined) return;
    const watch = watchThreads({
      ...current,
      ...used.current,
      show: (state) => setHeld({ key, state }),
    });
    const entry = { key, watch };
    owner.current = entry;
    return () => {
      watch.stop();
      if (owner.current === entry) owner.current = undefined;
    };
  }, [key]);

  const own = useCallback(() => {
    const current = owner.current;
    return current !== undefined && current.key === key
      ? current.watch
      : undefined;
  }, [key]);
  const refresh = useCallback(() => own()?.refresh(), [own]);
  const refreshThread = useCallback(
    (threadId: string) =>
      own()?.refreshThread(threadId) ?? Promise.resolve(undefined),
    [own],
  );
  const put = useCallback((thread: Thread) => own()?.put(thread), [own]);
  const putComment = useCallback(
    (threadId: string, comment: Comment) =>
      own()?.putComment(threadId, comment) ?? Promise.resolve(),
    [own],
  );

  const state =
    key === undefined
      ? undefined
      : held?.key === key
        ? held.state
        : { status: "loading" as const };
  return { state, refresh, refreshThread, put, putComment };
}
