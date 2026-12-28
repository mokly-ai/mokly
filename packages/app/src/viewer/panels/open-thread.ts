import { useCallback, useState } from "react";

import type { ApiError } from "../../api/errors";
import { formError } from "../../api/form-error";
import { openThread, updateThread } from "../../data/threads";
import type { OpenedReference, Thread } from "../../data/threads";
import { useLateMove } from "../../navigation/late-move";
import { threadPath } from "../../navigation/paths";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import type { RefPlace } from "./refs-read";

/** The palette's writes, one at a time, each of which leads to a thread. */
export interface ThreadOpening {
  /** Open the reference that the row with this ID stands for. */
  open: (row: string, reference: OpenedReference) => void;
  /** Restore the archived thread that the row with this ID names. */
  restore: (row: string, threadId: string) => void;
  /** The ID of the row whose write runs. */
  opening: string | undefined;
  error: ApiError | undefined;
  /** What a refused open says over the list. */
  cause: string | undefined;
}

/**
 * Make or restore the thread of a reference, or restore a listed thread, and
 * then go to the thread. A restore names the thread by its ID, because its
 * branch can have changed since the palette read it. A reader who closed the
 * palette before the answer stays where they are.
 */
export function useThreadOpening(
  projectId: string,
  place: RefPlace,
): ThreadOpening {
  const write = useWrite(nothingToDo, alwaysSendable);
  const move = useLateMove();
  const [row, setRow] = useState<string>();
  const { workspaceSlug, projectSlug, onFollow, onFollowAgent } = place;
  const put = place.threads?.threads.put;
  const { pending, run } = write;
  const lead = useCallback(
    (pressed: string, ask: () => Promise<Thread>) => {
      if (pending) return;
      setRow(pressed);
      void run(async () => {
        const thread = await ask();
        put?.(thread);
        move(() => {
          onFollowAgent?.(thread.branch);
          onFollow(threadPath(workspaceSlug, projectSlug, thread.shortId));
        });
      });
    },
    [
      pending,
      run,
      move,
      put,
      workspaceSlug,
      projectSlug,
      onFollow,
      onFollowAgent,
    ],
  );
  const open = useCallback(
    (pressed: string, reference: OpenedReference) =>
      lead(pressed, () => openThread(projectId, reference)),
    [lead, projectId],
  );
  const restore = useCallback(
    (pressed: string, threadId: string) =>
      lead(pressed, () =>
        updateThread(projectId, threadId, { archived: false }),
      ),
    [lead, projectId],
  );
  return {
    open,
    restore,
    opening: pending ? row : undefined,
    error: write.error,
    cause: write.error && formError(write.error, {}).message,
  };
}
