/**
 * Hand-worked pages for the tests of the canvas selection's steps and of the
 * Layers model: usage records with their ranges, and the element layers that
 * a frame lists for them. A page names each element by its position in tree
 * order, and the layer at position `n` has the session id `n + 1`.
 */

import type { ElementLayers } from "@mokly/frame";
import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentRangeTarget,
  ComponentSlotRecord,
} from "@mokly/model";

import { frameLayers, type FrameLayers } from "../src/shell/frame_layers.js";

import {
  entryInstanceKey,
  expectedPropsKey,
  expectedSlotKey,
} from "./expected_keys.js";

export type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

/** An instance that the entry writes, or that the instance `owner` writes. */
export function instance(
  key: string,
  componentId: string,
  id: string,
  owner?: string,
  slotKey?: string,
): ComponentInstanceRecord {
  return {
    key,
    id,
    componentId,
    owner:
      owner === undefined
        ? { kind: "entry" }
        : { kind: "instance", instanceKey: owner },
    ...(slotKey === undefined ? {} : { slotKey }),
    order: 0,
    props: {},
    propsKey: expectedPropsKey([]),
  };
}

/** A slot of the instance `receiver`, whose content `owner` writes. */
export function slot(
  key: string,
  receiver: string,
  name: string,
  owner?: string,
): ComponentSlotRecord {
  return {
    key,
    instanceKey: receiver,
    name,
    owner:
      owner === undefined
        ? { kind: "entry" }
        : { kind: "instance", instanceKey: owner },
  };
}

export const root = (): ComponentRangeTarget => ({ kind: "root" });
export const inst = (key: string): ComponentRangeTarget => ({
  kind: "instance",
  instanceKey: key,
});
export const slotOf = (key: string): ComponentRangeTarget => ({
  kind: "slot",
  slotKey: key,
});

/** The ranges `r-0`, `r-1`, ... of a page: each target and its parent's index. */
export function ranges(
  ...entries: readonly (readonly [ComponentRangeTarget, number?])[]
): ComponentRangeRecord[] {
  return entries.map(([target, parent], index) => ({
    id: `r-${index}`,
    target,
    ...(parent === undefined ? {} : { parentId: `r-${parent}` }),
  }));
}

/**
 * A page that passes the viewer's checks of its usage and its layers: a
 * Toolbar whose slot holds an Action that the entry writes, with the keys
 * that the viewer computes when it reads a family file.
 */
export function listedPage(): { usage: ReadyUsage; list: ElementLayers } {
  const toolbar = entryInstanceKey("top");
  const children = expectedSlotKey(toolbar, "children");
  const action = entryInstanceKey("save", children);
  const pageRanges = ranges(
    [inst(toolbar)],
    [slotOf(children), 0],
    [inst(action), 1],
  );
  const list = elementLayers(pageRanges, [
    ["main", null, null],
    ["div.toolbar", 0, 0],
    ["p", 1, 1],
    ["button.action", 2, 2],
  ]);
  return {
    usage: readyUsage({
      instances: [
        instance(toolbar, "components/toolbar", "top"),
        instance(action, "components/action", "save", undefined, children),
      ],
      slots: [slot(children, toolbar, "children")],
      ranges: pageRanges,
    }),
    list,
  };
}

export function readyUsage(
  usage: Omit<ReadyUsage, "status" | "slots"> & {
    slots?: ComponentSlotRecord[];
  },
): ReadyUsage {
  return { status: "ready", slots: [], ...usage };
}

/**
 * One element: its tag with its first class, such as `div.toolbar`, the
 * position of its parent element, and its owner region.
 */
export type PageElement = readonly [
  name: string,
  parent: number | null,
  region: number | null,
];

/**
 * The place of a region that holds no element: the position of its parent
 * element, or null for `body`, and its position among that parent's
 * children.
 */
export type PagePlace = readonly [parent: number | null, position: number];

/** The session id of the layer at a position of a page. */
export const layerId = (position: number): number => position + 1;

/** The own-text digest of an element without own text. */
const NO_TEXT = 2166136261;

/**
 * The layer list of a page, as a frame gives it: the elements in tree order,
 * and the place of each region that holds no element, by the region's index.
 */
export function elementLayers(
  pageRanges: readonly ComponentRangeRecord[],
  elements: readonly PageElement[],
  places: Readonly<Record<number, PagePlace>> = {},
): ElementLayers {
  return {
    layers: elements.map(([name, parent, region], position) => {
      const [tag = name, className] = name.split(".");
      return {
        element: layerId(position),
        tag,
        namespace: "html",
        parent: parent === null ? null : layerId(parent),
        region: region === null ? null : `r-${region}`,
        id: null,
        className: className ?? null,
        text: NO_TEXT,
      };
    }),
    places: pageRanges.flatMap((_, index) => {
      const place = places[index];
      if (!place) return [];
      const [parent, position] = place;
      return [
        {
          region: `r-${index}`,
          parent: parent === null ? null : layerId(parent),
          position,
        },
      ];
    }),
  };
}

/** The viewer's table of a page's layers, which must follow the wire rules. */
export function pageLayers(
  usage: ReadyUsage,
  list: ElementLayers,
): FrameLayers {
  const table = frameLayers(list, usage.ranges);
  if (!table) throw new Error("The page's layers break a rule of the wire.");
  return table;
}
