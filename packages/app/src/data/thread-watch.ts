import { asApiError, unexpectedError } from "../api/errors";
import type { LiveNotice } from "../api/types";

import type { AgentWatchSchedule } from "./agent-reader";
import type {
  Comment,
  getThread,
  listScreenThreads,
  Thread,
  ThreadReference,
} from "./comments";
import { heldThreads } from "./held-threads";
import type { LiveClient, LiveState } from "./live-client";
import { entryHolds, listedPath } from "./thread-entry";
import type { ThreadEntry } from "./thread-entry";
import type { Resource } from "./use-resource";

export interface ThreadWatchInput {
  projectId: string;
  /** The reference of the shown screens and its branch, also for a pull request. */
  reference: ThreadReference;
  branch: string;
  /** The shown entry, whose threads the watch follows. */
  entry: ThreadEntry;
  reads: {
    listScreenThreads: typeof listScreenThreads;
    getThread: typeof getThread;
  };
  schedule: AgentWatchSchedule;
  live: LiveClient;
  show: (threads: Resource<readonly Thread[]>) => void;
}

export interface ThreadWatch {
  /** Read the list again, such as after a failed read. */
  refresh: () => void;
  /**
   * Read one thread again, such as after a delete or a version conflict, and
   * give the answer, or nothing when the read failed.
   */
  refreshThread: (threadId: string) => Promise<Thread | undefined>;
  /** Show the thread that a write answered. */
  put: (thread: Thread) => void;
  /**
   * Note the start of a post or an edit of a comment. The answer shows the
   * comment that the write gave, and reads its thread again.
   */
  startComment: (threadId: string) => (comment: Comment) => Promise<unknown>;
  stop: () => void;
}

/**
 * How often a visible tab reads the list while no socket is open, or while the
 * list is behind.
 */
const pollIntervalMs = 15_000;

/** A list read that says that this reader has no comments here any more. */
const refusals: readonly string[] = ["not-found", "scope-missing"];

/**
 * Follow the threads of one entry of a reference: the list, the notices of
 * its project, and the poll while no socket is open. A read that fails for a
 * while leaves the list behind, and the poll then reads it again. The
 * [reads](../../../../docs/protocol/cloud/screen-comments-notices.md#reads)
 * give the rules.
 */
export function watchThreads(input: ThreadWatchInput): ThreadWatch {
  const { projectId, reference, branch, entry } = input;
  const pullRequest =
    reference.kind === "pull-request" ? reference.number : null;
  const { reads, schedule, live, show } = input;
  const held = heldThreads();
  /** The threads outside the scope or on another screen. */
  const ignored = new Set<string>();
  /** The threads whose notice asked for the list that reads next. */
  let sought = new Set<string>();
  let stopped = false;
  let ready = false;
  let reading = false;
  let queued = false;
  /** Whether a read failed since the start of the last good list read. */
  let behind = false;
  let socket: LiveState = "down";

  function showHeld() {
    if (!stopped && ready) show({ status: "ready", value: held.threads() });
  }

  async function readList(): Promise<void> {
    if (stopped) return;
    if (reading) {
      queued = true;
      return;
    }
    reading = true;
    const wanted = sought;
    sought = new Set();
    behind = false;
    const take = held.startList();
    try {
      const threads = await reads.listScreenThreads(
        projectId,
        reference,
        listedPath(entry),
      );
      take(threads.filter(({ anchor }) => entryHolds(entry, anchor)));
      ready = true;
      for (const id of wanted) if (!held.has(id)) ignored.add(id);
      showHeld();
    } catch (caught) {
      const error = asApiError(caught) ?? unexpectedError();
      const refused = refusals.includes(error.reason);
      if (!refused) {
        behind = true;
        for (const id of wanted) sought.add(id);
      }
      if (!ready || refused) {
        ready = false;
        if (!stopped) show({ status: "error", error });
      }
    }
    reading = false;
    if (!queued) return;
    queued = false;
    void readList();
  }

  async function refreshThread(threadId: string): Promise<Thread | undefined> {
    const take = held.startThread();
    try {
      const thread = await reads.getThread(threadId);
      if (thread.branch !== branch || thread.pullRequest !== pullRequest) {
        ignored.add(threadId);
      } else if (held.has(threadId)) {
        take(thread);
        showHeld();
      } else if (!ignored.has(threadId)) {
        sought.add(threadId);
        void readList();
      }
      return thread;
    } catch (caught) {
      if (asApiError(caught)?.reason === "not-found") {
        held.remove(threadId);
        showHeld();
      } else {
        behind = true;
      }
      return undefined;
    }
  }

  function notice({ id }: LiveNotice) {
    if (!stopped && !ignored.has(id)) void refreshThread(id);
  }

  function poll() {
    if ((socket === "down" || behind) && schedule.visible()) void readList();
  }

  const cancelTimer = schedule.every(poll, pollIntervalMs);
  const cancelVisibility = schedule.onVisibilityChange(poll);
  const leaveLive = live.subscribe(projectId, {
    kinds: ["thread"],
    onNotice: notice,
    onResync: () => void readList(),
    onState: (next) => {
      socket = next;
    },
  });
  void readList();

  return {
    refresh: () => void readList(),
    refreshThread,
    put(thread) {
      held.put(thread);
      if (ready) showHeld();
      else void readList();
    },
    startComment(threadId) {
      const take = held.startComment(threadId);
      return (comment) => {
        take(comment);
        showHeld();
        return refreshThread(threadId);
      };
    },
    stop() {
      stopped = true;
      leaveLive();
      cancelTimer();
      cancelVisibility();
    },
  };
}
