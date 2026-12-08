import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import type { CanvasSelected } from "./canvas_selection.js";

interface CanvasClick {
  frame: string;
  selected: CanvasSelected | undefined;
  key: string | null;
  element: number | undefined;
  map: ElementMapV1 | undefined;
  ranges: readonly ComponentRangeRecord[];
}

/** Decide what a canvas click can select with the frame's checked evidence. */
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
      : current?.kind === "element"
        ? holdingComponents(map, current.element, ranges).next().value
        : undefined;
  if (key !== null && key !== component)
    return { kind: "instance", frame, key };
  if (element === undefined || !map?.rows[element]) return;
  if (key === null) return { kind: "element", frame, element };
  for (const holder of holdingComponents(map, element, ranges))
    if (holder === key) return { kind: "element", frame, element };
}

function* holdingComponents(
  map: ElementMapV1 | undefined,
  element: number,
  ranges: readonly ComponentRangeRecord[],
): Generator<string, undefined> {
  const region = map?.rows[element]?.[3];
  if (region === null || region === undefined) return;
  let range = ranges[region];
  while (range) {
    if (range.target.kind === "instance") yield range.target.instanceKey;
    const parent = range.parentId;
    range = parent === undefined ? undefined : ranges[Number(parent.slice(2))];
  }
}
