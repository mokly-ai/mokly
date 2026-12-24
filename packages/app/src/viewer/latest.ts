import { useEffect, useState } from "react";

import type { Project } from "../api/types";
import {
  getPublication,
  readReferenceRow,
  readyPublicationAt,
} from "../data/publications";
import type { PublicationRef } from "../data/publications";
import { referencePath } from "../navigation/paths";

import { buildActive, buildFailed } from "./build-state";
import type { ViewerAddress, ViewerEntry } from "./entry";
import type { ReferenceRow } from "./reference-stage";
import { closedState, fromFork, refOf } from "./resolution";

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
 * The newest commit of a reference, which the stage does not show, and how
 * far it is from showing: its publication is ready, its build is queued or
 * runs, its build failed or its reference can have no view sandbox, or
 * nothing gets it ready yet. Getting such a commit ready behind the stage,
 * with its view sandbox, is Milestone 7 of the commit-keyed viewer plan.
 */
export interface NewestCommit {
  sha: string;
  readiness: "ready" | "building" | "failed" | "unstarted";
}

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
      : { sha, readiness: "ready" };
  }
  const sha = row.headSha;
  if (sha === shown) return undefined;
  if (await reads.readyPublicationAt(projectId, sha))
    return { sha, readiness: "ready" };
  const build = row.newestBuild?.headSha === sha ? row.newestBuild : null;
  if (build && buildActive(build.state)) return { sha, readiness: "building" };
  if (build && buildFailed(build.state)) return { sha, readiness: "failed" };
  if (closedState(row) || fromFork(row)) return { sha, readiness: "failed" };
  return { sha, readiness: "unstarted" };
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
    const ask = () => {
      if (!visible()) return;
      readNewestCommit(projectId, ref, shown, reads)
        .then((commit) => {
          if (live) setNewest({ key, commit });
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

/** The commit of the stored screens, or of the view sandbox of one commit. */
function stageCommit(entry: ViewerEntry): string | undefined {
  if (entry.kind === "publication")
    return entry.publication.state === "ready"
      ? (entry.publication.headSha ?? undefined)
      : undefined;
  if (entry.kind === "view-sandbox") return entry.commit ?? undefined;
  return undefined;
}

/**
 * The offer of the reference's newest commit, as `viewer-chrome-live-stage.md`
 * gives it under "The newest commit". `address` holds the reference that the
 * viewer shows, which a project address does not name itself, and the commit
 * that the address names. A ready commit opens in place at the project's or
 * the reference's own address, which resolves it again and keeps the
 * selection, and an address at one commit opens the reference's own address.
 * A commit that could not get ready opens at its own commit address, whose
 * stage says why. A reader whom the deployment, the repository or the plan
 * gives no view sandbox finds that it could not get ready. Until the viewer gets the head ready behind the stage, a head that
 * nothing gets ready is offered as ready, and opens at its own commit
 * address, whose stage starts its live screens.
 */
export function useViewLatest(
  project: Pick<
    Project,
    | "id"
    | "workspaceSlug"
    | "slug"
    | "repositoryConnected"
    | "publishingAllowed"
  >,
  entry: ViewerEntry,
  address: Pick<ViewerAddress, "ref" | "commit" | "viewSandbox">,
  actions: { follow: (href: string) => void; reload: () => void },
): LatestOffer | undefined {
  const { ref: shownRef, commit } = address;
  const startable =
    address.viewSandbox !== false &&
    project.repositoryConnected &&
    project.publishingAllowed;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const ref = shownRef ?? (publication ? refOf(publication) : undefined);
  const newest = useNewestCommit({
    projectId: project.id,
    shown: stageCommit(entry),
    branch: ref?.kind === "branch" ? ref.name : undefined,
    pullRequest: ref?.kind === "pull-request" ? ref.number : undefined,
  });
  if (!newest || !ref) return undefined;
  const { workspaceSlug, slug } = project;
  const sha = newest.sha.slice(0, 7);
  const openCommit = () =>
    actions.follow(referencePath(workspaceSlug, slug, ref, newest.sha));
  switch (newest.readiness) {
    case "building":
      return { sha, state: "waiting" };
    case "failed":
      return { sha, state: "failed", open: openCommit };
    case "unstarted":
      return startable
        ? { sha, state: "ready", open: openCommit }
        : { sha, state: "failed", open: openCommit };
    case "ready":
      return {
        sha,
        state: "ready",
        open:
          shownRef && commit === undefined
            ? actions.reload
            : () => actions.follow(referencePath(workspaceSlug, slug, ref)),
      };
  }
}
