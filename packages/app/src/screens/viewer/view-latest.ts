import type { Project, Publication } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { publicationPath } from "../../navigation/paths";
import type { ViewerEntry } from "../../viewer/entry";
import { useLatestPublication } from "../../viewer/latest";

import { removeSnapshot } from "./panel-address";

/**
 * An agent branch supplies its stage's action. On a publication address,
 * View latest opens the newer publication's address. A short address applies
 * the newer publication and removes the snapshot in the same callback.
 */
export function useViewerLatest(input: {
  project: Pick<Project, "id" | "workspaceSlug" | "slug">;
  entry: ViewerEntry;
  publicationRef: PublicationRef | undefined;
  agentLatest: (() => void) | undefined;
  fixed: boolean;
  showNewer: ((publication: Publication) => void) | undefined;
  follow: (href: string) => void;
}): (() => void) | undefined {
  const {
    project,
    entry,
    publicationRef,
    agentLatest,
    fixed,
    showNewer,
    follow,
  } = input;
  const publication =
    entry.kind === "publication" ? entry.publication : undefined;
  const pullRequest =
    publicationRef?.kind === "pull-request" ? publicationRef.number : undefined;
  const latest = useLatestPublication({
    projectId: project.id,
    currentId: publication?.id,
    branch:
      pullRequest === undefined
        ? (publication?.branch ?? undefined)
        : undefined,
    pullRequest,
    enabled: publication !== undefined && (fixed || showNewer !== undefined),
    onNewer:
      showNewer === undefined
        ? undefined
        : (newer) => {
            removeSnapshot();
            showNewer(newer);
          },
  });
  if (agentLatest || !fixed || latest === undefined) return agentLatest;
  return () =>
    follow(publicationPath(project.workspaceSlug, project.slug, latest));
}
