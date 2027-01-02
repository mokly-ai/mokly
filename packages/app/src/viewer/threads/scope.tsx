import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import type { ApiError } from "../../api/errors";
import { browserSchedule } from "../../data/agent-reader";
import { liveClient } from "../../data/live-client";
import { watchThreads } from "../../data/thread-watch";
import type {
  ThreadsShown,
  ThreadWatch,
  ThreadWatchInput,
} from "../../data/thread-watch";
import { everyThread, updateThread } from "../../data/threads";
import type { Thread, ThreadChange } from "../../data/threads";
import type { Resource } from "../../data/use-resource";

/** The control of one thread's row that is open. */
export interface ThreadControl {
  kind: "menu" | "rename" | "branch";
  /** The thread's ID. */
  thread: string;
}

/** The threads of the project that the pages follow. */
export interface ProjectThreads {
  /** The active threads, the newest activity first. */
  state: Resource<readonly Thread[]>;
  /** How many reads of the list succeeded, so that another read can follow. */
  listReads: number;
  /** The refusal of the last change of a thread, by the thread's ID. */
  failures: ReadonlyMap<string, ApiError>;
  refresh: () => void;
  /** Show the thread that a write answered. */
  put: (thread: Thread) => void;
  /** Change a thread, which shows the change at once. */
  change: (threadId: string, change: ThreadChange) => void;
  /** The open control of a row, which a change of the bar's host keeps. */
  control: ThreadControl | undefined;
  setControl: (control: ThreadControl | undefined) => void;
}

/** The parts of the watch that a test replaces. */
export type ThreadsParts = Pick<
  ThreadWatchInput,
  "reads" | "schedule" | "live"
>;

const browserParts: ThreadsParts = {
  reads: { everyThread, updateThread },
  schedule: browserSchedule,
  live: liveClient,
};

const loading: ThreadsShown = {
  threads: { status: "loading" },
  listReads: 0,
  failures: new Map(),
};

interface Scope {
  /** The project that the scope follows. */
  followed: string | undefined;
  follow: (projectId: string | undefined) => void;
  threads: ProjectThreads;
}

const Context = createContext<Scope | undefined>(undefined);

/**
 * Follows the threads of the open project while the reader is in the pages of
 * projects, so a move to another thread keeps the list on screen. The layout
 * route of `[workspace]/[project]` mounts this scope. The viewer says which
 * project it follows, once it has read the project.
 */
export function ProjectThreadsScope({
  reader,
  parts = browserParts,
  children,
}: {
  /** The signed-in reader's ID, or undefined while nobody is known to be. */
  reader: string | undefined;
  parts?: ThreadsParts;
  children: ReactNode;
}) {
  const [projectId, follow] = useState<string>();
  const key = reader && projectId && reader + ":" + projectId;
  const [held, setHeld] = useState<{ key: string; shown: ThreadsShown }>();
  const [opened, setOpened] = useState<{
    key: string | undefined;
    control: ThreadControl | undefined;
  }>();
  const owner = useRef<{ key: string; watch: ThreadWatch }>(undefined);
  const used = useRef(parts);
  used.current = parts;
  useEffect(() => {
    if (!key || !projectId) return;
    const watch = watchThreads({
      projectId,
      ...used.current,
      show: (shown) => setHeld({ key, shown }),
    });
    owner.current = { key, watch };
    return () => {
      watch.stop();
      owner.current = undefined;
    };
  }, [key, projectId]);

  // A write can answer after the reader opened another project, whose list
  // must not take the thread, so each function reaches its own project alone.
  const own = useCallback(
    () => (owner.current?.key === key ? owner.current?.watch : undefined),
    [key],
  );
  const refresh = useCallback(() => own()?.refresh(), [own]);
  const put = useCallback((thread: Thread) => own()?.put(thread), [own]);
  const change = useCallback(
    (threadId: string, wanted: ThreadChange) =>
      void own()?.change(threadId, wanted),
    [own],
  );
  const setControl = useCallback(
    (control: ThreadControl | undefined) => setOpened({ key, control }),
    [key],
  );
  const shown = key !== undefined && held?.key === key ? held.shown : loading;
  const control = opened?.key === key ? opened?.control : undefined;
  const scope = useMemo(
    (): Scope => ({
      followed: projectId,
      follow,
      threads: {
        state: shown.threads,
        listReads: shown.listReads,
        failures: shown.failures,
        refresh,
        put,
        change,
        control,
        setControl,
      },
    }),
    [projectId, shown, refresh, put, change, control, setControl],
  );
  return <Context.Provider value={scope}>{children}</Context.Provider>;
}

const none: ProjectThreads = {
  state: loading.threads,
  listReads: loading.listReads,
  failures: loading.failures,
  refresh: () => undefined,
  put: () => undefined,
  change: () => undefined,
  control: undefined,
  setControl: () => undefined,
};

/**
 * Follow the threads of one project, or of none for a reader without threads.
 * Outside the scope, and until the scope follows this project, the list loads.
 */
export function useProjectThreads(
  projectId: string | undefined,
): ProjectThreads {
  const scope = useContext(Context);
  const follow = scope?.follow;
  useEffect(() => {
    follow?.(projectId);
  }, [projectId, follow]);
  return scope && projectId !== undefined && scope.followed === projectId
    ? scope.threads
    : none;
}
