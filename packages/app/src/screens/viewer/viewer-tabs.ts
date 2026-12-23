import { useMemo } from "react";

import type { PullRequest } from "../../api/types";
import { useViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { catalogueSearch } from "../../viewer/catalogue-search";
import type { DraftGuard } from "../../viewer/comments/discard";
import { useViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerEntry } from "../../viewer/entry";
import { panelProps, usePanelOwner } from "../../viewer/panel-owner";

import type { ViewerAddressState } from "./address-state";
import type { ViewerCatalogue } from "./viewer-catalogue";

type AgentInput = Omit<Parameters<typeof useViewerAgent>[0], "panel">;

/**
 * The host tabs of the viewer's right panel, Comments and then Agent, with
 * the one owner of the panel's tab and of the package's handle above both.
 * Comments show on a publication's catalogue, never on live screens or on an
 * agent branch's stage.
 */
export function useViewerTabs(
  input: AgentInput & {
    entry: ViewerEntry;
    catalogue: ViewerCatalogue;
    pullRequest: PullRequest | undefined;
    address: ViewerAddressState;
    selectScreen: (screen: string) => void;
    /** Whether the bar draws its compact composition, as on a phone. */
    compact: boolean;
    guard: DraftGuard;
  },
): {
  agent: ViewerAgent;
  comments: ViewerComments;
  panel: ReturnType<typeof panelProps>;
} {
  const { session, project, entry, catalogue, address } = input;
  const { selection } = address.state;
  const index =
    catalogue.hosted?.kind === "publication"
      ? catalogue.hosted.index
      : undefined;
  const entries = useMemo(
    () =>
      new Map(
        index === undefined
          ? []
          : catalogueSearch(index, "").map((found) => [
              found.path,
              { title: found.title, kind: found.kind },
            ]),
      ),
    [index],
  );
  const owner = usePanelOwner();
  const agent = useViewerAgent({
    session,
    project,
    projectRead: input.projectRead,
    workspace: input.workspace,
    publicationRef: input.publicationRef,
    publication: input.publication,
    onRetryWorkspace: input.onRetryWorkspace,
    openSettings: input.openSettings,
    panel: owner,
  });
  const comments = useViewerComments({
    session,
    project,
    publication:
      catalogue.hosted?.kind === "publication"
        ? catalogue.publication
        : undefined,
    agentStage: entry.kind === "agent-branch",
    pullRequest: input.pullRequest,
    selection,
    entries,
    detail:
      catalogue.hosted?.kind === "publication"
        ? catalogue.hosted.detail
        : undefined,
    compact: input.compact,
    pathname: address.pathname,
    search: address.search,
    selectScreen: input.selectScreen,
    panel: owner,
    guard: input.guard,
  });
  return {
    agent,
    comments,
    panel: panelProps(owner, [agent.named, comments.named]),
  };
}
