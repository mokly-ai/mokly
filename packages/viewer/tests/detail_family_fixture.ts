/** The component family of the detail round trip, which holds every position field. */

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentSlotRecord,
  DetailView,
  EntryDetail,
} from "@mokly/model";

import {
  entryInstanceKey,
  expectedPropsKey,
  expectedSlotKey,
  ownedInstanceKey,
} from "./expected_keys.js";

const FRAME = entryInstanceKey("frame");
const CONTENT = expectedSlotKey(FRAME, "content");
const PANEL = ownedInstanceKey(FRAME, "panel");
const BODY = expectedSlotKey(PANEL, "body");
const ACTION = entryInstanceKey("action", CONTENT);
const EMPTY = expectedPropsKey([]);

/** The entry's frame. The variant gives it other props, so its key has two records. */
export function frame(tone: string): ComponentInstanceRecord {
  return {
    key: FRAME,
    id: "frame",
    componentId: "components/frame",
    owner: { kind: "entry" },
    order: 0,
    props: { tone: ["string", tone] },
    propsKey: expectedPropsKey([["tone", ["string", tone]]]),
  };
}

/** The frame's panel, whose owner is the frame. */
export const panel: ComponentInstanceRecord = {
  key: PANEL,
  id: "panel",
  componentId: "components/panel",
  owner: { kind: "instance", instanceKey: FRAME },
  order: 0,
  props: {},
  propsKey: EMPTY,
};

// Three siblings that the entry supplies to the frame's content slot. Their
// keys sort as caption, action, title, the reverse of their input order.
export const title: ComponentInstanceRecord = {
  key: entryInstanceKey("title", CONTENT),
  id: "title",
  componentId: "components/text",
  owner: { kind: "entry" },
  slotKey: CONTENT,
  order: 0,
  props: { text: ["string", "Open"] },
  propsKey: expectedPropsKey([["text", ["string", "Open"]]]),
};
export const action: ComponentInstanceRecord = {
  key: ACTION,
  id: "action",
  componentId: "components/button",
  owner: { kind: "entry" },
  slotKey: CONTENT,
  order: 1,
  props: {
    zeta: ["boolean", true],
    "\u{1F600}": ["null"],
    "\uFF5E": ["number", "-0"],
    alpha: ["array", [["string", "x"]]],
  },
  // UTF-16 order puts the surrogate pair of U+1F600 before U+FF5E.
  propsKey: expectedPropsKey([
    ["alpha", ["array", [["string", "x"]]]],
    ["zeta", ["boolean", true]],
    ["\u{1F600}", ["null"]],
    ["\uFF5E", ["number", "-0"]],
  ]),
};
export const caption: ComponentInstanceRecord = {
  key: entryInstanceKey("caption", CONTENT),
  id: "caption",
  componentId: "components/text",
  owner: { kind: "entry" },
  slotKey: CONTENT,
  order: 2,
  props: {},
  propsKey: EMPTY,
};

/** The action's icon, whose owner is the action. */
export const icon: ComponentInstanceRecord = {
  key: ownedInstanceKey(ACTION, "icon"),
  id: "icon",
  componentId: "components/icon",
  owner: { kind: "instance", instanceKey: ACTION },
  order: 0,
  props: {},
  propsKey: EMPTY,
};

/**
 * The frame's content slot, the panel's footer slot and the panel's body slot
 * that forwards the content slot, in key order. The frame supplies the footer
 * slot, which the panel does not render, and the entry supplies the other two.
 */
export const slots: ComponentSlotRecord[] = [
  {
    key: CONTENT,
    instanceKey: FRAME,
    name: "content",
    owner: { kind: "entry" },
  },
  {
    key: expectedSlotKey(PANEL, "footer"),
    instanceKey: PANEL,
    name: "footer",
    owner: { kind: "instance", instanceKey: FRAME },
  },
  {
    key: BODY,
    instanceKey: PANEL,
    name: "body",
    owner: { kind: "entry" },
    sourceSlotKey: CONTENT,
  },
];

/** A range of each target kind, in tree order. */
export const ranges: ComponentRangeRecord[] = [
  { id: "r-0", target: { kind: "root" } },
  {
    id: "r-1",
    target: { kind: "instance", instanceKey: FRAME },
    parentId: "r-0",
  },
  {
    id: "r-2",
    target: { kind: "instance", instanceKey: PANEL },
    parentId: "r-1",
  },
  { id: "r-3", target: { kind: "slot", slotKey: BODY }, parentId: "r-2" },
  {
    id: "r-4",
    target: { kind: "instance", instanceKey: title.key },
    parentId: "r-3",
  },
  {
    id: "r-5",
    target: { kind: "instance", instanceKey: ACTION },
    parentId: "r-3",
  },
  {
    id: "r-6",
    target: { kind: "instance", instanceKey: icon.key },
    parentId: "r-5",
  },
  {
    id: "r-7",
    target: { kind: "instance", instanceKey: caption.key },
    parentId: "r-3",
  },
];

const DETAILS = { description: "", relatedDocs: [] };

export function view(
  viewport: DetailView["viewport"],
  usage: CatalogueUsage,
): DetailView {
  return {
    viewport,
    colorScheme: "light",
    documentKey: "d".repeat(64),
    usage,
  };
}

/** A member of one component family, with the head that every member repeats. */
export function member(path: string, views: DetailView[]): EntryDetail {
  return {
    schemaVersion: 5,
    identity: { id: "a".repeat(64), title: "Mokly" },
    detailId: "e".repeat(64),
    revision: 17,
    entry: { kind: "component", path },
    details: DETAILS,
    props: {},
    views,
  };
}

/** The parent, which alone holds the schema of a current component family. */
export function parent(views: DetailView[]): EntryDetail {
  return {
    ...member("components/card", views),
    propSchema: { type: "object", additionalProperties: false },
    controls: {},
    controlOrder: [],
  };
}

/**
 * The parent with a calm frame in two views, and its compact variant with a
 * loud frame in one view. Each list is in key order: caption, frame, icon,
 * action, title, panel.
 */
export function cardFamily(): EntryDetail[] {
  const usage = (tone: string): CatalogueUsage => ({
    status: "ready",
    instances: [caption, frame(tone), icon, action, title, panel],
    slots,
    ranges,
  });
  return [
    parent([view("mobile", usage("calm")), view("desktop", usage("calm"))]),
    member("components/card/compact", [view("mobile", usage("loud"))]),
  ];
}
