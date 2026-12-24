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
import type { NewBranchDraft } from "../../viewer/panels/new-branch-state";
import { shownStartBranch } from "../../viewer/panels/start-from";

/**
 * Whether the New branch dialog is open. It is an overlay of the page that
 * opened it, held outside the address, so a reader who leaves that page, such
 * as with Back, leaves the dialog behind. A notice's way on closes it with
 * `keep`, which keeps its draft for the next opening, once; the reader's own
 * close and a start drop the draft.
 */
export interface NewBranchDialogState {
  open: boolean;
  /** The draft that this opening starts from, which a way on kept. */
  kept: NewBranchDraft | undefined;
  show: () => void;
  close: () => void;
  keep: (draft: NewBranchDraft) => void;
}

/** Where the dialog is open, and the draft kept for an opening. */
interface DialogHold {
  openOn: string | undefined;
  /** The draft that the next opening takes. */
  saved: NewBranchDraft | undefined;
  /** The draft that the open dialog started from. */
  opening: NewBranchDraft | undefined;
}

const closed: DialogHold = {
  openOn: undefined,
  saved: undefined,
  opening: undefined,
};

export function useNewBranchDialog(pathname: string): NewBranchDialogState {
  const [hold, setHold] = useState(closed);
  const show = useCallback(() => {
    overlayOpening("newBranch");
    setHold((current) => ({
      openOn: pathname,
      saved: undefined,
      opening: current.saved,
    }));
  }, [pathname]);
  const close = useCallback(() => setHold(closed), []);
  const keep = useCallback(
    (draft: NewBranchDraft) => setHold({ ...closed, saved: draft }),
    [],
  );
  const open = hold.openOn === pathname;
  return {
    open,
    kept: open ? hold.opening : undefined,
    show,
    close,
    keep,
  };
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
 * the Agent tab current; a notice's way on keeps its draft, closes it and
 * opens its pane, from which focus comes back to the +.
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
  const { close, keep } = dialog;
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
      kept={dialog.kept}
      onClose={close}
      onStarted={started}
      onSpent={agent.onSpent}
      paused={agent.paused}
      context={agent.context}
      exits={{
        recheckSpent: agent.recheckSpent,
        openBilling: (draft) => {
          keep(draft);
          openSettings("billing", "newBranch", "pool");
        },
        openAgents: (draft) => {
          keep(draft);
          openSettings("agents", "newBranch");
        },
      }}
    />
  );
}
