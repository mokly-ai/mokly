import { useEffect, useState } from "react";

import type { Project } from "../api/types";
import { readReferenceRow } from "../data/publications";
import type { PublicationRef } from "../data/publications";
import { referencePath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { refOf } from "./resolution";

/**
 * How often the viewer asks whether this reference has published again. One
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

/** Read the latest offer without changing the publication the reader opened. */
export async function readLatestPublication(
  projectId: string,
  ref: PublicationRef,
  currentId: string,
): Promise<string | undefined> {
  const row = await readReferenceRow(projectId, ref);
  const target = row?.latestPublicationId;
  return target != null && target !== currentId ? target : undefined;
}

/**
 * The ready target of the reference the reader is inside, when it is not the
 * publication they are reading. The reader is never moved: this only decides
 * whether the chrome offers the way there, because taking a reader off the
 * publication they are studying loses their place in it.
 *
 * The reference is passed as the two values that identify it rather than as an
 * object, so a caller rebuilding that object on every render cannot restart the
 * poll on every render.
 */
export function useLatestPublication(input: {
  projectId: string;
  currentId?: string;
  branch?: string;
  pullRequest?: number;
  enabled: boolean;
}): string | undefined {
  const [latest, setLatest] = useState<string | undefined>(undefined);
  const { projectId, currentId, branch, pullRequest, enabled } = input;

  useEffect(() => {
    setLatest(undefined);
  }, [currentId, branch, pullRequest]);

  useEffect(() => {
    const ref: PublicationRef | undefined =
      pullRequest !== undefined
        ? { kind: "pull-request", number: pullRequest }
        : branch !== undefined
          ? { kind: "branch", name: branch }
          : undefined;
    if (!enabled || currentId === undefined || ref === undefined) return;
    let live = true;
    const ask = () => {
      if (!visible()) return;
      readLatestPublication(projectId, ref, currentId)
        .then((publicationId) => {
          if (live) setLatest(publicationId);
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
  }, [projectId, currentId, branch, pullRequest, enabled]);

  return latest;
}

/**
 * What View latest does while a newer publication of the reader's reference
 * has arrived. `address` holds the reference that the viewer shows, which a
 * project address does not name itself. At the project's or the reference's
 * own address it resolves that address again, which keeps the selection. An address at one commit leaves the commit: it
 * opens the reference's own address. A pull request's address polls its pull
 * request, a branch's address its branch, and any other address the branch
 * that produced the publication.
 */
export function useViewLatest(
  project: Pick<Project, "id" | "workspaceSlug" | "slug">,
  entry: ViewerEntry,
  address: Pick<ViewerAddress, "ref" | "commit">,
  actions: { follow: (href: string) => void; reload: () => void },
): (() => void) | undefined {
  const { ref: publicationRef, commit } = address;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const ref = publicationRef ?? (publication ? refOf(publication) : undefined);
  const latest = useLatestPublication({
    projectId: project.id,
    currentId: publication?.id,
    branch: ref?.kind === "branch" ? ref.name : undefined,
    pullRequest: ref?.kind === "pull-request" ? ref.number : undefined,
    enabled: entry.kind === "publication",
  });
  if (!latest || !ref) return undefined;
  if (publicationRef && commit === undefined) return actions.reload;
  return () =>
    actions.follow(referencePath(project.workspaceSlug, project.slug, ref));
}
