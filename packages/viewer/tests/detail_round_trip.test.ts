import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentSlotRecord,
  DetailView,
  EntryDetail,
} from "@mokly/model";

import { decodeEntryDetail, readEntryDetail } from "../src/index.js";

import { detailFile } from "./detail_file_fixture.js";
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
function frame(tone: string): ComponentInstanceRecord {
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
const panel: ComponentInstanceRecord = {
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
const title: ComponentInstanceRecord = {
  key: entryInstanceKey("title", CONTENT),
  id: "title",
  componentId: "components/text",
  owner: { kind: "entry" },
  slotKey: CONTENT,
  order: 0,
  props: { text: ["string", "Open"] },
  propsKey: expectedPropsKey([["text", ["string", "Open"]]]),
};
const action: ComponentInstanceRecord = {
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
const caption: ComponentInstanceRecord = {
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
const icon: ComponentInstanceRecord = {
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
const slots: ComponentSlotRecord[] = [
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
const ranges: ComponentRangeRecord[] = [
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

function view(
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
function member(path: string, views: DetailView[]): EntryDetail {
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
function parent(views: DetailView[]): EntryDetail {
  return {
    ...member("components/card", views),
    propSchema: { type: "object", additionalProperties: false },
    controls: {},
    controlOrder: [],
  };
}

test("a family round trip computes each key, order and props key of today's records", () => {
  // Each list is in key order: caption, frame, icon, action, title, panel.
  const usage = (tone: string): CatalogueUsage => ({
    status: "ready",
    instances: [caption, frame(tone), icon, action, title, panel],
    slots,
    ranges,
  });
  const family = [
    parent([view("mobile", usage("calm")), view("desktop", usage("calm"))]),
    member("components/card/compact", [view("mobile", usage("loud"))]),
  ];

  const file = readEntryDetail(detailFile(family[0]!, family.slice(1)));

  assert.deepStrictEqual(decodeEntryDetail(file), family);
});

function ready(view: DetailView | undefined) {
  const usage = view?.usage;
  assert.ok(usage?.status === "ready");
  return usage;
}

function named(usage: { instances: ComponentInstanceRecord[] }, id: string) {
  return usage.instances.find((instance) => instance.id === id);
}

test("views share each decoded record, and two orders of one record share its props", () => {
  const siblings: CatalogueUsage = {
    status: "ready",
    instances: [caption, frame("calm"), icon, action, title, panel],
    slots,
    ranges,
  };
  // The variant's content slot holds only the action, which takes order 0 there.
  const alone: CatalogueUsage = {
    status: "ready",
    instances: [frame("calm"), { ...action, order: 0 }],
    slots,
    ranges: ranges.slice(0, 2),
  };
  const file = readEntryDetail(
    detailFile(parent([view("mobile", siblings), view("desktop", siblings)]), [
      member("components/card/compact", [view("mobile", alone)]),
    ]),
  );

  const [card, compact] = decodeEntryDetail(file);
  const mobile = ready(card?.views[0]);
  const desktop = ready(card?.views[1]);
  const variant = ready(compact?.views[0]);
  for (const list of ["instances", "slots", "ranges"] as const)
    for (const [at, record] of mobile[list].entries())
      assert.strictEqual(desktop[list][at], record, `${list}[${at}]`);
  assert.strictEqual(variant.slots[0], mobile.slots[0]);
  assert.strictEqual(variant.ranges[1], mobile.ranges[1]);
  assert.strictEqual(named(variant, "frame"), named(mobile, "frame"));

  const parentAction = named(mobile, "action");
  const variantAction = named(variant, "action");
  const table = file.records.instances.find(({ id }) => id === "action");
  assert.deepStrictEqual([parentAction?.order, variantAction?.order], [1, 0]);
  assert.notStrictEqual(variantAction, parentAction);
  assert.strictEqual(variantAction?.props, parentAction?.props);
  assert.strictEqual(variantAction?.props, table?.props);
  assert.strictEqual(variantAction?.owner, parentAction?.owner);
});
