import { useCallback, useContext, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

import type {
  CanvasExtent,
  CanvasStageHandle,
  CanvasView,
} from "@mokly/ui/canvas-stage";

import { bindStagePointer } from "./canvas_stage_pointer.js";
import { CanvasStageView, type StageSection } from "./canvas_stage_view.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
import { StagePresenceContext } from "./stage_presence.js";

export function useStagePresence(
  canvas: RefObject<HTMLDivElement | null>,
  stage: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  registry: ShellFrameRegistry | undefined,
  section: StageSection,
  visible: boolean,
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
  }, [presence, section]);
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
    const resize = new ResizeObserver(presence.refresh);
    resize.observe(room);
    const detach = presence.attach({
      readPointer: () => pointer.read(current.layout()),
      readView: () => current.readView(),
      setView: (target) => current.setView(target),
    });
    return () => {
      tracker.current = undefined;
      detach();
      resize.disconnect();
      pointer.dispose();
    };
  }, [canvas, handle, presence, registry, stage, visible]);
  return useCallback(
    (view: CanvasView, extent: CanvasExtent) => {
      if (!presence) return;
      latestView.current = { view, extent };
      tracker.current?.update(view, extent);
      presence.refresh();
    },
    [presence],
  );
}
