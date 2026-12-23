/**
 * The Layers models of the frames that Inspect lists. Inspect computes the
 * current frame's model once, and the Layers head and the Selection section
 * both take its element-details line, so the two places never disagree. A
 * frame's model costs work for each of its layers, so the hook computes one
 * only when a caller asks for it, as the tree does for the current frame and
 * for each open frame, and keeps it while its sources stay the same. The
 * sources come from `frameLayersSources`, the one rule of the model for a
 * frame with or without a session. The hook follows each frame's newest
 * mounted session: a mount, a replacement, a disposal, a usage revision, and
 * each change of the session's element state.
 */

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { frameSessions } from "./canvas_selection_frames.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "./frame_registry.js";
import {
  frameLayersSources,
  layersHold,
  layersModel,
  type FrameLayersSources,
  type LayersModel,
} from "./layers_model.js";

/** The Layers models of the listed frames, computed when asked for. */
export interface FramesLayers {
  /** Whether the frame's row holds rows, which costs no model. */
  holds(frame: CanvasFramePlan): boolean;
  /** The frame's model; no frame, as on an empty canvas, is unavailable. */
  model(frame: CanvasFramePlan | undefined): LayersModel;
}

type SourcesByFrame = ReadonlyMap<string, FrameLayersSources>;

/** The frames' sources, which keep their identity while they stay the same. */
function nextSources(
  registry: ShellFrameRegistry | undefined,
  frames: readonly CanvasFramePlan[],
  last: SourcesByFrame,
): SourcesByFrame {
  const sessions = registry && frameSessions(registry.values(), frames);
  let same = last.size === frames.length;
  const next = new Map(
    frames.map((frame) => {
      const sources = frameLayersSources(registry, frame, sessions);
      const kept = last.get(frame.key);
      if (
        kept?.session === sources.session &&
        kept?.usage === sources.usage &&
        kept?.elements === sources.elements
      )
        return [frame.key, kept] as const;
      same = false;
      return [frame.key, sources] as const;
    }),
  );
  return same ? last : next;
}

/** A kept model, and what else than the sources it came from. */
interface KeptModel {
  entryTitle: string;
  model: LayersModel;
  titles: ReadonlyMap<string, string>;
}

export function useFramesLayers(
  frames: readonly CanvasFramePlan[],
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>,
): FramesLayers {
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
  const last = useRef<SourcesByFrame>(new Map());
  const snapshot = useCallback(
    () => (last.current = nextSources(registry, frames, last.current)),
    [frames, registry],
  );
  const sources = useSyncExternalStore(subscribe, snapshot, snapshot);
  const models = useRef(new WeakMap<FrameLayersSources, KeptModel>());
  return useMemo(() => {
    const sourcesOf = (frame: CanvasFramePlan | undefined) =>
      (frame && sources.get(frame.key)) ?? frameLayersSources(registry, frame);
    return {
      holds: (frame) => layersHold(sourcesOf(frame)),
      model: (frame) => {
        const from = sourcesOf(frame);
        const entryTitle = frame?.entry.title ?? "";
        const kept = models.current.get(from);
        if (kept?.entryTitle === entryTitle && kept.titles === titles)
          return kept.model;
        const { elements, usage } = from;
        const model = layersModel({ elements, entryTitle, titles, usage });
        models.current.set(from, { entryTitle, model, titles });
        return model;
      },
    };
  }, [registry, sources, titles]);
}
