import type { Project } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { publicationPath } from "../../navigation/paths";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewerSelection } from "../../viewer/host";
import { useViewLatest } from "../../viewer/latest";
import type { PanelId } from "../../viewer/selection";

/**
 * What the bar's View latest does on this page. An agent branch's stage
 * offers its own. Every other address offers the newest ready publication of
 * its reference. A publication address opens that publication's address. A
 * short address shows it in place: the address keeps every query key but a
 * removed record's snapshot, which belongs to the publication that the reader
 * leaves, and the history gets no entry.
 */
export function useViewerLatest(input: {
  project: Pick<Project, "id" | "workspaceSlug" | "slug">;
  entry: ViewerEntry;
  publicationRef: PublicationRef | undefined;
  agentLatest: (() => void) | undefined;
  showPublication: ((publicationId: string) => void) | undefined;
  selection: ViewerSelection;
  panel: PanelId | undefined;
  go: (
    next: { selection: ViewerSelection; panel?: PanelId },
    push: boolean,
  ) => void;
  follow: (href: string) => void;
}): (() => void) | undefined {
  const { project, entry, publicationRef, agentLatest, showPublication } =
    input;
  const { selection, panel, go, follow } = input;
  const { workspaceSlug, slug } = project;
  const show = (publicationId: string) => {
    if (showPublication === undefined) {
      follow(publicationPath(workspaceSlug, slug, publicationId));
      return;
    }
    if (selection.snapshotId !== undefined) {
      go({ selection: { ...selection, snapshotId: undefined }, panel }, false);
    }
    showPublication(publicationId);
  };
  const latest = useViewLatest(project.id, entry, publicationRef, show);
  return agentLatest ?? latest;
}
