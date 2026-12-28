/**
 * The drawn highlight of the workspace: the overlay of its masks and labels,
 * from the frames' boundary lists at each frame's depth, with the drawn sizes
 * that its labels and masks read, and the focus after a press of a label.
 */

import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import type { ShellFrameGeometryController } from "./frame_geometry_controller.js";
import { readyFrameRanges } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import {
  drawnCanvasSelection,
  highlightKeys,
  selectionDepth,
  type HighlightCanvas,
  type HighlightFocus,
} from "./highlight_focus.js";
import { firstCopy } from "./instance_copies.js";
import { useLabelMeasures } from "./use_label_measures.js";
import type { InspectedEntry } from "./workspace_data.js";
import { useGeometryCycle } from "./workspace_inspection_geometry.js";
import {
  workspaceHighlightLabels,
  WorkspaceInspectionOverlay,
  type WorkspaceHighlightLabel,
} from "./workspace_inspection_labels.js";

/**
 * The press of a label that has focus. The press selects the label's copy,
 * so its label gives way to the selection's name tag and leaves the page.
 * Focus then moves to the right panel's selected tab, which names the tab
 * that the press opened, as after an Escape that ends the highlight. A label
 * that still draws after the press keeps its focus.
 */
function useLabelPressFocus(
  layer: RefObject<HTMLDivElement | null>,
  labels: readonly WorkspaceHighlightLabel[],
  tab: RefObject<HTMLElement | null> | undefined,
  onSelect: ((label: WorkspaceHighlightLabel) => void) | undefined,
): ((label: WorkspaceHighlightLabel) => void) | undefined {
  const pressed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const id = pressed.current;
    if (id === undefined) return;
    pressed.current = undefined;
    if (!labels.some((label) => label.id === id))
      tab?.current?.focus({ preventScroll: true });
  });
  if (!onSelect) return undefined;
  return (label) => {
    const element = layer.current;
    const focused = element?.ownerDocument.activeElement;
    pressed.current =
      focused && element.contains(focused) ? label.id : undefined;
    onSelect(label);
  };
}

/**
 * The drawn highlight of the workspace: the masks and the labels of the
 * instances at each frame's depth, from the frames' ready boundary lists,
 * while `drawn`. In Inspect, on the frame that holds the selection, the
 * label of the selected copy gives way to the name tag, and on every frame a
 * label that the name tag covers gives way. It hears each new measurement
 * of the geometry itself, so a pan or a zoom renders the overlay again, not
 * the workspace.
 */
export function WorkspaceHighlightOverlay({
  canvas,
  data,
  drawn,
  focus,
  geometry,
  layer,
  onSelect,
  selection,
  sessions,
  tab,
}: {
  canvas: HighlightCanvas;
  data: InspectedEntry;
  /** Whether the highlight draws. */
  drawn: boolean;
  focus: HighlightFocus | undefined;
  geometry: ShellFrameGeometryController | undefined;
  layer: RefObject<HTMLDivElement | null>;
  onSelect: ((label: WorkspaceHighlightLabel) => void) | undefined;
  /** The drawn canvas selection, whose name tag the labels give way to. */
  selection: RefObject<HTMLDivElement | null> | undefined;
  sessions: readonly ShellFrameSession[];
  /** The right panel's selected tab, which takes the focus of a pressed label. */
  tab: RefObject<HTMLElement | null> | undefined;
}): ReactNode {
  useGeometryCycle(geometry, drawn);
  const measures = useLabelMeasures({ layer, selection });
  const measured = drawn
    ? sessions.flatMap((session) => {
        const result = geometry?.snapshot(session).result;
        return result?.kind === "ready"
          ? [
              {
                boundaries: result.boundaries,
                keys: highlightKeys(session, focus),
                session,
              },
            ]
          : [];
      })
    : [];
  const { selected, session } = drawnCanvasSelection(canvas);
  const copy =
    selected?.kind === "instance"
      ? (selected.copy ?? firstCopy(readyFrameRanges(session), selected.key))
      : undefined;
  const labels = workspaceHighlightLabels(data, measured, {
    size: measures.size,
    nameTag: measures.nameTag,
    selected:
      selected?.kind === "instance" && session && copy !== undefined
        ? { copy, key: selected.key, session }
        : undefined,
  });
  measures.record(labels);
  const press = useLabelPressFocus(layer, labels, tab, onSelect);
  const depth =
    selected && measured.some((frame) => frame.session === session)
      ? selectionDepth(selected)
      : undefined;
  return (
    <WorkspaceInspectionOverlay
      clear={measures.marks}
      depth={depth}
      labels={labels}
      layerRef={layer}
      measured={measured}
      onSelect={press}
    />
  );
}
