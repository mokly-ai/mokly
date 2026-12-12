/**
 * Escape steps the canvas selection of Inspect up one level. From an element
 * that is a top element of its holding component's region, it selects that
 * component, with the copy that holds the element. From another element, it
 * selects the parent element, and from a child of `body` that belongs to the
 * entry, it clears the selection. From an instance, it selects the component
 * that holds the chosen copy, with the copy that holds that copy, and from an
 * outermost instance it clears the selection. From a frame, it clears the
 * selection. A step that lacks the usage or the layers that it reads clears
 * the selection too, because it cannot know the level above.
 */

import type { CatalogueUsage } from "@mokly/model";

import type {
  CanvasSelected,
  CanvasSelectionAction,
  CanvasSelectionState,
} from "./canvas_selection.js";
import { listedElements } from "./frame_element_details.js";
import type { FrameElementState } from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
import { layerOf, type FrameLayers } from "./frame_layers.js";
import type { ShellFrameSession } from "./frame_registry.js";
import {
  copyHolder,
  elementHolder,
  rangeIndex,
  type HoldingRange,
} from "./holding_component.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

/** What the step reads of the selection's frame. */
export interface EscapeEvidence {
  /** The frame's ready usage, or none while it is not ready. */
  usage: Extract<CatalogueUsage, { status: "ready" }> | undefined;
  /** The frame's listed layers, while the frame has element details. */
  layers: FrameLayers | undefined;
}

function holderSelection(
  frame: string,
  holder: HoldingRange | undefined,
): CanvasSelected | undefined {
  return (
    holder && {
      kind: "instance",
      frame,
      key: holder.key,
      copy: holder.id,
    }
  );
}

/** The selection that an Escape steps up to, or none when it clears. */
export function escapeStep(
  selected: CanvasSelected,
  { usage, layers }: EscapeEvidence,
): CanvasSelected | undefined {
  if (selected.kind === "frame" || !usage) return undefined;
  const { frame } = selected;
  const ranges = usage.ranges;
  if (selected.kind === "instance") {
    const copy = keptCopy(copiesOf(ranges, selected.key), selected.copy);
    const index = copy === undefined ? undefined : rangeIndex(copy);
    return index === undefined
      ? undefined
      : holderSelection(frame, copyHolder(ranges, index));
  }
  const parent = layers && layerOf(layers, selected.element)?.parent;
  if (!layers || parent === undefined) return undefined;
  const holder = elementHolder(layers, ranges, selected.element);
  if (
    holder &&
    (parent === null ||
      elementHolder(layers, ranges, parent)?.index !== holder.index)
  )
    return holderSelection(frame, holder);
  return parent === null
    ? undefined
    : { kind: "element", frame, element: parent };
}

/**
 * The action of an Escape on the canvas selection: a step up on the
 * document that holds the selection, with the frame's listed layers of
 * `listedElements`, which shows the Selection section, or a clear.
 */
export function escapeAction(
  state: CanvasSelectionState,
  session: ShellFrameSession | undefined,
  elements: FrameElementState | undefined,
): CanvasSelectionAction {
  const selected = state.selected;
  const current =
    session &&
    (state.generation === undefined || state.generation === session.generation);
  const usage = current ? readyFrameUsage(session) : undefined;
  const layers = listedElements(usage, elements)?.layers;
  const step = selected && usage && escapeStep(selected, { usage, layers });
  return step
    ? {
        type: "select",
        generation: session?.generation,
        selected: step,
        reveal: true,
      }
    : { type: "clear" };
}
