import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  CatalogueUsage,
  ComponentInstanceRecord,
  DetailView,
  EntryDetail,
} from "@mokly/model";

import { decodeEntryDetail, readEntryDetail } from "../src/index.js";

import {
  action,
  caption,
  cardFamily,
  frame,
  icon,
  member,
  panel,
  parent,
  ranges,
  slots,
  title,
  view,
} from "./detail_family_fixture.js";
import { detailFile } from "./detail_file_fixture.js";

test("a family round trip computes each key, order and props key of today's records", () => {
  const family = cardFamily();

  const file = readEntryDetail(detailFile(family[0]!, family.slice(1)));

  assert.deepStrictEqual(decodeEntryDetail(file), family);
});

test("a component variant holds only its own controls, and its parent the family's schema", () => {
  const schema = {
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: { label: { type: "string" } },
    },
    controls: { label: { kind: "text", label: "Label" } },
    controlOrder: ["label"],
  } satisfies Pick<EntryDetail, "propSchema" | "controls" | "controlOrder">;
  const views = [view("mobile", { status: "pending" })];
  const file = readEntryDetail(
    detailFile({ ...parent(views), ...schema }, [
      member("components/card/story", views),
      member("components/card/plain", views),
    ]),
  );
  // The story variant's entry holds its own control, as a story's argTypes give one.
  const own = { label: { kind: "text", label: "Story label" } } as const;
  file.entries[1]!.controls = own;

  assert.deepStrictEqual(
    decodeEntryDetail(file).map(
      ({ entry, propSchema, controls, controlOrder }) => ({
        path: entry.path,
        propSchema,
        controls,
        controlOrder,
      }),
    ),
    [
      { path: "components/card", ...schema },
      {
        path: "components/card/story",
        propSchema: undefined,
        controls: own,
        controlOrder: undefined,
      },
      {
        path: "components/card/plain",
        propSchema: undefined,
        controls: undefined,
        controlOrder: undefined,
      },
    ],
  );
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
