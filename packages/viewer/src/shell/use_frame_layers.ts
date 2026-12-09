/**
 * The Layers model of the frame that Inspect lists: the frame that holds the
 * selection, else the first frame that the canvas draws. Inspect computes it
 * once, and the Layers head and the Selection section both take its
 * element-details line, so the two places never disagree. The model follows
 * the frame's newest mounted session: a mount, a replacement, a disposal, a
 * usage revision, and each change of the session's element state. A frame
 * without a session waits while it holds a page, which its mount reads, and
 * is unavailable while it holds none, such as a removed variant's frame.
 */

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

import type { CatalogueUsage } from "@mokly/model";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { frameSessions } from "./canvas_selection_frames.js";
import {
  FRAME_USAGE_UNAVAILABLE,
  type FrameElementState,
} from "./frame_element_session.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import {
  frameLayersSources,
  layersModel,
  type LayersModel,
} from "./layers_model.js";

/** The sources of the model at one moment, with the session they came from. */
interface FrameLayersSources {
  session: ShellFrameSession | undefined;
  usage: CatalogueUsage;
  elements: FrameElementState;
}

const PENDING: CatalogueUsage = { status: "pending" };
const UNAVAILABLE: CatalogueUsage = { status: "unavailable" };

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
    const session =
      registry && frame
        ? frameSessions(registry.values(), [frame]).get(frame.key)
        : undefined;
    const next: FrameLayersSources =
      registry && session
        ? { session, ...frameLayersSources(registry, session) }
        : {
            session,
            usage: frame?.view ? PENDING : UNAVAILABLE,
            elements: FRAME_USAGE_UNAVAILABLE,
          };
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
