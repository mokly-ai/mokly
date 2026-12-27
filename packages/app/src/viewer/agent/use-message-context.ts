import { useCallback, useEffect, useMemo, useState } from "react";

import type { StageSelection, StageViewEvent } from "@mokly/viewer";

import { contextSubject, stageContext } from "./message-context";
import type { MessageContext, StagePlace } from "./message-context";

/**
 * The context that the next message of the reader gives: the stage's view
 * and selection on the branch that it shows, which the Agent tab's composer
 * and the New branch dialog share. Remove leaves it out of one message.
 */
export interface MessageContextState {
  /** The context of the chip, or nothing: no frame, or Remove. */
  context: MessageContext | undefined;
  remove: () => void;
  /**
   * A send went, so the Remove that held when it began holds no more. A send
   * keeps the function of its own moment, and a later Remove stays.
   */
  sent: () => void;
  onStageView: (event: StageViewEvent) => void;
  onStageSelection: (selection: StageSelection | null) => void;
}

/** Keep the current value while the next one is the same. */
function kept<T>(next: T) {
  return (current: T): T =>
    JSON.stringify(current) === JSON.stringify(next) ? current : next;
}

export function useMessageContext(
  branch: string | undefined,
): MessageContextState {
  const [place, setPlace] = useState<StagePlace>();
  const [selection, setSelection] = useState<StageSelection | null>(null);
  // The subject that the reader removed, until the stage shows another.
  const [removed, setRemoved] = useState<{ subject: string | undefined }>();
  // The view reports at each move of the stage, but only its frame and its
  // entry's title count, so a move in the same frame changes nothing.
  const onStageView = useCallback((event: StageViewEvent) => {
    const view = event.view;
    setPlace(
      kept(
        view ? { frame: view.frame, screen: view.names?.screen } : undefined,
      ),
    );
  }, []);
  const onStageSelection = useCallback(
    (next: StageSelection | null) => setSelection(kept(next)),
    [],
  );
  const full = useMemo(
    () =>
      branch === undefined ? undefined : stageContext(branch, place, selection),
    [branch, place, selection],
  );
  const subject = full && contextSubject(full);
  useEffect(() => {
    if (removed && removed.subject !== subject) setRemoved(undefined);
  }, [removed, subject]);
  return {
    context: removed && removed.subject === subject ? undefined : full,
    remove: useCallback(() => setRemoved({ subject }), [subject]),
    sent: useCallback(
      () =>
        setRemoved((current) => (current === removed ? undefined : current)),
      [removed],
    ),
    onStageView,
    onStageSelection,
  };
}
