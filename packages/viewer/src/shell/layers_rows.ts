/**
 * The rows that a Layers tree shows: what each row names, the path of a
 * selection, and the rows under open rows. A component row names its copy,
 * its instance, and what a press selects: its own copy with element details,
 * else the first copy of the key. An element row names its element, and a
 * slot row names its slot and the writer of the content: the entry's title
 * or the title of the writing instance's component. The cost of the shown
 * rows is proportional to their number, not to the number of layers. An
 * element row and a selected element name the element by its session id.
 */

import type { ComponentSlotRecord } from "@mokly/model";
import type { LayersDisclosure } from "@mokly/ui/layers-tree";

import type { CanvasSelected } from "./canvas_selection.js";
import { layerName } from "./frame_layers.js";
import { rangeIndex } from "./holding_component.js";
import { copiesOf, firstCopy, keptCopy } from "./instance_copies.js";
import { NO_ROW } from "./layers_links.js";
import type { LayersTreeModel } from "./layers_model.js";
import { isRowOpen, type LayersOpenRows } from "./layers_open_rows.js";

/** What one row of the tree names. */
export type LayersLayer =
  | {
      kind: "component";
      /** The range id of the row's copy. */
      range: string;
      key: string;
      title: string;
      instanceId: string;
      /** The instance and the chosen copy that a press of the row selects. */
      select: { key: string; copy: string };
    }
  | { kind: "element"; element: number; name: string }
  | { kind: "slot"; range: string; name: string; writer: string };

/** One shown row: its depth, its disclosure, and whether it is marked. */
export interface LayersRow {
  id: string;
  depth: number;
  disclosure: LayersDisclosure;
  marked: boolean;
  layer: LayersLayer;
}

/** A row's id, which names the same row in each tree of one frame. */
function rowId(tree: LayersTreeModel, row: number): string {
  const { elements } = tree.links;
  if (row < elements) return `element:${tree.layers?.layers[row]?.element}`;
  const { id, target } = tree.usage.ranges[row - elements]!;
  if (target.kind === "instance") return `instance:${id}:${target.instanceKey}`;
  return target.kind === "slot" ? `slot:${id}:${target.slotKey}` : `root:${id}`;
}

function title(tree: LayersTreeModel, componentId: string | undefined): string {
  if (componentId === undefined) return "";
  return tree.titles.get(componentId) ?? componentId;
}

function writer(tree: LayersTreeModel, slot: ComponentSlotRecord | undefined) {
  if (!slot || slot.owner.kind === "entry") return tree.entryTitle;
  return title(tree, tree.instances.get(slot.owner.instanceKey)?.componentId);
}

/** What a row names. */
function rowLayer(tree: LayersTreeModel, row: number): LayersLayer {
  const { elements } = tree.links;
  const layer = row < elements ? tree.layers?.layers[row] : undefined;
  if (layer)
    return { kind: "element", element: layer.element, name: layerName(layer) };
  const ranges = tree.usage.ranges;
  const { id, target } = ranges[row - elements]!;
  if (target.kind !== "instance") {
    const slot =
      target.kind === "slot" ? tree.slots.get(target.slotKey) : undefined;
    return {
      kind: "slot",
      range: id,
      name: slot?.name ?? "",
      writer: writer(tree, slot),
    };
  }
  const key = target.instanceKey;
  const record = tree.instances.get(key);
  const copy = tree.layers ? id : (firstCopy(ranges, key) ?? id);
  return {
    kind: "component",
    range: id,
    key,
    title: title(tree, record?.componentId),
    instanceId: record?.id ?? "",
    select: { key, copy },
  };
}

/**
 * The row of a selection: a selected element's row, and the component row of
 * a selected instance's chosen copy. A chosen copy that the usage no longer
 * gives the key stands for the first copy, as the selection's next reconcile
 * makes it. A frame, and no selection, have no row.
 */
function selectionRow(
  tree: LayersTreeModel,
  selected: CanvasSelected | undefined,
): number | undefined {
  const { elements } = tree.links;
  if (selected?.kind === "element")
    return tree.layers?.positions.get(selected.element);
  if (selected?.kind !== "instance") return undefined;
  const copy = keptCopy(
    copiesOf(tree.usage.ranges, selected.key),
    selected.copy,
  );
  const index = copy === undefined ? undefined : rangeIndex(copy);
  return index === undefined ? undefined : elements + index;
}

/** The first child of a selection, with the frame above the tree's top rows. */
export function firstChildLayer(
  tree: LayersTreeModel | undefined,
  selected: CanvasSelected | undefined,
): LayersLayer | undefined {
  if (!tree || !selected) return undefined;
  const row = selectionRow(tree, selected);
  const child =
    selected.kind === "frame"
      ? tree.links.firstTop
      : row === undefined
        ? NO_ROW
        : (tree.links.firstChild[row] ?? NO_ROW);
  return child === NO_ROW ? undefined : rowLayer(tree, child);
}

/**
 * The ids of the rows from the top of the tree down to a selection's own
 * row, which is the marked row. A selection without a row has no path.
 */
export function layersPath(
  tree: LayersTreeModel | undefined,
  selected: CanvasSelected | undefined,
): readonly string[] {
  const row = tree && selectionRow(tree, selected);
  if (!tree || row === undefined) return [];
  const { parent } = tree.links;
  const rows: number[] = [];
  // Valid data nests the rows; the bound keeps any other data finite.
  for (let at = row; at !== NO_ROW && rows.length < parent.length;) {
    rows.push(at);
    at = parent[at] ?? NO_ROW;
  }
  return rows.reverse().map((at) => rowId(tree, at));
}

/** The rows under open rows, in page order, with the marked row. */
export function layersRows(
  tree: LayersTreeModel,
  state: LayersOpenRows,
  marked: string | undefined,
): LayersRow[] {
  const { defaultOpen, firstChild, firstTop, nextSibling } = tree.links;
  const shown: LayersRow[] = [];
  const pending: number[] = firstTop === NO_ROW ? [] : [firstTop];
  const depths: number[] = firstTop === NO_ROW ? [] : [0];
  while (pending.length > 0) {
    const row = pending.pop()!;
    const depth = depths.pop()!;
    const id = rowId(tree, row);
    const child = firstChild[row] ?? NO_ROW;
    const open =
      child !== NO_ROW && isRowOpen(state, id, defaultOpen?.[row] === 1);
    shown.push({
      id,
      depth,
      disclosure: child === NO_ROW ? "none" : open ? "open" : "closed",
      marked: id === marked,
      layer: rowLayer(tree, row),
    });
    // The next sibling waits below the children, which come first.
    const sibling = nextSibling[row] ?? NO_ROW;
    if (sibling !== NO_ROW) {
      pending.push(sibling);
      depths.push(depth);
    }
    if (open) {
      pending.push(child);
      depths.push(depth + 1);
    }
  }
  return shown;
}
