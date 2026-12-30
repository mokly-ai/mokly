import type {
  Project,
  Publication,
  PullRequest,
  Session,
} from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { refusesThreads } from "../../data/thread-watch";
import type { Thread } from "../../data/threads";
import { provesAccess } from "../member-access";

import type { ProjectThreads } from "./scope";

/**
 * The project whose threads the viewer follows for this reader, or nothing:
 * a signed-in reader of a project with a linked repository, because every
 * thread has a branch of it. The server refuses the list to a reader without
 * member access. An answer of the previous release names no default branch.
 */
export function followedProject(
  session: Session | undefined,
  project: Project,
): string | undefined {
  const branch = (project.defaultBranch as string | null | undefined) ?? null;
  return session && branch !== null ? project.id : undefined;
}

/**
 * Whether the viewer has the Threads panel: for a reader with member access.
 * Where the session and the project prove none, such as for a reviewer of one
 * public project, the list's own answer does, so the panel shows after it.
 */
export function showsThreads(
  session: Session | undefined,
  project: Project,
  state: ProjectThreads["state"],
): boolean {
  if (followedProject(session, project) === undefined) return false;
  if (state.status === "error" && refusesThreads(state.error)) return false;
  return state.status === "ready" || provesAccess(session, project);
}

/**
 * The branch of the repository that the viewer shows: the branch that the
 * address names, or the branch of the publication that it names. A pull
 * request shows its head branch, except one of a fork, whose branch is in
 * another repository, and one that no read has given.
 */
export function branchOf(
  ref: PublicationRef | undefined,
  publication: Publication | undefined,
  pullRequest: PullRequest | undefined,
): string | undefined {
  if (ref === undefined)
    return publication?.pullRequest === null
      ? (publication.branch ?? undefined)
      : undefined;
  if (ref.kind === "branch") return ref.name;
  return pullRequest?.number === ref.number && !pullRequest.fork
    ? pullRequest.branch
    : undefined;
}

/** The active thread of a branch, which has at most one. */
export function threadOfBranch(
  state: ProjectThreads["state"],
  branch: string | undefined,
): Thread | undefined {
  if (state.status !== "ready" || branch === undefined) return undefined;
  return state.value.find((thread) => thread.branch === branch);
}
