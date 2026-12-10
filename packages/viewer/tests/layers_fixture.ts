/**
 * Hand-worked pages for the tests of the canvas selection's steps and of the
 * Layers model: usage records with their ranges, and an element map whose
 * region table follows those ranges.
 */

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentRangeTarget,
  ComponentSlotRecord,
  ElementMapV1,
  ElementPlace,
  ElementRow,
} from "@mokly/model";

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
 * A page that passes the viewer's checks of its usage and its map: a Toolbar
 * whose slot holds an Action that the entry writes, with the keys that the
 * viewer computes when it reads a family file, and the map's real tag
 * checksum.
 */
export function checkedPage(): { usage: ReadyUsage; map: ElementMapV1 } {
  const toolbar = entryInstanceKey("top");
  const children = expectedSlotKey(toolbar, "children");
  const action = entryInstanceKey("save", children);
  const pageRanges = ranges(
    [inst(toolbar)],
    [slotOf(children), 0],
    [inst(action), 1],
  );
  const map = elementMap(pageRanges, [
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
    // The FNV-1a tag checksum of main, div, p, and button.
    map: { ...map, tagChecksum: 3057958918 },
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
 * One element: its tag with its first class, such as `div.toolbar`, its
 * parent element, and its owner region.
 */
export type PageElement = readonly [
  name: string,
  parent: number | null,
  region: number | null,
];

/**
 * The element map of a page: the elements in number order, and the place of
 * each region that holds no element, by the region's index.
 */
export function elementMap(
  pageRanges: readonly ComponentRangeRecord[],
  elements: readonly PageElement[],
  places: Readonly<Record<number, ElementPlace>> = {},
): ElementMapV1 {
  const strings: string[] = [];
  const string = (value: string) => {
    const index = strings.indexOf(value);
    return index < 0 ? strings.push(value) - 1 : index;
  };
  const rows = elements.map(([name, parent, region]): ElementRow => {
    const [tag = name, className] = name.split(".");
    const classIndex = className === undefined ? null : string(className);
    return [string(tag), 0, parent, region, null, classIndex, null, 0];
  });
  return {
    schemaVersion: 1,
    count: rows.length,
    tagChecksum: 0,
    strings,
    regions: pageRanges.map(({ target }, index) => [
      target.kind,
      target.kind === "instance"
        ? target.instanceKey
        : target.kind === "slot"
          ? target.slotKey
          : null,
      places[index] ?? null,
    ]),
    rows,
  };
}
