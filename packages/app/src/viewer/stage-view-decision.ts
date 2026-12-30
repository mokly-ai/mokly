import type { ApiError } from "../api/errors";
import type { Build, Workspace, Project } from "../api/types";
import type { Resource } from "../data/use-resource";

import type { ClosedPullRequestState } from "./resolution";
import { workspaceRole } from "./workspace-role";
import type { WorkspaceRole } from "./workspace-role";

/** The card an unpublished address needs once its project is known. */
export type UnpublishedStage =
  /**
   * A pull request that is closed or merged, with no build still running. It
   * gets no new build, so the card names how it closed and offers the
   * command palette.
   */
  | { kind: "closed-pull-request"; state: ClosedPullRequestState }
  /**
   * An open pull request from a fork. No build runs for it, so the card names
   * the fact, says what the reader can do instead and offers the command palette.
   */
  | { kind: "fork-pull-request" }
  | { kind: "pending-workspace" }
  | { kind: "unreadable-workspace"; error: ApiError }
  | { kind: "plan-required"; canUpgrade: boolean }
  /**
   * Nothing to show: a reader without member access, a deployment without
   * view sandboxes, or a project with no reference. The pill opens the
   * command palette, so the card has no action.
   */
  | { kind: "nothing" };

/** What the address told of the pull request it names, if it names one. */
export interface UnpublishedReader {
  /**
   * How the pull request the address names closed, when it is closed or
   * merged. It gets no new build, so it has a card of its own.
   */
  closed: ClosedPullRequestState | undefined;
  /**
   * Whether the pull request the address names comes from a fork. No build
   * runs for it, so it has a card of its own.
   */
  fork: boolean;
}

/** An address that told nothing of a pull request. */
const unknownReader: UnpublishedReader = { closed: undefined, fork: false };

/**
 * Choose an unpublished card without briefly offering a refused action, in
 * the order `viewer-builds.md` gives it once no view sandbox, build or failed
 * publication answers for the reference. A closed or merged pull request
 * names how it closed, and then an open one from a fork names that, for
 * every project and plan. The Team card comes next whenever the plan refuses
 * publishing, for a branch and for an open pull request of the project's
 * repository alike, under the workspace-role rule. Otherwise there is
 * nothing to show.
 */
export function unpublishedStage(
  project: Project,
  workspace: Resource<Workspace>,
  isPullRequest: boolean,
  reader: UnpublishedReader = unknownReader,
): UnpublishedStage {
  if (isPullRequest && reader.closed) {
    return { kind: "closed-pull-request", state: reader.closed };
  }
  if (isPullRequest && reader.fork) return { kind: "fork-pull-request" };
  if (!project.publishingAllowed) {
    const role = workspaceRole(workspace);
    if (role.kind === "pending") return { kind: "pending-workspace" };
    if (role.kind === "unreadable") {
      return { kind: "unreadable-workspace", error: role.error };
    }
    return { kind: "plan-required", canUpgrade: role.kind === "owner" };
  }
  return { kind: "nothing" };
}

/**
 * The workspace read that replaces a build's plan refusal, when it failed.
 * The refusal chooses owner or other copy by the same workspace-role rule
 * as the empty stage, so a read that failed for another reason than
 * `not-found` gives way to that read's own Try again: the reader may be an
 * owner, and an owner is never told to ask an owner.
 */
export function planRefusalFailure(
  build: Build | undefined,
  role: WorkspaceRole,
): ApiError | undefined {
  if (role.kind !== "unreadable") return undefined;
  return build?.failure?.cause === "plan-required" ? role.error : undefined;
}
