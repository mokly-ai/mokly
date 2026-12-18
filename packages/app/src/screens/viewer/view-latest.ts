import type { Project } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { publicationPath } from "../../navigation/paths";
import type { ViewerEntry } from "../../viewer/entry";
import { useViewLatest } from "../../viewer/latest";

/**
 * What the bar's View latest does on this page. An agent branch's stage
 * offers its own. Every other address offers the newest ready publication of
 * its reference. A publication address opens that publication's address. A
 * short address shows it in place: `removeSnapshot` first replaces the
 * address without a removed record's snapshot, which belongs to the
 * publication that the reader leaves, and keeps every other query pair as it
 * was written, so the history gets no entry.
 */
export function useViewerLatest(input: {
  project: Pick<Project, "id" | "workspaceSlug" | "slug">;
  entry: ViewerEntry;
  publicationRef: PublicationRef | undefined;
  agentLatest: (() => void) | undefined;
  showPublication: ((publicationId: string) => void) | undefined;
  removeSnapshot: () => void;
  follow: (href: string) => void;
}): (() => void) | undefined {
  const { project, entry, publicationRef, agentLatest, showPublication } =
    input;
  const { removeSnapshot, follow } = input;
  const { workspaceSlug, slug } = project;
  const show = (publicationId: string) => {
    if (showPublication === undefined) {
      follow(publicationPath(workspaceSlug, slug, publicationId));
      return;
    }
    removeSnapshot();
    showPublication(publicationId);
  };
  const latest = useViewLatest(project.id, entry, publicationRef, show);
  return agentLatest ?? latest;
}
