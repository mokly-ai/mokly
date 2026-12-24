import { useEffect } from "react";

import { readyPublicationAt } from "../data/publications";

import type { ViewSandboxStage } from "./view-sandbox";

/** How often a visible tab asks whether the commit of a start card published. */
export const startCardPublicationMs = 30_000;

/** The reads of a start card, which a test replaces. */
export interface StartCardReads {
  readyPublicationAt: typeof readyPublicationAt;
  every: (ask: () => void, intervalMs: number) => () => void;
}

const browserReads: StartCardReads = {
  readyPublicationAt,
  every(ask, intervalMs) {
    const timer = setInterval(ask, intervalMs);
    return () => clearInterval(timer);
  },
};

/**
 * While the stage shows the start card of a view sandbox, a publication of
 * its commit that becomes ready replaces the card: a visible tab asks every
 * 30 seconds and when it becomes visible, and `reload` resolves the address
 * again, which then shows the stored screens. The commit is the pinned one,
 * or the head that the sandbox checked out. Live screens never reload, so a
 * build that publishes leaves them on the stage.
 */
export function usePublishedWhileStarting(
  projectId: string,
  stage: ViewSandboxStage | undefined,
  pinned: string | null,
  reload: () => void,
  reads: StartCardReads = browserReads,
): void {
  const starting = stage?.kind === "starting";
  const commit =
    pinned ??
    (stage?.kind === "starting" ? stage.sandbox?.headSha : undefined) ??
    undefined;
  useEffect(() => {
    if (!starting || commit === undefined) return;
    if (typeof document === "undefined") return;
    let live = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      reads.readyPublicationAt(projectId, commit).then(
        (ready) => {
          if (live && ready) reload();
        },
        () => undefined,
      );
    };
    const stop = reads.every(ask, startCardPublicationMs);
    document.addEventListener("visibilitychange", ask);
    return () => {
      live = false;
      stop();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [commit, projectId, reads, reload, starting]);
}
