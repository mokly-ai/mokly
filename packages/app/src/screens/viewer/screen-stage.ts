import type { Project, Workspace } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import type { ViewerEntry } from "../../viewer/entry";
import { stageView } from "../../viewer/stage-view";
import type { StageView } from "../../viewer/stage-view";

import type { ViewerBuild } from "./viewer-build";
import type { ViewerCatalogue } from "./viewer-catalogue";

/**
 * What the viewer route's stage shows for its resolved address, with the
 * actions of each card: the Threads tab, the retries, a reload and Billing.
 */
export function screenStageView(input: {
  entry: ViewerEntry;
  project: Project;
  workspace: Resource<Workspace>;
  catalogue: ViewerCatalogue;
  publicationRef: PublicationRef | undefined;
  /** Whether the address named a publication. */
  named: boolean;
  member: boolean;
  build: ViewerBuild;
  reload: () => void;
  onRetryWorkspace: () => void;
  openThreads: () => void;
  openBilling: () => void;
}): StageView {
  const { catalogue, build } = input;
  return stageView({
    entry: input.entry,
    project: input.project,
    workspace: input.workspace,
    access: catalogue.access.state,
    catalogue: catalogue.state,
    liveOrigin: catalogue.liveOrigin,
    isPullRequest: input.publicationRef?.kind === "pull-request",
    named: input.named,
    member: input.member,
    build: build.watch,
    actions: {
      onChoose: input.openThreads,
      onRetryEntry: input.reload,
      onRetryWorkspace: input.onRetryWorkspace,
      onRetryAccess: catalogue.access.retry,
      onRetryBuild: build.retry,
      onCancelled: build.apply,
      onReload: () => window.location.reload(),
      onOpenBilling: input.openBilling,
    },
  });
}
