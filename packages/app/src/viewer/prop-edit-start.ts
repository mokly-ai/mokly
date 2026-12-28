import type { ViewerLiveStart } from "@mokly/viewer";

import type { Publication } from "../api/types";
import type { PublicationRef } from "../data/publications";

import { spentDay } from "./agent/spent";
import type { ViewerEntry } from "./entry";
import { publicationReference } from "./entry-parts";
import type { ViewSandboxStage } from "./view-sandbox";
import { viewSandboxCopy } from "./view-sandbox-copy";

/**
 * The stored screens of one commit of a reference, whose live screens the
 * first prop edit starts, as `viewer-chrome-live-stage.md` gives it under
 * "Live screens over stored screens".
 */
export interface StoredCommit {
  reference: PublicationRef;
  /** The full SHA of the stored screens, which the view sandbox pins. */
  commit: string;
  publication: Publication;
}

/**
 * The stored commit on the stage: a ready publication with a commit, at the
 * reference that the viewer shows. An agent branch has a sandbox of its own,
 * and a stage without stored screens has no commit to pin.
 */
export function storedCommit(
  entry: ViewerEntry,
  shown: PublicationRef | undefined,
): StoredCommit | undefined {
  if (entry.kind !== "publication") return undefined;
  const { publication } = entry;
  const commit = publication.headSha;
  if (publication.state !== "ready" || commit === null) return undefined;
  const reference =
    shown ?? entry.reference ?? publicationReference(publication);
  return reference && { reference, commit, publication };
}

/** The key of a stored commit, which a start is requested for. */
export function storedCommitKey(stored: StoredCommit): string {
  const { reference, commit } = stored;
  const name =
    reference.kind === "branch" ? reference.name : "#" + reference.number;
  return `${name}@${commit}`;
}

/**
 * The live start that the package gets over stored screens. Before the first
 * edit it is idle; the start and the access exchange of its live screens
 * are starting, because the stored screens stay until the live ones mount. A
 * start that failed or was refused offers Try again, and spent minutes make
 * the props read-only with the day when live screens resume.
 */
export function propEditLiveStart(
  stage: ViewSandboxStage | undefined,
  actions: { start: () => void; retry: () => void },
): ViewerLiveStart {
  if (stage === undefined) return { state: "idle", start: actions.start };
  switch (stage.kind) {
    case "starting":
    case "live":
      return { state: "starting", start: actions.retry };
    case "failed":
    case "repository":
      return { state: "failed", start: actions.retry };
    case "minutes":
      return {
        state: "unavailable",
        reason: viewSandboxCopy.minutes(spentDay(stage.spent)),
        start: actions.retry,
      };
  }
}
