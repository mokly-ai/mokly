import { useEffect, useRef } from "react";

import type { ApiError } from "../../api/errors";
import { getThread } from "../../data/threads";
import type { Thread } from "../../data/threads";
import { useResource } from "../../data/use-resource";

import type { ProjectThreads } from "./scope";

/** What the address of a thread leads to, for the route that opens it. */
export type AddressedThread =
  /** The address names no thread. */
  | { kind: "none" }
  | { kind: "reading" }
  | { kind: "ready"; thread: Thread }
  /** No thread of the project that this reader can read has the short ID. */
  | { kind: "missing" }
  | { kind: "failed"; error: ApiError; retry: () => void };

/** A read of a thread that says that the reader has no such thread. */
const missing: readonly string[] = [
  "not-found",
  "permission-denied",
  "scope-missing",
  "validation-failed",
];

/**
 * The thread that an address names by its short ID: the row of the followed
 * list, which a change of the thread moves, or the thread's own read for one
 * that the list does not hold, such as an archived one. A thread that leaves
 * the list, as Archive makes it, stays the last one that the address showed.
 */
export function useAddressedThread(
  projectId: string,
  shortId: string | undefined,
  threads: ProjectThreads,
): AddressedThread {
  const key = projectId + ":" + (shortId ?? "");
  const last = useRef<{ key: string; thread: Thread }>(undefined);
  const listed =
    threads.state.status === "ready" && shortId !== undefined
      ? threads.state.value.find((thread) => thread.shortId === shortId)
      : undefined;
  const held =
    listed ?? (last.current?.key === key ? last.current.thread : undefined);
  const own = useResource(
    () => getThread(projectId, shortId ?? ""),
    "viewer-thread:" + key,
    shortId !== undefined && held === undefined,
  );
  const thread =
    held ?? (own.state.status === "ready" ? own.state.value : undefined);
  useEffect(() => {
    if (thread) last.current = { key, thread };
  }, [key, thread]);
  if (shortId === undefined) return { kind: "none" };
  if (thread) return { kind: "ready", thread };
  if (own.state.status !== "error") return { kind: "reading" };
  const { error } = own.state;
  return missing.includes(error.reason)
    ? { kind: "missing" }
    : { kind: "failed", error, retry: own.reload };
}
