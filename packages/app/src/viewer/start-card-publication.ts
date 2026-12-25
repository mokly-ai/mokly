import { useLayoutEffect } from "react";

import type { Publication } from "../api/types";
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
 * While the stage shows a view sandbox card, a visible tab asks every 30
 * seconds and when it becomes visible. It takes a ready publication of the
 * pinned commit, the checked-out head, or the head seen at resolution if the
 * sandbox has not checked it out. The target changes before paint, so a late
 * answer cannot replace a different card or live screens.
 */
export function usePublishedWhileStarting(
  projectId: string,
  stage: ViewSandboxStage | undefined,
  target: { pinned: string | null; observedHead?: string },
  showPublished: (publication: Publication) => void,
  reads: StartCardReads = browserReads,
): void {
  const card = stage !== undefined && stage.kind !== "live";
  const head = stage?.kind === "starting" ? stage.sandbox?.headSha : undefined;
  const commit = target.pinned ?? head ?? target.observedHead;
  useLayoutEffect(() => {
    if (!card || !commit || typeof document === "undefined") return;
    let watching = true;
    const ask = () => {
      if (!watching || document.visibilityState !== "visible") return;
      reads.readyPublicationAt(projectId, commit).then(
        (ready) => {
          if (!watching || !ready) return;
          watching = false;
          showPublished(ready);
        },
        () => undefined,
      );
    };
    const stop = reads.every(ask, startCardPublicationMs);
    document.addEventListener("visibilitychange", ask);
    return () => {
      watching = false;
      stop();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [card, commit, projectId, reads, showPublished]);
}
