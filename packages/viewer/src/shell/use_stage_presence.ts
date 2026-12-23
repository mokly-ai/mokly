import { useCallback, useContext, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

import type {
  CanvasStageHandle,
  CanvasViewCommit,
} from "@mokly/ui/canvas-stage";

import { useCanvasLayout } from "./canvas_layout.js";
import { sheetCentreOffset } from "./canvas_sheet_pan.js";
import {
  frameAreas,
  type StageFrame,
  type StageFrameGeometry,
} from "./canvas_stage_geometry.js";
import {
  bindStagePointer,
  participatingAreas,
} from "./canvas_stage_pointer.js";
import { CanvasStageView } from "./canvas_stage_view.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
import { useShellRoot } from "./root_context.js";
import type { StageCursorFeed } from "./stage_cursor_feed.js";
import { StagePresenceContext } from "./stage_presence.js";

/**
 * Feed the stage to the layer of other readers' pointers, which draws again
 * after each report of a frame's pointer and scroll and each change of the
 * frames.
 */
function feedCursors(
  feed: StageCursorFeed,
  view: CanvasStageView,
  stage: RefObject<HTMLDivElement | null>,
  registry: ShellFrameRegistry | undefined,
): () => void {
  const detach = feed.attach({
    layout: () => view.layout(),
    participating: (layout) =>
      registry
        ? participatingAreas(
            frameAreas(layout, layout.view.zoom),
            registry.values(),
            stage,
          )
        : [],
  });
  const stopEvents = registry?.subscribeEvents((session, event) => {
    if (event.type === "canvas-pointer" && session.layout?.stage === stage)
      feed.changed();
  });
  const stopChanges = registry?.subscribe(feed.changed);
  return () => {
    stopEvents?.();
    stopChanges?.();
    detach();
  };
}

export function useStagePresence(
  canvas: RefObject<HTMLDivElement | null>,
  stage: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle<StageFrame> | null>,
  registry: ShellFrameRegistry | undefined,
  frames: readonly StageFrameGeometry[],
  visible: boolean,
  cursors: StageCursorFeed,
) {
  const presence = useContext(StagePresenceContext);
  const wide = useCanvasLayout();
  const elements = useShellRoot()?.elements;
  const tracker = useRef<CanvasStageView | undefined>(undefined);
  const latestFrames = useRef(frames);
  const latestView = useRef<CanvasViewCommit | undefined>(undefined);
  useLayoutEffect(() => {
    latestFrames.current = frames;
    if (!tracker.current) return;
    tracker.current.frames = frames;
    presence?.refresh();
    cursors.changed();
  }, [cursors, frames, presence]);
  useLayoutEffect(() => {
    const element = canvas.current;
    const room = stage.current;
    const control = handle.current;
    if (!presence || !visible || !element || !room || !control) return;
    const current = new CanvasStageView(
      latestFrames.current,
      control,
      presence.reportsView,
      latestView.current,
      () =>
        wide || !elements
          ? 0
          : sheetCentreOffset(
              {
                entryBar: elements.entryBar.current,
                panel: elements.panel.current,
              },
              room,
            ),
    );
    tracker.current = current;
    const pointer = bindStagePointer(
      element,
      stage,
      registry,
      presence.refresh,
    );
    const resize = new ResizeObserver(() => {
      presence.refresh();
      cursors.changed();
    });
    resize.observe(room);
    const detach = presence.attach({
      readPointer: () => pointer.read(current.layout()),
      readView: () => current.readView(),
      setView: (target, options) => current.setView(target, options),
    });
    const stopCursors = feedCursors(cursors, current, stage, registry);
    return () => {
      tracker.current = undefined;
      stopCursors();
      detach();
      resize.disconnect();
      pointer.dispose();
    };
  }, [
    canvas,
    cursors,
    elements,
    handle,
    presence,
    registry,
    stage,
    visible,
    wide,
  ]);
  return useCallback(
    (commit: CanvasViewCommit) => {
      if (!presence) return;
      latestView.current = commit;
      tracker.current?.update(commit);
      presence.refresh();
      cursors.changed();
    },
    [cursors, presence],
  );
}
