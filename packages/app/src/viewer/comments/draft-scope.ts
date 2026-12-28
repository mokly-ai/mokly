import type { ThreadWatchScope } from "../../data/use-comment-thread-watch";

/** The same thread scope across stored and live delivery of one commit. */
export function commentDraftScope(
  readerId: string | undefined,
  scope: Omit<ThreadWatchScope, "entry"> | undefined,
  commit: string | undefined,
  screen: string | undefined,
): string {
  const reference = scope?.reference;
  return JSON.stringify([
    readerId,
    scope?.projectId,
    scope?.branch,
    reference?.kind,
    reference?.kind === "branch" ? reference.name : reference?.number,
    commit,
    screen,
  ]);
}
