import { useMemo } from "react";

import type { PullRequest } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { useViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { DraftGuard } from "../../viewer/comments/discard";
import { commentEntries } from "../../viewer/comments/entries";
import { useViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerEntry } from "../../viewer/entry";
import { panelProps, usePanelOwner } from "../../viewer/panel-owner";
import { shownCommit } from "../../viewer/shown-commit";

import type { ViewerAddressState } from "./address-state";
import type { ViewerCatalogue } from "./viewer-catalogue";

type AgentInput = Omit<Parameters<typeof useViewerAgent>[0], "panel">;

/**
 * The host tabs of the viewer's right panel, Comments and then Agent, with
 * the one owner of the panel's tab and of the package's handle above both.
 * Comments show on the stored screens of a commit and on the live screens of
 * a view sandbox, never on an agent branch's stage.
 */
export function useViewerTabs(
  input: AgentInput & {
    catalogue: ViewerCatalogue;
    entry: ViewerEntry;
    /** The reference that the viewer shows, from `shownRef`. */
    publicationRef: PublicationRef | undefined;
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
  const { session, project, catalogue, address } = input;
  const source = catalogue.source;
  const installed = source?.installed;
  const snapshot = installed?.snapshot;
  const shown = shownCommit({
    entry: installed?.scope.entry ?? input.entry,
    reference: installed
      ? installed.scope.publicationRef
      : input.publicationRef,
    pullRequest: input.pullRequest,
  });
  const { selection } = address.state;
  const index = snapshot?.index;
  const entries = useMemo(
    () =>
      index === undefined ? new Map<string, never>() : commentEntries(index),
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
    shown,
    pullRequest: input.pullRequest,
    selection,
    entries,
    detail: snapshot?.readDetail,
    ownsDetail: snapshot && source ? () => source.owns(snapshot) : undefined,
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
