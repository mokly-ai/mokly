import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { clickCopy } from "./canvas_click_copy.js";
import type { CanvasSelected } from "./canvas_selection.js";
import { elementHolder, holdingRanges } from "./holding_component.js";

interface CanvasClick {
  frame: string;
  selected: CanvasSelected | undefined;
  key: string | null;
  element: number | undefined;
  map: ElementMapV1 | undefined;
  ranges: readonly ComponentRangeRecord[];
}

/**
 * Decide what a canvas click can select with the frame's checked evidence.
 * An instance that a click selects takes the copy of `clickCopy`.
 */
export function canvasClickSelection({
  frame,
  selected,
  key,
  element,
  map,
  ranges,
}: CanvasClick): CanvasSelected | undefined {
  const current = selected?.frame === frame ? selected : undefined;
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
  if (element === undefined || !map?.rows[element]) return;
  if (key === null) return { kind: "element", frame, element };
  const region = map.rows[element]?.[3];
  for (const holder of holdingRanges(ranges, region ?? undefined))
    if (holder.key === key) return { kind: "element", frame, element };
}
