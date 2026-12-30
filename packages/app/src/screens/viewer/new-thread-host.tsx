import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import type { Project } from "../../api/types";
import type { CreatedThread } from "../../data/threads";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import type { NewThreadShows } from "../../viewer/agent/new-thread-access";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import { NewThreadBox } from "../../viewer/threads/new-thread";
import type { NewThreadDraft } from "../../viewer/threads/new-thread-state";
import type { NewThreadPlace } from "../../viewer/threads/threads-panel";

/**
 * Whether the New thread box is open. It is an overlay of the page that
 * opened it, held outside the address, so a reader who leaves that page, such
 * as with Back, leaves the box behind. A notice's way on closes it with
 * `keep`, which keeps its draft for the next opening, once; the reader's own
 * close and a create drop the draft. A create that answers after the reader
 * opened the box again leaves that later opening and its draft alone.
 */
export interface NewThreadBoxState {
  open: boolean;
  /** The draft that this opening starts from, which a way on kept. */
  kept: NewThreadDraft | undefined;
  show: () => void;
  close: () => void;
  /**
   * Close the box after a create of this opening. It says no, and closes
   * nothing, while a later opening is open or keeps its draft.
   */
  closeCreated: () => boolean;
  keep: (draft: NewThreadDraft) => void;
}

/** Where the box is open, and the draft kept for an opening. */
interface BoxHold {
  /** The number of the last opening, which tells it from an earlier one. */
  opening: number;
  openOn: string | undefined;
  /** The draft that the next opening takes. */
  saved: NewThreadDraft | undefined;
  /** The draft that the open box started from. */
  kept: NewThreadDraft | undefined;
}

const closed = {
  openOn: undefined,
  saved: undefined,
  kept: undefined,
} as const;

export function useNewThreadBox(pathname: string): NewThreadBoxState {
  const [hold, setHold] = useState<BoxHold>({ ...closed, opening: 0 });
  const show = useCallback(() => {
    overlayOpening("newThread");
    setHold((current) => ({
      opening: current.opening + 1,
      openOn: pathname,
      saved: undefined,
      kept: current.saved,
    }));
  }, [pathname]);
  const close = useCallback(
    () => setHold(({ opening }) => ({ ...closed, opening })),
    [],
  );
  const keep = useCallback(
    (draft: NewThreadDraft) =>
      setHold(({ opening }) => ({ ...closed, opening, saved: draft })),
    [],
  );
  const { opening } = hold;
  const open = hold.openOn === pathname;
  // The opening that holds a draft now, for a create that answers later.
  const drafting = useRef<number>(undefined);
  useLayoutEffect(() => {
    drafting.current = open || hold.saved ? opening : undefined;
  });
  const closeCreated = useCallback(() => {
    if (drafting.current !== undefined && drafting.current !== opening)
      return false;
    close();
    return true;
  }, [opening, close]);
  return {
    open,
    kept: open ? hold.kept : undefined,
    show,
    close,
    closeCreated,
    keep,
  };
}

/** What the Threads panel draws of its +, and what a press on it does. */
export function newThreadPlace(
  shows: NewThreadShows,
  box: NewThreadBoxState,
  slotRef: RefObject<HTMLSpanElement | null>,
): NewThreadPlace {
  if (shows !== "shown") return { kind: shows };
  return { kind: "shown", open: box.open, onOpen: box.show, slotRef };
}

/**
 * The New thread box over the viewer, while it is open for a reader who can
 * make a thread. Create closes it and shows the new thread, unless the reader
 * opened it again before the answer; a notice's way on keeps its draft, closes
 * it and opens its pane, from which focus comes back to the +.
 */
export function NewThreadHost({
  box,
  agent,
  readerId,
  project,
  onCreated,
  openSettings,
}: {
  box: NewThreadBoxState;
  agent: ViewerAgent;
  readerId: string;
  project: Project;
  onCreated: (created: CreatedThread) => void;
  openSettings: (
    pane: SurfaceId,
    opener: OverlayOpener,
    section?: SettingsSection,
  ) => void;
}) {
  const { close, closeCreated, keep } = box;
  const created = useCallback(
    (made: CreatedThread) => {
      if (closeCreated()) onCreated(made);
    },
    [closeCreated, onCreated],
  );
  const { defaultBranch } = project;
  if (!box.open || agent.access.kind !== "can-start" || defaultBranch === null)
    return null;
  return (
    <NewThreadBox
      project={project}
      defaultBranch={defaultBranch}
      access={agent.access}
      readerId={readerId}
      kept={box.kept}
      onClose={close}
      onCreated={created}
      onSpent={agent.onSpent}
      context={agent.context}
      exits={{
        recheckSpent: agent.recheckSpent,
        openBilling: (draft) => {
          keep(draft);
          openSettings("billing", "newThread", "pool");
        },
        openAgents: (draft) => {
          keep(draft);
          openSettings("agents", "newThread");
        },
      }}
    />
  );
}
