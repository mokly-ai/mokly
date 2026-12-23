import { useMemo } from "react";

import type { PullRequest, Session, Project } from "../../api/types";
import { useViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { catalogueSearch } from "../../viewer/catalogue-search";
import { useViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerEntry } from "../../viewer/entry";
import { panelProps, usePanelOwner } from "../../viewer/panel-owner";

import type { ViewerAddressState } from "./address-state";
import type { ViewerCatalogue } from "./viewer-catalogue";

type AgentInput = Omit<
  Parameters<typeof useViewerAgent>[0],
  "panel" | "session" | "project"
>;

/**
 * The host tabs of the viewer's right panel, Comments and then Agent, with
 * the one owner of the panel's tab and of the package's handle above both.
 * Comments show on a publication's catalogue, never on live screens or on an
 * agent branch's stage.
 */
export function useViewerTabs(input: {
  session: Session;
  project: Project;
  agent: AgentInput;
  comments: {
    entry: ViewerEntry;
    catalogue: ViewerCatalogue;
    pullRequest: PullRequest | undefined;
    address: ViewerAddressState;
    selectScreen: (screen: string) => void;
  };
}): {
  agent: ViewerAgent;
  comments: ViewerComments;
  panel: ReturnType<typeof panelProps>;
} {
  const { session, project } = input;
  const { entry, catalogue, address } = input.comments;
  const { selection } = address.state;
  const index =
    catalogue.hosted?.kind === "publication"
      ? catalogue.hosted.index
      : undefined;
  const titles = useMemo(
    () =>
      new Map(
        index === undefined
          ? []
          : catalogueSearch(index, "").map((entry) => [
              entry.path,
              entry.title,
            ]),
      ),
    [index],
  );
  const owner = usePanelOwner();
  const agent = useViewerAgent({
    ...input.agent,
    session,
    project,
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
    pullRequest: input.comments.pullRequest,
    selection,
    screenTitle: titles.get(selection.screen ?? ""),
    pathname: address.pathname,
    search: address.search,
    selectScreen: input.comments.selectScreen,
    panel: owner,
  });
  return {
    agent,
    comments,
    panel: panelProps(owner, [agent.named, comments.named]),
  };
}
