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
import { useHeadSandbox } from "./latest-head";
import type { HeadSandbox } from "./latest-head";
import { readerCanStartLive } from "./live-eligibility";
import type { ReferenceRow } from "./reference-stage";
import { closedState, fromFork, refOf } from "./resolution";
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
 * The newest commit of a reference, which the stage does not show, and how
 * far it is from showing: its publication is ready, its build is queued or
 * runs, its build failed or its reference can have no view sandbox, or only
 * its view sandbox, which `latest-head.ts` starts, gets it ready.
 */
export interface NewestCommit {
  sha: string;
  readiness: "ready" | "building" | "failed" | "live";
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
  return { sha, readiness: "live" };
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

/**
 * The offer of the reference's newest commit, as `viewer-chrome-live-stage.md`
 * gives it under "The newest commit". `address` holds the reference that the
 * viewer shows, which a project address does not name itself, and the commit
 * that the address names. A ready publication opens in place at the
 * project's or the reference's own address, which resolves it again and
 * keeps the selection, and an address at one commit opens the reference's
 * own address. A head that only its view sandbox gets ready starts that
 * sandbox behind the stage, pinned to the head, and is getting ready until
 * its live screens are ready. Its View latest, and that of a commit that
 * could not get ready, opens the commit's own address, whose stage shows its
 * running view sandbox or says why. A reader whom the deployment, the
 * repository or the plan gives no view sandbox finds that it could not get
 * ready. `noticed` says whether the project's socket admits the reader.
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
  noticed: boolean,
): ViewLatest {
  const { ref: shownRef, commit } = address;
  const startable = readerCanStartLive(address.viewSandbox, project);
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const ref = shownRef ?? (publication ? refOf(publication) : undefined);
  const newest = useNewestCommit({
    projectId: project.id,
    shown: comparedCommit(entry),
    branch: ref?.kind === "branch" ? ref.name : undefined,
    pullRequest: ref?.kind === "pull-request" ? ref.number : undefined,
  });
  const head = useHeadSandbox({
    projectId: project.id,
    reference: ref,
    sha: newest?.readiness === "live" && startable ? newest.sha : undefined,
    noticed,
  });
  if (!newest || !ref) return {};
  const { workspaceSlug, slug } = project;
  const sha = newest.sha.slice(0, 7);
  const openCommit = () =>
    actions.follow(referencePath(workspaceSlug, slug, ref, newest.sha));
  switch (newest.readiness) {
    case "building":
      return { offer: { sha, state: "waiting" } };
    case "failed":
      return { offer: { sha, state: "failed", open: openCommit } };
    case "live":
      return {
        offer: { sha, ...headOffer(startable, head), open: openCommit },
        ...(head ? { head } : {}),
      };
    case "ready":
      return {
        offer: {
          sha,
          state: "ready",
          open:
            shownRef && commit === undefined
              ? actions.reload
              : () => actions.follow(referencePath(workspaceSlug, slug, ref)),
        },
      };
  }
}

/**
 * How far the head's view sandbox got it ready: getting ready until its live
 * screens are ready once, and could not get ready after a failed or refused
 * start, or for a reader who can have no view sandbox.
 */
function headOffer(
  startable: boolean,
  head: HeadSandbox | undefined,
): Pick<LatestOffer, "state"> {
  if (!startable) return { state: "failed" };
  if (head?.ready) return { state: "ready" };
  const kind = head?.stage.kind ?? "starting";
  return {
    state: kind === "starting" || kind === "live" ? "waiting" : "failed",
  };
}
