import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";

import type { AgentWatchSchedule } from "./agent-reader";
import type { LiveClient, LiveState } from "./live-client";
import type {
  everyThread,
  Thread,
  ThreadChange,
  updateThread,
} from "./threads";
import type { Resource } from "./use-resource";

/** What the app shows of a project's threads. */
export interface ThreadsShown {
  /** The active threads, the newest activity first. */
  threads: Resource<readonly Thread[]>;
  /** How many reads of the list succeeded, so that another read can follow. */
  listReads: number;
  /** The refusal of the last change of a thread, by the thread's ID. */
  failures: ReadonlyMap<string, ApiError>;
}

export interface ThreadWatchInput {
  projectId: string;
  reads: {
    everyThread: typeof everyThread;
    updateThread: typeof updateThread;
  };
  schedule: AgentWatchSchedule;
  live: LiveClient;
  show: (shown: ThreadsShown) => void;
}

export interface ThreadWatch {
  /** Read the list again, such as after a failed read. */
  refresh: () => void;
  /** Show the thread that a write answered, and read the list again. */
  put: (thread: Thread) => void;
  /**
   * Change one thread. The change shows at once, and a refusal takes it back
   * and stands in `failures` until the next change of the thread.
   */
  change: (threadId: string, change: ThreadChange) => Promise<void>;
  stop: () => void;
}

/** How often a visible tab reads the list while no socket is open. */
const pollIntervalMs = 15_000;

/** A list read that says that this reader has no threads here any more. */
const refusals: readonly string[] = [
  "not-found",
  "permission-denied",
  "scope-missing",
];

/** Whether a failed read says that the reader has no member access. */
export function refusesThreads(error: ApiError): boolean {
  return refusals.includes(error.reason);
}

/** The newest activity first, and then by ID, as the API lists. */
function newestFirst(left: Thread, right: Thread): number {
  const between = Date.parse(right.activityAt) - Date.parse(left.activityAt);
  if (between !== 0) return between;
  return left.id < right.id ? -1 : 1;
}

/** The thread as it shows while a change of it runs. */
function changed(thread: Thread, change: ThreadChange | undefined): Thread {
  if (change === undefined) return thread;
  const { title = thread.title, branch = thread.branch, archived } = change;
  const archivedAt =
    archived === undefined
      ? thread.archivedAt
      : archived
        ? new Date().toISOString()
        : null;
  return { ...thread, title, branch, archivedAt };
}

/**
 * Follow the active threads of a project: the list, the notices of the
 * project, and the poll while no socket is open. The answer of a write wins
 * over a list read that started before it, and starts one more, because the
 * answers of two writes can arrive in the other order. A read that fails after
 * a good one keeps the list, and the poll reads it again. A reader whom the
 * first read refuses hears no notice and polls nothing.
 */
export function watchThreads(input: ThreadWatchInput): ThreadWatch {
  const { projectId, reads, schedule, live, show } = input;
  let listed: Resource<readonly Thread[]> = { status: "loading" };
  /** The answers of writes that no later list read covers. */
  const written = new Map<string, { thread: Thread; at: number }>();
  /** The change that runs on a thread, the newest one alone. */
  const running = new Map<string, ThreadChange>();
  const failures = new Map<string, ApiError>();
  let clock = 0;
  let listReads = 0;
  let stopped = false;
  let reading = false;
  let queued = false;
  let behind = false;
  let socket: LiveState = "down";
  let leaveLive: (() => void) | undefined;

  function shown(): Resource<readonly Thread[]> {
    if (listed.status !== "ready") return listed;
    const held = new Map(listed.value.map((thread) => [thread.id, thread]));
    for (const { thread } of written.values()) held.set(thread.id, thread);
    const threads = [...held.values()]
      .map((thread) => changed(thread, running.get(thread.id)))
      .filter((thread) => thread.archivedAt === null);
    return { status: "ready", value: threads.sort(newestFirst) };
  }

  function update() {
    if (stopped) return;
    show({ threads: shown(), listReads, failures: new Map(failures) });
  }

  async function readList(): Promise<void> {
    if (stopped) return;
    if (reading) {
      queued = true;
      return;
    }
    reading = true;
    behind = false;
    const started = (clock += 1);
    try {
      const { items } = await reads.everyThread(projectId);
      listed = { status: "ready", value: items };
      listReads += 1;
      for (const [id, { at }] of written) if (at < started) written.delete(id);
      follow();
    } catch (caught) {
      const error = asApiError(caught) ?? unexpectedError();
      behind = !refusesThreads(error);
      if (listed.status !== "ready" || !behind)
        listed = { status: "error", error };
    }
    reading = false;
    update();
    if (!queued) return;
    queued = false;
    void readList();
  }

  function put(thread: Thread) {
    written.set(thread.id, { thread, at: (clock += 1) });
    update();
    void readList();
  }

  async function change(threadId: string, wanted: ThreadChange): Promise<void> {
    running.set(threadId, wanted);
    failures.delete(threadId);
    update();
    const newest = () => running.get(threadId) === wanted;
    try {
      const thread = await reads.updateThread(projectId, threadId, wanted);
      if (newest()) running.delete(threadId);
      put(thread);
    } catch (caught) {
      if (!newest()) return;
      running.delete(threadId);
      failures.set(threadId, asApiError(caught) ?? unexpectedError());
      update();
    }
  }

  /** Hear the project's notices, which only a reader of the list gets. */
  function follow() {
    if (stopped) return;
    leaveLive ??= live.subscribe(projectId, {
      kinds: ["thread"],
      onNotice: () => void readList(),
      onResync: () => void readList(),
      onState: (next) => {
        socket = next;
      },
    });
  }

  function poll() {
    const refused = listed.status === "error" && refusesThreads(listed.error);
    if (refused || !schedule.visible()) return;
    if (socket === "down" || behind) void readList();
  }

  const cancelTimer = schedule.every(poll, pollIntervalMs);
  const cancelVisibility = schedule.onVisibilityChange(poll);
  void readList();

  return {
    refresh() {
      if (listed.status === "error") {
        listed = { status: "loading" };
        update();
      }
      void readList();
    },
    put,
    change,
    stop() {
      stopped = true;
      leaveLive?.();
      cancelTimer();
      cancelVisibility();
    },
  };
}
