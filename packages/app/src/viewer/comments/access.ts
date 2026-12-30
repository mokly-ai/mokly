import type { Project, Session } from "../../api/types";
import type { CommentThread } from "../../data/comments";
import type { Resource } from "../../data/use-resource";
import { needsProbe } from "../agent-access";

/**
 * Whether the reader sees comments: `shown`, `probing` while the first list
 * read is the probe of member access and nothing shows yet, or `hidden`.
 */
export type CommentsAccess = "shown" | "probing" | "hidden";

/** The list reads that say that this reader has no member access here. */
const refusals: readonly string[] = ["not-found", "scope-missing"];

/**
 * What the probe of member access says: the first list read of a reader of a
 * public project whose member access no read proves. `undefined` while it
 * reads, and while no list read runs.
 */
export function probeAnswer(
  list: Resource<readonly CommentThread[]> | undefined,
): "member" | "none" | undefined {
  if (list?.status === "ready") return "member";
  if (list?.status !== "error") return undefined;
  return refusals.includes(list.error.reason) ? "none" : undefined;
}

/**
 * Decide whether the viewer shows comments, as `screen-comments-viewer.md`
 * gives it. A thread needs a commit, so comments show on the stored screens of
 * a commit and on the live screens of a view sandbox, once the stage names
 * their commit. The stage of an agent branch, whose live screens have no
 * commit and whose stored screens are its start branch's, has none. A reader
 * who is not signed in has no member access, and no list read runs for one. Member access shows them: the project and the session reads prove it, and so does
 * a readable private project. On a public project where neither proves it,
 * the first list read is the probe, and `probe` gives its answer.
 */
export function commentsAccess(input: {
  /** Absent for a reader who is not signed in. */
  session: Session | undefined;
  project: Project;
  /** The commit of the shown screens, stored or live, or none. */
  commit: string | null | undefined;
  /** Whether the stage is an agent branch's stage. */
  agentStage: boolean;
  probe: "member" | "none" | undefined;
}): CommentsAccess {
  const { commit, probe } = input;
  if (commit === null || commit === undefined) return "hidden";
  if (input.agentStage || input.session === undefined) return "hidden";
  if (!needsProbe(input.session, input.project)) return "shown";
  if (probe === "member") return "shown";
  return probe === "none" ? "hidden" : "probing";
}
