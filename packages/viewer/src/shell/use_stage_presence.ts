import { useCallback, useContext, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

import type {
  CanvasExtent,
  CanvasStageHandle,
  CanvasView,
} from "@mokly/ui/canvas-stage";

import { frameAreas } from "./canvas_stage_geometry.js";
import {
  bindStagePointer,
  participatingAreas,
} from "./canvas_stage_pointer.js";
import { CanvasStageView, type StageSection } from "./canvas_stage_view.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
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
  handle: RefObject<CanvasStageHandle | null>,
  registry: ShellFrameRegistry | undefined,
  section: StageSection,
  visible: boolean,
  cursors: StageCursorFeed,
) {
  const presence = useContext(StagePresenceContext);
  const tracker = useRef<CanvasStageView | undefined>(undefined);
  const latestSection = useRef(section);
  const latestView = useRef<
    { view: CanvasView; extent: CanvasExtent } | undefined
  >(undefined);
  useLayoutEffect(() => {
    latestSection.current = section;
    if (!tracker.current) return;
    tracker.current.section = section;
    presence?.refresh();
    cursors.changed();
  }, [cursors, presence, section]);
  useLayoutEffect(() => {
    const element = canvas.current;
    const room = stage.current;
    const control = handle.current;
    if (!presence || !visible || !element || !room || !control) return;
    const current = new CanvasStageView(
      latestSection.current,
      room,
      element,
      control,
      presence.reportsView,
    );
    tracker.current = current;
    if (latestView.current)
      current.update(latestView.current.view, latestView.current.extent);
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
      setView: (target) => current.setView(target),
    });
    const stopCursors = feedCursors(cursors, current, stage, registry);
    return () => {
      tracker.current = undefined;
      stopCursors();
      detach();
      resize.disconnect();
      pointer.dispose();
    };
  }, [canvas, cursors, handle, presence, registry, stage, visible]);
  return useCallback(
    (view: CanvasView, extent: CanvasExtent) => {
      if (!presence) return;
      latestView.current = { view, extent };
      tracker.current?.update(view, extent);
      presence.refresh();
      cursors.changed();
    },
    [cursors, presence],
  );
}
