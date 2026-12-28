import { useCallback, useEffect, useRef, useState } from "react";

import { browserSchedule } from "./agent-reader";
import { watchCommentThreads } from "./comment-thread-watch";
import type {
  CommentThreadWatch,
  CommentThreadWatchInput,
} from "./comment-thread-watch";
import { getCommentThread, listScreenCommentThreads } from "./comments";
import type { Comment, CommentThread } from "./comments";
import { liveClient } from "./live-client";
import type { Resource } from "./use-resource";

/** The screen whose threads the watch follows. */
export type ThreadWatchScope = Pick<
  CommentThreadWatchInput,
  "projectId" | "reference" | "branch" | "entry"
>;

/** What the viewer reads of the watch of one screen's threads. */
export interface ThreadWatchRead {
  /** The threads of the screen, or nothing while no watch runs. */
  state: Resource<readonly CommentThread[]> | undefined;
  refresh: () => void;
  refreshThread: (threadId: string) => Promise<CommentThread | undefined>;
  put: (thread: CommentThread) => void;
  startComment: (threadId: string) => (comment: Comment) => Promise<unknown>;
}

/** The parts of the watch that the hook passes in, which a test replaces. */
export type ThreadWatchParts = Pick<
  CommentThreadWatchInput,
  "reads" | "schedule" | "live"
>;

const browserParts: ThreadWatchParts = {
  reads: { listScreenCommentThreads, getCommentThread },
  schedule: browserSchedule,
  live: liveClient,
};

/**
 * Call once in the viewer: the one watch of the shown screen's threads, while
 * `scope` names one. A change of the scope stops the watch and starts another,
 * and the state of the old scope never shows beside the new one.
 */
export function useCommentThreadWatch(
  scope: ThreadWatchScope | undefined,
  parts: ThreadWatchParts = browserParts,
): ThreadWatchRead {
  const key = scope === undefined ? undefined : JSON.stringify(scope);
  const [held, setHeld] = useState<{
    key: string;
    state: Resource<readonly CommentThread[]>;
  }>();
  const owner = useRef<{ key: string; watch: CommentThreadWatch }>(undefined);
  const scoped = useRef(scope);
  scoped.current = scope;
  const used = useRef(parts);
  used.current = parts;

  useEffect(() => {
    const current = scoped.current;
    if (key === undefined || current === undefined) return;
    const watch = watchCommentThreads({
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
  const put = useCallback((thread: CommentThread) => own()?.put(thread), [own]);
  const startComment = useCallback(
    (threadId: string) =>
      own()?.startComment(threadId) ?? (() => Promise.resolve()),
    [own],
  );

  const state =
    key === undefined
      ? undefined
      : held?.key === key
        ? held.state
        : { status: "loading" as const };
  return { state, refresh, refreshThread, put, startComment };
}
