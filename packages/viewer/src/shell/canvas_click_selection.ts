/**
 * What a canvas click in Inspect selects, under the
 * [element clicks](../../../../docs/protocol/mokly-viewer-element-selection.md#clicks),
 * from the frame's checked evidence. The innermost component under the
 * pointer decides the click. When it is the selected component, or the
 * holding component of the selected element, the click selects the element
 * under the pointer only when that component holds the element; otherwise
 * the selection stays. Another component takes the click, with the copy of
 * `clickCopy`. A click outside every component selects its element at once,
 * once the frame has a checked map. While Highlight components is on, a
 * click selects components only. The hover outline shows what this rule
 * gives at the pointer.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { clickCopy } from "./canvas_click_copy.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { elementHolder, holdingRanges } from "./holding_component.js";

interface CanvasClick {
  frame: string;
  selected: CanvasSelected | undefined;
  key: string | null;
  element: number | undefined;
  /** The frame's checked map, from `checkedElements`. */
  map: ElementMapV1 | undefined;
  ranges: readonly ComponentRangeRecord[];
  /** Whether a click selects components only, as under Highlight components. */
  componentsOnly?: boolean | undefined;
}

/**
 * Decide what a canvas click can select with the frame's checked evidence,
 * or none when the selection stays.
 */
export function canvasClickSelection({
  frame,
  selected,
  key,
  element,
  map,
  ranges,
  componentsOnly = false,
}: CanvasClick): CanvasSelected | undefined {
  const current =
    selected?.frame === frame && !componentsOnly ? selected : undefined;
  const component =
    current?.kind === "instance"
      ? current.key
      : current?.kind === "element" && map
        ? elementHolder(map, ranges, current.element)?.key
        : undefined;
  if (key !== null && key !== component)
    return {
      kind: "instance",
      frame,
      key,
      copy: clickCopy({ element, key, map, ranges }),
    };
  if (componentsOnly || element === undefined || !map?.rows[element]) return;
  if (key === null) return { kind: "element", frame, element };
  const region = map.rows[element]?.[3];
  for (const holder of holdingRanges(ranges, region ?? undefined))
    if (holder.key === key) return { kind: "element", frame, element };
}
