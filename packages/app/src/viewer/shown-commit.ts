import type { Publication, PullRequest } from "../api/types";
import type { PublicationRef } from "../data/publications";

import type { ViewerEntry } from "./entry";
import { publicationReference } from "./entry-parts";
import { stageCommit } from "./stage-commit";

/**
 * The reference and the commit of the screens that the stage shows, which
 * comments and presence take as their scope, as `screen-comments.md` and
 * `live-presence.md` give them. The reference is the one of the address, also
 * when another reference uploaded the shown commit.
 */
export interface ShownCommit {
  reference: PublicationRef;
  /** The branch of the reference: its name, or a pull request's head branch. */
  branch: string;
  /** The pull request of the reference, or null for a branch. */
  pullRequest: number | null;
  /**
   * The commit of the stored or the live screens, or null for screens with no
   * commit of their own: the live screens of an agent branch.
   */
  commit: string | null;
  /** Whether the stage is an agent branch's, whose screens take no comments. */
  agentBranch: boolean;
}

/** The pull request row of the address and the publication, if either names its branch. */
function headBranch(
  number: number,
  row: Pick<PullRequest, "number" | "branch"> | undefined,
  publication: Publication | undefined,
): string | undefined {
  if (row?.number === number) return row.branch;
  if (publication?.pullRequest?.number === number)
    return publication.branch ?? undefined;
  return undefined;
}

function onReference(
  reference: PublicationRef | undefined,
  commit: string | null,
  row: Pick<PullRequest, "number" | "branch"> | undefined,
  publication?: Publication,
): ShownCommit | null | undefined {
  if (reference === undefined) return null;
  if (reference.kind === "branch")
    return {
      reference,
      branch: reference.name,
      pullRequest: null,
      commit,
      agentBranch: false,
    };
  const branch = headBranch(reference.number, row, publication);
  if (branch === undefined) return undefined;
  return {
    reference,
    branch,
    pullRequest: reference.number,
    commit,
    agentBranch: false,
  };
}

/**
 * What the stage shows: `undefined` while the address resolves or while the
 * head branch of the address's pull request is not read yet, `null` while the
 * stage shows no screens, or the reference and the commit of its screens,
 * which `stageCommit` gives: the commit of stored screens, and of the live
 * screens of a view sandbox, pinned or checked out, and none before its first
 * checkout. Live screens over stored screens name what the stored screens
 * named, so their comment drafts stay. An agent branch keeps its own name, also while its stage shows the
 * stored screens of its start branch, and its live screens give no commit.
 */
export function shownCommit(input: {
  entry: ViewerEntry;
  /** The reference that the viewer shows, from `shownRef`. */
  reference: PublicationRef | undefined;
  /** The pull request row that the address names, once it is read. */
  pullRequest: Pick<PullRequest, "number" | "branch"> | undefined;
}): ShownCommit | null | undefined {
  const { entry, reference, pullRequest } = input;
  const commit = stageCommit(entry, undefined) ?? null;
  switch (entry.kind) {
    case "loading":
    case "redirect":
      return undefined;
    case "agent-branch": {
      const { stage } = entry;
      if (stage.kind !== "live" && stage.kind !== "publication") return null;
      const name = entry.branch.name;
      return {
        reference: { kind: "branch", name },
        branch: name,
        pullRequest: null,
        commit,
        agentBranch: true,
      };
    }
    case "publication": {
      const { publication } = entry;
      if (publication.state !== "ready") return null;
      const ref = reference ?? publicationReference(publication);
      return onReference(ref, commit, pullRequest, publication);
    }
    case "view-sandbox":
      if (entry.sandbox.kind !== "live" || commit === null) return null;
      return onReference(
        reference ?? entry.reference,
        commit,
        pullRequest,
        entry.stored,
      );
    default:
      return null;
  }
}

/**
 * What a view sandbox that starts opens: its pinned commit, or the commit of
 * its first checkout, on the address's reference, while the stage shows no
 * screens. `null` when the stage opens no known commit.
 */
export function startingCommit(input: {
  entry: ViewerEntry;
  reference: PublicationRef | undefined;
  pullRequest: Pick<PullRequest, "number" | "branch"> | undefined;
}): ShownCommit | null | undefined {
  const { entry, reference, pullRequest } = input;
  if (entry.kind !== "view-sandbox" || entry.sandbox.kind !== "starting")
    return null;
  const commit = stageCommit(entry, undefined);
  if (commit === undefined) return null;
  return onReference(reference ?? entry.reference, commit, pullRequest);
}
