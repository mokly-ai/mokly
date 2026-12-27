import { useEffect, useState } from "react";

import type { Project } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { referencePath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { useHeadSandbox } from "./latest-head";
import type { HeadSandbox } from "./latest-head";
import {
  latestReads,
  readNewestCommit,
  readProjectCommit,
} from "./newest-commit";
import type { LatestReads, NewestCommit } from "./newest-commit";
import { refOf } from "./resolution";
import { stageCommit } from "./stage-commit";

/**
 * How often the viewer asks whether this reference has a newer commit. One
 * minute is often enough that a reviewer watching a branch sees the offer
 * without refreshing, and rare enough that an open tab is not a load on the
 * API. The tab is asked only while it is visible, so a backgrounded reader
 * costs nothing at all.
 */
export const latestPollIntervalMs = 60_000;

function visible(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "visible";
}

/**
 * The newest commit of the reference the reader is inside, when the stage
 * does not show it. The reader is never moved: this only decides what the
 * chrome offers, because taking a reader off the commit they are studying
 * loses their place in it. The reference is passed as the two values that
 * identify it, so a caller rebuilding it on every render cannot restart the
 * poll on every render.
 */
export function useNewestCommit(input: {
  projectId: string;
  /** The commit of the shown screens. */
  shown?: string;
  branch?: string;
  pullRequest?: number;
  /** Whether a project address shows `branch`, so that it can choose another. */
  ofProject?: boolean;
  reads?: LatestReads;
}): NewestCommit | undefined {
  const [newest, setNewest] = useState<{
    key: string;
    commit: NewestCommit | undefined;
  }>();
  const { projectId, shown, branch, pullRequest, ofProject } = input;
  const reads = input.reads ?? latestReads;
  const key = JSON.stringify([
    projectId,
    shown,
    branch,
    pullRequest,
    ofProject,
  ]);

  useEffect(() => {
    const ref: PublicationRef | undefined =
      pullRequest !== undefined
        ? { kind: "pull-request", number: pullRequest }
        : branch !== undefined
          ? { kind: "branch", name: branch }
          : undefined;
    if (shown === undefined || ref === undefined) return;
    let live = true;
    let latest = 0;
    const ask = () => {
      if (!visible()) return;
      const read = ++latest;
      const answer =
        ofProject && branch !== undefined
          ? readProjectCommit(projectId, branch, shown, reads)
          : readNewestCommit(projectId, ref, shown, reads);
      answer
        .then((commit) => {
          if (live && read === latest) setNewest({ key, commit });
        })
        .catch(() => undefined);
    };
    const timer = setInterval(ask, latestPollIntervalMs);
    const wake = () => ask();
    document.addEventListener("visibilitychange", wake);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [key, projectId, shown, branch, pullRequest, ofProject, reads]);

  return newest?.key === key ? newest.commit : undefined;
}

/**
 * What the bar and the phone's note offer of a newer commit: its short SHA
 * where it is known, its state, and View latest, which a commit that gets
 * ready does not offer yet.
 */
export interface LatestOffer {
  sha?: string;
  state: "waiting" | "ready" | "failed";
  open?: () => void;
}

/**
 * The commit that the offer compares with the head: that of the screens on
 * the stage, stored or of a pinned view sandbox. A visit without a pin and a
 * stage with no screens offer nothing.
 */
function comparedCommit(entry: ViewerEntry): string | undefined {
  if (entry.kind === "view-sandbox" && entry.commit === null) return undefined;
  if (entry.kind === "publication" && entry.publication.state !== "ready")
    return undefined;
  if (entry.kind !== "publication" && entry.kind !== "view-sandbox")
    return undefined;
  return stageCommit(entry, undefined);
}

/** The offer of the newest commit and the view sandbox that gets it ready. */
export interface ViewLatest {
  offer?: LatestOffer;
  /** The head's view sandbox behind the stage, once it started. */
  head?: HeadSandbox;
}

/**
 * Offer the exact head, and keep the current stage until the reader opens it.
 * `ofProject` says that the address names the project alone: the offer then
 * follows the branch that the project shows now.
 */
export function useViewLatest(
  project: Pick<Project, "id" | "workspaceSlug" | "slug">,
  entry: ViewerEntry,
  address: Pick<ViewerAddress, "ref" | "commit" | "viewSandbox"> & {
    ofProject?: boolean;
  },
  actions: { follow: (href: string) => void; reload: (sha: string) => void },
  noticed: boolean,
): ViewLatest {
  const { ref: shownRef, commit } = address;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const shownOn = shownRef ?? (publication ? refOf(publication) : undefined);
  const newest = useNewestCommit({
    projectId: project.id,
    shown: comparedCommit(entry),
    branch: shownOn?.kind === "branch" ? shownOn.name : undefined,
    pullRequest: shownOn?.kind === "pull-request" ? shownOn.number : undefined,
    ofProject: address.ofProject,
  });
  const ref: PublicationRef | undefined =
    newest?.branch === undefined
      ? shownOn
      : { kind: "branch", name: newest.branch };
  const { outcome, head } = useHeadSandbox({
    projectId: project.id,
    reference: ref,
    sha: newest?.readiness === "prepare" ? newest.sha : undefined,
    noticed,
  });
  if (!newest || !ref) return {};
  const { workspaceSlug, slug } = project;
  const sha = newest.sha.slice(0, 7);
  const openCommit = () =>
    actions.follow(referencePath(workspaceSlug, slug, ref, newest.sha));
  if (newest.readiness === "ready") {
    const open = !newest.atAlias
      ? openCommit
      : commit === undefined
        ? () => actions.reload(newest.sha)
        : () => actions.follow(referencePath(workspaceSlug, slug, ref));
    return { offer: { sha, state: "ready", open } };
  }
  if (outcome === "stale") return {};
  if (outcome === "ready" || head?.ready)
    return { offer: { sha, state: "ready", open: openCommit }, head };
  if (outcome === "failed" || head?.stage.kind === "failed")
    return { offer: { sha, state: "failed", open: openCommit }, head };
  return { offer: { sha, state: "waiting" }, head };
}
