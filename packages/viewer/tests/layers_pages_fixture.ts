/**
 * Hand-worked pages of the Layers tests, and the shown rows as indented
 * lines: `▾` open, `▸` closed, `·` with no rows below, and `*` on the marked
 * row. An element row reads as its name and session id, a component row as
 * its title, instance id, and copy, and a slot row as its name, writer, and
 * range.
 */

import type { ElementLayers } from "@mokly/frame";

import type { FrameElementState } from "../src/shell/frame_element_session.js";
import {
  layersModel,
  type LayersTreeModel,
} from "../src/shell/layers_model.js";
import { DEFAULT_OPEN_ROWS } from "../src/shell/layers_open_rows.js";
import {
  layersRows,
  type LayersLayer,
  type LayersRow,
} from "../src/shell/layers_rows.js";

import {
  elementLayers,
  inst,
  instance,
  pageLayers,
  ranges,
  readyUsage,
  slot,
  slotOf,
  type ReadyUsage,
} from "./layers_fixture.js";

const MARKS = { open: "▾", closed: "▸", none: "·" } as const;

function layerName(layer: LayersLayer): string {
  if (layer.kind === "element") return `${layer.name} (${layer.element})`;
  if (layer.kind === "slot")
    return `${layer.name} · from ${layer.writer} (${layer.range})`;
  return `${layer.title} · ${layer.instanceId} (${layer.range})`;
}

export function lines(rows: readonly LayersRow[]): string[] {
  return rows.map(
    (row) =>
      `${"  ".repeat(row.depth)}${MARKS[row.disclosure]} ${layerName(row.layer)}${
        row.marked ? " *" : ""
      }`,
  );
}

export const TITLES: ReadonlyMap<string, string> = new Map([
  ["components/action", "Action"],
  ["components/badge", "Badge"],
  ["components/card", "Card"],
  ["components/frame", "Frame"],
  ["components/icon", "Icon"],
  ["components/note", "Note"],
  ["components/panel", "Panel"],
  ["components/toolbar", "Toolbar"],
]);

/** A page: its ready usage, and the layers that its frame lists. */
export interface LayersPage {
  usage: ReadyUsage;
  list: ElementLayers;
}

/** A frame that listed the layers of `page`. */
export function listed(page: LayersPage): FrameElementState {
  return {
    kind: "ready",
    layers: pageLayers(page.usage, page.list),
    usage: page.usage,
    mounted: {
      dispose() {},
      highlight: async () => undefined,
      listInstanceBoundaries: async () => [],
      scrollTo: async () => undefined,
      subscribe: () => () => undefined,
      listElements: async () => page.list,
      listElementBoundaries: async () => [],
      elementBoxModel: async () => null,
      scrollToElement: async () => undefined,
      pickElements: async () => undefined,
    },
  };
}

/** Every row of a tree, with each row that holds rows open. */
export function openRows(tree: LayersTreeModel): LayersRow[] {
  let state = DEFAULT_OPEN_ROWS;
  for (;;) {
    const rows = layersRows(tree, state, undefined);
    const open = new Set(rows.map(({ id }) => id));
    if (open.size === state.open.size) return rows;
    state = { ...DEFAULT_OPEN_ROWS, open };
  }
}

export const allRows = (tree: LayersTreeModel): string[] =>
  lines(openRows(tree));

/** The tree of a page in one element state. */
export function treeOf(
  page: LayersPage,
  elements: FrameElementState = listed(page),
): LayersTreeModel {
  const { tree } = layersModel({
    usage: page.usage,
    elements,
    entryTitle: "Welcome",
    titles: TITLES,
  });
  if (!tree) throw new Error("A ready usage gives a tree.");
  return tree;
}

const welcomeRanges = ranges(
  [inst("toolbar")],
  [slotOf("toolbar-children"), 0],
  [inst("action"), 1],
  [inst("badge")],
  [inst("note")],
  [inst("card")],
  [slotOf("card-footer"), 5],
  [inst("hint"), 6],
);

/**
 * Welcome passes an Action into the Toolbar's slot. A Badge that renders
 * nothing and a Note that renders only text stand at one place in the
 * section. The Card's footer slot holds only text and a Hint that renders
 * nothing.
 */
export const WELCOME = {
  usage: readyUsage({
    instances: [
      instance(
        "action",
        "components/action",
        "save",
        undefined,
        "toolbar-children",
      ),
      instance("badge", "components/badge", "new"),
      instance("card", "components/card", "main"),
      instance("hint", "components/note", "help", undefined, "card-footer"),
      instance("note", "components/note", "tip"),
      instance("toolbar", "components/toolbar", "top"),
    ],
    slots: [
      slot("card-footer", "card", "footer"),
      slot("toolbar-children", "toolbar", "children"),
    ],
    ranges: welcomeRanges,
  }),
  list: elementLayers(
    welcomeRanges,
    [
      ["main.page", null, null],
      ["header", 0, null],
      ["div.toolbar", 1, 0],
      ["span.label", 2, 0],
      ["p.intro", 2, 1],
      ["a.action", 4, 2],
      ["section", 0, null],
      ["h2", 6, null],
      ["small", 7, null],
      ["p", 6, null],
      ["article.card", 6, 5],
    ],
    { 3: [6, 1], 4: [6, 1], 6: [10, 0], 7: [10, 0] },
  ),
};

const galleryRanges = ranges(
  [inst("card")],
  [inst("panel"), 0],
  [slotOf("panel-children"), 1],
  [inst("badge"), 2],
  [inst("frame"), 0],
  [slotOf("frame-children"), 4],
  [inst("badge"), 5],
);

/** A Card passes its Badge into a Panel's slot and a Frame's slot. */
export const GALLERY = {
  usage: readyUsage({
    instances: [
      instance("badge", "components/badge", "new", undefined, "card-children"),
      instance("card", "components/card", "main"),
      instance("frame", "components/frame", "inner", "card"),
      instance("panel", "components/panel", "outer", "card"),
    ],
    slots: [
      slot("frame-children", "frame", "children", "card"),
      slot("panel-children", "panel", "children", "card"),
    ],
    ranges: galleryRanges,
  }),
  list: elementLayers(galleryRanges, [
    ["article.card", null, 0],
    ["div.panel", 0, 1],
    ["b.badge", 1, 3],
    ["div.frame", 0, 4],
    ["b.badge", 3, 6],
  ]),
};
