/**
 * The selected element of a canvas, as the canvas, Inspect's Selection
 * section, and the compact layout's pill show it: its name, its tag and its
 * first class, and the details of `selected_element.ts`, from its frame's
 * listed layers and ready usage. It follows each list of the frame's layers.
 * The session id keeps naming the same element while the frame lists its
 * layers again, so the element keeps its details until a list no longer
 * holds it.
 */

import { useCallback, useSyncExternalStore } from "react";

import type { ElementRef } from "../host/types.js";

import type { CanvasSelected } from "./canvas_selection.js";
import { describeFrameElement } from "./frame_element_descriptions.js";
import { sessionListedElements } from "./frame_element_details.js";
import { readyFrameUsage } from "./frame_instances.js";
import { layerName, layerOf } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import {
  selectedElementDetails,
  type SelectedElementDetails,
} from "./selected_element.js";

/** A selected element, with its name and its Selection details. */
export interface SelectedElementView {
  /** The element's tag and its first class, such as `a.firna-view`. */
  name: string;
  details: SelectedElementDetails;
  /** The element's description, which a host keeps; none for a frame without a viewport. */
  ref: ElementRef | undefined;
}

export function useSelectedElement({
  entry,
  registry,
  selected,
  session,
  titles,
}: {
  /** The frame's entry: its title, and its source file when it has one. */
  entry: { title: string; source: string | undefined } | undefined;
  registry: ShellFrameRegistry | undefined;
  selected: CanvasSelected | undefined;
  /** The mounted session of the selection's frame. */
  session: ShellFrameSession | undefined;
  /** The title of each component, by its path. */
  titles: ReadonlyMap<string, string>;
}): SelectedElementView | undefined {
  const element = selected?.kind === "element" ? selected.element : undefined;
  const watched = element === undefined ? undefined : session;
  // A usage revision and each list of the layers change the element state.
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!registry || !watched) return () => {};
      const sessions = registry.subscribe(listener);
      const elements = registry.elements.subscribe(listener);
      return () => {
        sessions();
        elements();
      };
    },
    [registry, watched],
  );
  const snapshot = useCallback(
    () => sessionListedElements(registry, watched),
    [registry, watched],
  );
  const listed = useSyncExternalStore(subscribe, snapshot, () => undefined);
  if (element === undefined || !entry || !listed) return undefined;
  const layer = layerOf(listed.layers, element);
  const details = selectedElementDetails({
    element,
    entry,
    layers: listed.layers,
    titles,
    usage: readyFrameUsage(watched),
  });
  if (!details || !layer || !registry || !watched) return undefined;
  const ref = describeFrameElement(registry, watched, element) ?? undefined;
  return { name: layerName(layer), details, ref };
}
