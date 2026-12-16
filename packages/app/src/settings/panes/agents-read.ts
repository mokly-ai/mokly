import type { AgentLogin } from "../../api/types";
import type { Resource } from "../../data/use-resource";

/**
 * What an Agents pane reads. A deployment without the key that seals logins
 * answers the logins read with `operation-unavailable`, which is no failure
 * of the pane: the pane says that logins open soon, and the rest of it
 * shows.
 */
export type LoginsAnswer = AgentLogin[] | "unavailable";

/** The logins read, with an unavailable answer as a settled one. */
export function loginsAnswer(
  read: Resource<AgentLogin[]>,
): Resource<LoginsAnswer> {
  if (read.status === "error" && read.error.reason === "operation-unavailable")
    return { status: "ready", value: "unavailable" };
  return read;
}

/** The ready value of a read, in the shape that `shape` gives it. */
export function readAs<T, U>(
  read: Resource<T>,
  shape: (value: T) => U,
): Resource<U> {
  return read.status === "ready"
    ? { status: "ready", value: shape(read.value) }
    : read;
}

/**
 * Three reads as one, in their order: failed when any of them failed, with
 * the first failure, else waiting while any of them waits, else ready with
 * every value. A pane that waits for them together shows once, whole.
 */
export function jointRead<A, B, C>(
  a: Resource<A>,
  b: Resource<B>,
  c: Resource<C>,
): Resource<[A, B, C]> {
  for (const read of [a, b, c]) if (read.status === "error") return read;
  if (a.status === "ready" && b.status === "ready" && c.status === "ready")
    return { status: "ready", value: [a.value, b.value, c.value] };
  return { status: "loading" };
}
