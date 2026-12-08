/**
 * The box of the canvas selection on its frame: a selected instance's, with
 * its chosen copy, through `InstanceBoxModelReader`, and a selected
 * element's through `ElementBoxModelReader`. The canvas outline, the
 * Selection section, the pill, and the phone's sheet pan read it. A frame
 * selection, and no selection, have none.
 */

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import type { CanvasSelected } from "./canvas_selection.js";
import { ElementBoxModelReader } from "./element_box_model.js";
import type { FrameBoxReader } from "./frame_box_reader.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import {
  InstanceBoxModelReader,
  type InstanceBoxReading,
} from "./instance_box_model.js";

/** Render again at each reading of `reader`, and keep it connected. */
function useConnected<Target>(reader: FrameBoxReader<Target> | undefined) {
  const subscribe = useCallback(
    (listener: () => void) => reader?.subscribe(listener) ?? (() => {}),
    [reader],
  );
  const snapshot = useCallback(() => reader?.snapshot(), [reader]);
  useSyncExternalStore(subscribe, snapshot, () => undefined);
  useEffect(() => reader?.connect(), [reader]);
}

/** The box of the selected instance or element on its session. */
export function useSelectionBoxModel(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession | undefined,
  selected: CanvasSelected | undefined,
): InstanceBoxReading | undefined {
  const { copy, key } = selected?.kind === "instance" ? selected : {};
  const element = selected?.kind === "element" ? selected.element : undefined;
  const readers = useMemo(
    () =>
      registry && {
        instance: new InstanceBoxModelReader(registry),
        element: new ElementBoxModelReader(registry),
      },
    [registry],
  );
  useConnected(readers?.instance);
  useConnected(readers?.element);
  useEffect(
    () => readers?.instance.select(session, key, copy),
    [copy, key, readers, session],
  );
  useEffect(
    () => readers?.element.select(session, element),
    [element, readers, session],
  );
  if (key !== undefined) return readers?.instance.read(session, key, copy);
  return readers?.element.read(session, element);
}
