/**
 * The depth of each frame's highlight. At the outermost depth, a frame's
 * highlight draws the instances that its entry owns. In Inspect, the canvas
 * selection focuses the highlight of its own frame: a selected instance that
 * a component holds, by the usage ranges, focuses it on itself and its
 * siblings, the instances that the same component holds. A selected element
 * whose holding component is nested focuses it on that component and its
 * siblings in the same way. The selected copy, or the copy that holds the
 * element, gives the holding component. Any other selection, the Browse tab,
 * a compare mode, and every other frame keep the outermost depth. Opening a Layers
 * row selects nothing, so it focuses nothing.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { drawnSelection, type CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { sessionListedElements } from "./frame_element_details.js";
import { frameEntryKeys, readyFrameUsage } from "./frame_instances.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import {
  copyHolder,
  elementHolder,
  holderTable,
  rangeIndex,
  type HoldingRange,
} from "./holding_component.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

/** The canvas selection, and the canvas mode of the shown tab. */
export interface HighlightCanvas {
  mode: CanvasMode;
  picks: {
    state: { selected: CanvasSelected | undefined };
    /** The session of each canvas frame, by the frame's key. */
    sessions: ReadonlyMap<string, ShellFrameSession>;
  };
}

/** The selection that the canvas draws in the shown tab, and its session. */
export function drawnCanvasSelection({ mode, picks }: HighlightCanvas): {
  selected: CanvasSelected | undefined;
  session: ShellFrameSession | undefined;
} {
  const selected = drawnSelection(mode, picks.state.selected);
  return {
    selected,
    session: selected && picks.sessions.get(selected.frame),
  };
}

/** The nested depth of one frame's highlight. */
export interface HighlightFocus {
  session: ShellFrameSession;
  /** The selected instance, or the selected element's holding component. */
  focused: string;
  /** The component that holds the focused instance's copy. */
  holder: string;
}

/** The copy that a selection focuses: the selected copy, or the element's holder. */
function focusedCopy(
  ranges: readonly ComponentRangeRecord[],
  selected: Exclude<CanvasSelected, { kind: "frame" }>,
  layers: FrameLayers | undefined,
): HoldingRange | undefined {
  if (selected.kind === "element")
    return layers && elementHolder(layers, ranges, selected.element);
  const copy = keptCopy(copiesOf(ranges, selected.key), selected.copy);
  const index = copy === undefined ? undefined : rangeIndex(copy);
  return copy === undefined || index === undefined
    ? undefined
    : { id: copy, index, key: selected.key };
}

/**
 * The nested depth that a drawn selection focuses on its session, with the
 * session's listed layers for an element; none at the outermost depth.
 */
export function highlightFocus(
  selected: CanvasSelected | undefined,
  session: ShellFrameSession | undefined,
  layers: FrameLayers | undefined,
): HighlightFocus | undefined {
  const usage = readyFrameUsage(session);
  if (!session || !usage || !selected || selected.kind === "frame")
    return undefined;
  const focused = focusedCopy(usage.ranges, selected, layers);
  const holder = focused && copyHolder(usage.ranges, focused.index);
  return focused && holder
    ? { session, focused: focused.key, holder: holder.key }
    : undefined;
}

/**
 * The instances of a frame's highlight, in key order: at the nested depth of
 * a focus on the frame, the focused instance and each instance that a copy
 * of the holding component holds; else the instances that the entry owns,
 * which a host's pick presents too.
 */
export function highlightKeys(
  session: ShellFrameSession,
  focus?: HighlightFocus | undefined,
): readonly string[] {
  if (focus?.session !== session) return frameEntryKeys(session);
  const usage = session.usage;
  if (usage.status !== "ready") return [];
  const ranges = usage.ranges;
  const holders = holderTable(ranges);
  const held = new Set([focus.focused]);
  ranges.forEach((range, index) => {
    const holder = ranges[holders[index] ?? -1]?.target;
    if (
      range.target.kind === "instance" &&
      holder?.kind === "instance" &&
      holder.instanceKey === focus.holder
    )
      held.add(range.target.instanceKey);
  });
  return usage.instances
    .filter((instance) => held.has(instance.key))
    .map((instance) => instance.key);
}

/** The focus of the canvas selection that the shown tab draws, if any. */
export function canvasHighlightFocus(
  canvas: HighlightCanvas,
  registry: ShellFrameRegistry | undefined,
): HighlightFocus | undefined {
  const { selected, session } = drawnCanvasSelection(canvas);
  const layers =
    selected?.kind === "element"
      ? sessionListedElements(registry, session)?.layers
      : undefined;
  return highlightFocus(selected, session, layers);
}

/**
 * The keys of each frame's highlight at its depth, as one value that changes
 * whenever a frame's keys change, so that a change of depth presents the
 * frames again and a move that keeps the keys presents nothing.
 */
export function highlightDepths(
  sessions: readonly ShellFrameSession[],
  focus: HighlightFocus | undefined,
): string {
  return JSON.stringify(
    sessions.map((session) => highlightKeys(session, focus)),
  );
}

/**
 * The mark of the depth that a selection gives a label layer: the selection's
 * frame and the instance or element that it holds, without the copy, which
 * a request to place the selection may not name yet. A frame has none.
 */
export function selectionDepth(selected: CanvasSelected): string | undefined {
  if (selected.kind === "frame") return undefined;
  return JSON.stringify([
    selected.frame,
    selected.kind,
    selected.kind === "instance" ? selected.key : selected.element,
  ]);
}
