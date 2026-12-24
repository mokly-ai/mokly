import { useEffect, useState } from "react";

import type { PublicationRef } from "../data/publications";

import { useViewSandbox } from "./use-view-sandbox";
import type { ViewSandboxStage } from "./view-sandbox";

/**
 * The heads whose view sandbox this page started, with the stage that each
 * reached. A reader starts at most one view sandbox for each head, also
 * when the viewer mounts again, so a later viewer reads the stage here.
 */
const heads = new Map<string, { stage: ViewSandboxStage; ready: boolean }>();

function visible(): boolean {
  return (
    typeof document !== "undefined" && document.visibilityState === "visible"
  );
}

/** The key of one head of one reference of a project. */
export function headKey(
  projectId: string,
  ref: PublicationRef,
  sha: string,
): string {
  const name = ref.kind === "branch" ? ref.name : "#" + ref.number;
  return `${projectId}|${name}|${sha}`;
}

/** What the head's view sandbox did: its stage, and whether it was live. */
export interface HeadSandbox {
  stage: ViewSandboxStage;
  /** Whether its live screens were ready once; a later pause keeps the offer. */
  ready: boolean;
}

/**
 * Get the head ready behind the stage: start the view sandbox of `sha`, the
 * reference's newest commit, pinned to it, once a visible tab finds that no
 * build gets it ready, and follow it without reporting a reader. `sha` is
 * undefined while nothing needs the start, so no start happens for a reader
 * or a reference that can have no view sandbox, or in a hidden tab. The start
 * route is called once for each head for one reader; a paused sandbox stays
 * paused, and View latest, which opens the commit, resumes it.
 */
export function useHeadSandbox(input: {
  projectId: string;
  reference: PublicationRef | undefined;
  sha: string | undefined;
  noticed: boolean;
}): HeadSandbox | undefined {
  const { projectId, reference, sha, noticed } = input;
  const key =
    reference && sha !== undefined ? headKey(projectId, reference, sha) : "";
  const [owned, setOwned] = useState<string>();
  const known = heads.get(key);
  const mine = owned === key && key !== "";
  useEffect(() => {
    if (key === "" || owned === key || heads.has(key)) return;
    const claim = () => {
      if (!visible() || heads.has(key)) return;
      heads.set(key, { stage: { kind: "starting" }, ready: false });
      setOwned(key);
    };
    claim();
    document.addEventListener("visibilitychange", claim);
    return () => document.removeEventListener("visibilitychange", claim);
  }, [key, owned]);
  const view = useViewSandbox(
    mine && reference && sha !== undefined
      ? {
          projectId,
          reference,
          commit: sha,
          repositoryConnected: true,
          noticed,
          behind: true,
        }
      : undefined,
  );
  const stage = mine ? view.stage : known?.stage;
  const ready = (known?.ready ?? false) || stage?.kind === "live";
  useEffect(() => {
    if (!mine) return;
    heads.set(key, { stage: view.stage, ready });
  }, [key, mine, ready, view.stage]);
  return stage && { stage, ready };
}

/** Forget the started heads, for a test that starts a new page. */
export function forgetStartedHeads(): void {
  heads.clear();
}
