/**
 * The Layers model of the frame that Inspect lists: the frame that holds the
 * selection, else the first frame that the canvas draws. Inspect computes it
 * once, and the Layers head and the Selection section both take its
 * element-details line, so the two places never disagree. The model's
 * sources come from `frameLayersSources`, the one rule of the model for a
 * frame with or without a session. The hook follows the frame's newest
 * mounted session: a mount, a replacement, a disposal, a usage revision, and
 * each change of the session's element state.
 */

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import {
  frameLayersSources,
  layersModel,
  type FrameLayersSources,
  type LayersModel,
} from "./layers_model.js";

export function useFrameLayers(
  frame: CanvasFramePlan | undefined,
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>,
): LayersModel {
  const registry = useOptionalShellFrameRegistry();
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!registry) return () => {};
      const sessions = registry.subscribe(listener);
      const elements = registry.elements.subscribe(listener);
      return () => {
        sessions();
        elements();
      };
    },
    [registry],
  );
  // The snapshot keeps its identity while its sources stay the same.
  const kept = useRef<FrameLayersSources>(undefined);
  const snapshot = useCallback((): FrameLayersSources => {
    const next = frameLayersSources(registry, frame);
    const last = kept.current;
    if (
      last !== undefined &&
      last.session === next.session &&
      last.usage === next.usage &&
      last.elements === next.elements
    )
      return last;
    kept.current = next;
    return next;
  }, [frame, registry]);
  const sources = useSyncExternalStore(subscribe, snapshot, snapshot);
  const entryTitle = frame?.entry.title ?? "";
  return useMemo(
    () =>
      layersModel({
        usage: sources.usage,
        elements: sources.elements,
        entryTitle,
        titles,
      }),
    [entryTitle, sources, titles],
  );
}
