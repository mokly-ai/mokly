import { useCallback, useEffect, useRef, useState } from "react";

import type {
  MarkerState,
  MoklyViewerHandle,
  StageView,
  StageViewEvent,
} from "@mokly/viewer";

import type { Thread } from "../../data/comments";

import { threadPlace } from "./parts";
import type { ThreadPlace } from "./parts";

/** The frame of the view where a thread started. */
function threadFrame(thread: Thread): StageView["frame"] {
  const { anchor } = thread;
  return {
    screenPath: anchor.screenPath,
    ...(anchor.stepIndex === undefined ? {} : { stepIndex: anchor.stepIndex }),
    viewport: anchor.viewport,
    colorScheme: anchor.colorScheme,
  };
}

/**
 * The point of the last stage view that the part's pin stands at, from the
 * pin's box and the box of the marker layer that holds it, which covers the
 * stage. Nothing when the stage has no view yet or the pin does not show.
 */
function partPoint(
  threadId: string,
  last: StageView | null,
): StageView | undefined {
  if (last === null || typeof document === "undefined") return undefined;
  const mark = document.querySelector(
    `.fo-comment-mark[data-thread="${threadId}"]`,
  );
  const container = mark?.parentElement;
  const layer = container?.parentElement;
  if (!container || !layer) return undefined;
  const part = container.getBoundingClientRect();
  const stage = layer.getBoundingClientRect();
  if (stage.width === 0 || stage.height === 0) return undefined;
  const dx = part.x + part.width / 2 - (stage.x + stage.width / 2);
  const dy = part.y + part.height / 2 - (stage.y + stage.height / 2);
  return {
    ...last,
    x: last.x + dx / last.zoom,
    y: last.y + dy / last.zoom,
  };
}

/** What the comments read of the stage, and how they move it. */
export interface CommentStage {
  place: (thread: Thread) => ThreadPlace;
  onMarkerChange: (states: readonly MarkerState[]) => void;
  onStageView: (event: StageViewEvent) => void;
  /**
   * Show the view of a thread whose view the stage hides: Show it. The stage
   * then moves to the part, as at the open, once the viewer places it.
   */
  showView: (thread: Thread) => void;
}

/**
 * The markers' states, which give each thread's place, and the moves of the
 * stage. Opening a thread moves the stage to its part, with `setStageView`,
 * when the stage shows the view of the thread and the shown publication
 * places the part; otherwise the stage keeps its view.
 */
export function useCommentStage(input: {
  handle: () => MoklyViewerHandle | null;
  open: Thread | undefined;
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
    (thread: Thread) => threadPlace(thread, states.get(thread.id)),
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
    const view = partPoint(open.id, last.current) ?? {
      zoom: last.current?.zoom ?? 1,
      frame: threadFrame(open),
      x: last.current?.x ?? 0,
      y: last.current?.y ?? 0,
    };
    handle()?.setStageView(view, { exactFrame: true, aboveSheet: true });
  }, [open, placed, handle]);

  const showView = useCallback(
    (thread: Thread) => {
      moved.current = undefined;
      handle()?.showFrame(threadFrame(thread));
    },
    [handle],
  );
  return { place, onMarkerChange, onStageView, showView };
}
