import { useEffect, useState } from "react";

import type { Project } from "../api/types";
import {
  getPublication,
  readReferenceRow,
  readyPublicationAt,
} from "../data/publications";
import type { PublicationRef } from "../data/publications";
import { referencePath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { useHeadSandbox } from "./latest-head";
import type { HeadSandbox } from "./latest-head";
import type { ReferenceRow } from "./reference-stage";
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

/** The commit to prepare, or a ready commit and whether its alias shows it. */
export type NewestCommit =
  | { sha: string; readiness: "ready"; atAlias: boolean }
  | { sha: string; readiness: "prepare" };

/** The reads of the newest commit, which a test replaces. */
export interface LatestReads {
  readReferenceRow: (
    projectId: string,
    ref: PublicationRef,
  ) => Promise<ReferenceRow | undefined>;
  readyPublicationAt: typeof readyPublicationAt;
  getPublication: typeof getPublication;
}

const apiReads: LatestReads = {
  readReferenceRow: (projectId, ref) => readReferenceRow(projectId, ref),
  readyPublicationAt,
  getPublication,
};

/**
 * The commit of the ready target of a reference whose head no provider
 * observed, such as a branch of a project with no GitHub link.
 */
async function readyTargetCommit(
  projectId: string,
  row: ReferenceRow,
  reads: LatestReads,
): Promise<string | null> {
  const id = row.latestPublicationId;
  if (id === null) return null;
  const newest = row.newestPublication;
  if (newest?.id === id && newest.headSha !== null) return newest.headSha;
  return (await reads.getPublication(projectId, id)).headSha;
}

/**
 * Read the newest commit of `ref`, when it is not `shown`. The newest commit
 * is the observed head, `headSha` of the reference's row, and the commit of
 * its ready target while no head is observed.
 */
export async function readNewestCommit(
  projectId: string,
  ref: PublicationRef,
  shown: string,
  reads: LatestReads = apiReads,
): Promise<NewestCommit | undefined> {
  const row = await reads.readReferenceRow(projectId, ref);
  if (row === undefined) return undefined;
  if (row.headSha === null) {
    const sha = await readyTargetCommit(projectId, row, reads);
    return sha === null || sha === shown
      ? undefined
      : { sha, readiness: "ready", atAlias: true };
  }
  const sha = row.headSha;
  if (sha === shown) return undefined;
  const publication = await reads.readyPublicationAt(projectId, sha);
  if (publication === undefined) return { sha, readiness: "prepare" };
  const aliasCommit =
    publication.id === row.latestPublicationId
      ? sha
      : await readyTargetCommit(projectId, row, reads).catch(() => null);
  return { sha, readiness: "ready", atAlias: aliasCommit === sha };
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
  reads?: LatestReads;
}): NewestCommit | undefined {
  const [newest, setNewest] = useState<{
    key: string;
    commit: NewestCommit | undefined;
  }>();
  const { projectId, shown, branch, pullRequest } = input;
  const reads = input.reads ?? apiReads;
  const key = JSON.stringify([projectId, shown, branch, pullRequest]);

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
      readNewestCommit(projectId, ref, shown, reads)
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
  }, [key, projectId, shown, branch, pullRequest, reads]);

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
 * the stage, stored or of a pinned view sandbox. A view sandbox of the head
 * follows each push itself, and a stage with no screens offers nothing.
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

/** Offer the exact head, and keep the current stage until the reader opens it. */
export function useViewLatest(
  project: Pick<Project, "id" | "workspaceSlug" | "slug">,
  entry: ViewerEntry,
  address: Pick<ViewerAddress, "ref" | "commit" | "viewSandbox">,
  actions: { follow: (href: string) => void; reload: () => void },
  noticed: boolean,
): ViewLatest {
  const { ref: shownRef, commit } = address;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const ref = shownRef ?? (publication ? refOf(publication) : undefined);
  const newest = useNewestCommit({
    projectId: project.id,
    shown: comparedCommit(entry),
    branch: ref?.kind === "branch" ? ref.name : undefined,
    pullRequest: ref?.kind === "pull-request" ? ref.number : undefined,
  });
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
        ? actions.reload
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
