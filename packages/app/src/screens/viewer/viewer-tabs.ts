import { useMemo, useRef } from "react";

import type { CatalogueReadModel } from "@mokly/viewer";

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
 * The index of the shown screens. While the stage changes its source between
 * the stored and the live screens of one commit, the new index is not read
 * yet, so the last index of that commit stands for it, and the comments keep
 * their list, their open thread and their pick.
 */
function useCommitIndex(
  index: CatalogueReadModel | undefined,
  commit: string | null | undefined,
): CatalogueReadModel | undefined {
  const held = useRef<{ commit: string; index: CatalogueReadModel }>(undefined);
  if (index !== undefined && commit) held.current = { commit, index };
  if (index !== undefined) return index;
  return commit && held.current?.commit === commit
    ? held.current.index
    : undefined;
}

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
  const shown = shownCommit({
    entry: input.entry,
    reference: input.publicationRef,
    pullRequest: input.pullRequest,
  });
  const { selection } = address.state;
  const index = useCommitIndex(catalogue.index, shown?.commit);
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
    detail: catalogue.detail,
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
