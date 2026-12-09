/**
 * The selected element of a canvas, as the canvas, Inspect's Selection
 * section, and the compact layout's pill show it: its name, its tag and its
 * first class, and the details of `selected_element.ts`, from its frame's
 * checked map and ready usage. It follows each check of the frame's map. An
 * element has none while its frame checks its map again, because the
 * element's number can point at another row until the check passes.
 */

import { useCallback, useSyncExternalStore } from "react";

import type { CanvasSelected } from "./canvas_selection.js";
import { sessionCheckedElements } from "./frame_element_details.js";
import { elementName } from "./frame_element_targets.js";
import { readyFrameUsage } from "./frame_instances.js";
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
  // A usage revision and each check of the map change the element state.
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
    () => sessionCheckedElements(registry, watched),
    [registry, watched],
  );
  const checked = useSyncExternalStore(subscribe, snapshot, () => undefined);
  if (element === undefined || !entry || !checked) return undefined;
  const details = selectedElementDetails({
    element,
    entry,
    map: checked.map,
    titles,
    usage: readyFrameUsage(watched),
  });
  return details && { name: elementName(checked.map, element), details };
}
