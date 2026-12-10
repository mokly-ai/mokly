import { useCallback, useState } from "react";
import type { RefObject } from "react";

import type { Build, Project, Publication, PullRequest } from "../../api/types";
import type { AgentBranchCreated } from "../../data/agent-branches";
import type { PublicationRef } from "../../data/publications";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import type { NewBranchShows } from "../../viewer/agent/new-branch-access";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import type { NewBranchPlace } from "../../viewer/new-branch-trigger";
import { NewBranchDialog } from "../../viewer/panels/new-branch";
import { shownStartBranch } from "../../viewer/panels/start-from";

/**
 * Whether the New branch dialog is open. It is an overlay of the page that
 * opened it, held outside the address, so a reader who leaves that page, such
 * as with Back, leaves the dialog behind.
 */
export interface NewBranchDialogState {
  open: boolean;
  show: () => void;
  close: () => void;
}

export function useNewBranchDialog(pathname: string): NewBranchDialogState {
  const [openOn, setOpenOn] = useState<string>();
  const show = useCallback(() => {
    overlayOpening("newBranch");
    setOpenOn(pathname);
  }, [pathname]);
  const close = useCallback(() => setOpenOn(undefined), []);
  return { open: openOn === pathname, show, close };
}

/** What the bar draws of New branch's +, and what a press on it does. */
export function newBranchPlace(
  shows: NewBranchShows,
  dialog: NewBranchDialogState,
  slotRef: RefObject<HTMLSpanElement | null>,
): NewBranchPlace {
  if (shows !== "shown") return { kind: shows };
  return { kind: "shown", open: dialog.open, onOpen: dialog.show, slotRef };
}

/**
 * The New branch dialog over the viewer, while it is open for a reader who
 * can start an agent branch. Create closes it and shows the new branch with
 * the Agent tab current; a notice's way on closes it and opens its pane, from
 * which focus comes back to the +.
 */
export function NewBranchHost({
  dialog,
  agent,
  readerId,
  project,
  publicationRef,
  publication,
  pullRequest,
  build,
  openSettings,
}: {
  dialog: NewBranchDialogState;
  agent: ViewerAgent;
  readerId: string;
  project: Project;
  publicationRef: PublicationRef | undefined;
  publication: Publication | undefined;
  pullRequest: PullRequest | undefined;
  /** The build that the stage shows, once read. */
  build: Build | undefined;
  openSettings: (
    pane: SurfaceId,
    opener: OverlayOpener,
    section?: SettingsSection,
  ) => void;
}) {
  const { close } = dialog;
  const { onStarted } = agent;
  const started = useCallback(
    (created: AgentBranchCreated) => {
      close();
      onStarted(created);
    },
    [close, onStarted],
  );
  if (!dialog.open || agent.access.kind !== "can-start") return null;
  return (
    <NewBranchDialog
      project={project}
      access={agent.access}
      readerId={readerId}
      named={shownStartBranch({
        ref: publicationRef,
        publication,
        pullRequest,
        build,
      })}
      onClose={close}
      onStarted={started}
      onSpent={agent.onSpent}
      exits={{
        recheckSpent: agent.recheckSpent,
        openBilling: () => {
          close();
          openSettings("billing", "newBranch", "pool");
        },
        openAgents: () => {
          close();
          openSettings("agents", "newBranch");
        },
      }}
    />
  );
}
