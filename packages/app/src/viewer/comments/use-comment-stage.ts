import { useCallback, useEffect, useRef, useState } from "react";

import type {
  MarkerState,
  MoklyViewerHandle,
  StageView,
  StageViewEvent,
} from "@mokly/viewer";

import type { CommentThread, CommentThreadAnchor } from "../../data/comments";

import { threadPlace } from "./parts";
import type { ThreadPlace } from "./parts";

/** The frame of the view where a thread started. */
function threadFrame(thread: CommentThread): StageView["frame"] {
  const { anchor } = thread;
  return {
    screenPath: anchor.screenPath,
    ...(anchor.stepIndex === undefined ? {} : { stepIndex: anchor.stepIndex }),
    viewport: anchor.viewport,
    colorScheme: anchor.colorScheme,
  };
}

/** What the comments read of the stage, and how they move it. */
export interface CommentStage {
  place: (thread: CommentThread) => ThreadPlace;
  onMarkerChange: (states: readonly MarkerState[]) => void;
  onStageView: (event: StageViewEvent) => void;
  /** The view of the frame at the stage's centre, once the stage shows one. */
  view: () => Pick<CommentThreadAnchor, "viewport" | "colorScheme"> | undefined;
  /**
   * Show the view of a thread whose view the stage hides: Show it. The stage
   * then moves to the part, as at the open, once the viewer places it.
   */
  showView: (thread: CommentThread) => void;
}

/**
 * The markers' states, which give each thread's place, and the moves of the
 * stage. Opening a thread moves the stage to its part, with `showMarker`, when
 * the stage shows the view of the thread and the shown publication places the
 * part; otherwise the stage keeps its view.
 */
export function useCommentStage(input: {
  handle: () => MoklyViewerHandle | null;
  open: CommentThread | undefined;
}): CommentStage {
  const { handle, open } = input;
  const [states, setStates] = useState<ReadonlyMap<string, MarkerState>>(
    () => new Map(),
  );
  const last = useRef<StageView | null>(null);
  const moved = useRef<string>(undefined);
  const onMarkerChange = useCallback(
    (next: readonly MarkerState[]) =>
      setStates(new Map(next.map((state) => [state.id, state]))),
    [],
  );
  const onStageView = useCallback((event: StageViewEvent) => {
    last.current = event.view;
  }, []);
  const place = useCallback(
    (thread: CommentThread) => threadPlace(thread, states.get(thread.id)),
    [states],
  );

  const shown = open === undefined ? undefined : states.get(open.id);
  const placed = shown !== undefined && shown.status !== "unavailable";
  useEffect(() => {
    if (open === undefined) {
      moved.current = undefined;
      return;
    }
    if (!placed || moved.current === open.id) return;
    moved.current = open.id;
    handle()?.showMarker(open.id);
  }, [open, placed, handle]);

  const showView = useCallback(
    (thread: CommentThread) => {
      moved.current = undefined;
      handle()?.showFrame(threadFrame(thread));
    },
    [handle],
  );
  const view = useCallback(() => {
    const frame = last.current?.frame;
    if (frame?.viewport === undefined) return undefined;
    return { viewport: frame.viewport, colorScheme: frame.colorScheme };
  }, []);
  return { place, onMarkerChange, onStageView, view, showView };
}
