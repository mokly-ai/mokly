import { useCallback, useState } from "react";

import type { ApiError } from "../../api/errors";
import { formError } from "../../api/form-error";
import { openThread } from "../../data/threads";
import type { OpenedReference } from "../../data/threads";
import { useLateMove } from "../../navigation/late-move";
import { threadPath } from "../../navigation/paths";
import { alwaysSendable, nothingToDo, useWrite } from "../../settings/write";

import type { RefPlace } from "./refs-read";

/** The palette's one write, which opens a reference as a thread. */
export interface ThreadOpening {
  /** Open the reference that the row with this ID stands for. */
  open: (row: string, reference: OpenedReference) => void;
  /** The ID of the row whose open runs. */
  opening: string | undefined;
  error: ApiError | undefined;
  /** What a refused open says over the list. */
  cause: string | undefined;
}

/**
 * Make or restore the thread of a reference, and then go to the thread. A
 * reader who closed the palette before the answer stays where they are.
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
  const open = useCallback(
    (pressed: string, reference: OpenedReference) => {
      if (pending) return;
      setRow(pressed);
      void run(async () => {
        const thread = await openThread(projectId, reference);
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
      projectId,
      workspaceSlug,
      projectSlug,
      onFollow,
      onFollowAgent,
    ],
  );
  return {
    open,
    opening: pending ? row : undefined,
    error: write.error,
    cause: write.error && formError(write.error, {}).message,
  };
}
