import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  CatalogueUsage,
  DetailFileView,
  DetailRecords,
} from "@mokly/model";

import { decodeEntryDetail, readEntryDetail } from "../src/index.js";

const first = {
  key: "a".repeat(64),
  id: "button",
  componentId: "button",
  owner: { kind: "entry" },
  order: 0,
  props: { label: ["string", "Open"] },
  propsKey: "1".repeat(64),
  source: { path: "specs/home.html", line: 5, column: 7 },
} satisfies DetailRecords["instances"][number];
const different = {
  key: "a".repeat(64),
  id: "button",
  componentId: "button",
  owner: { kind: "entry" },
  order: 0,
  props: { label: ["string", "Close"] },
  propsKey: "2".repeat(64),
} satisfies DetailRecords["instances"][number];
const added = {
  key: "b".repeat(64),
  id: "icon",
  componentId: "icon",
  owner: { kind: "instance", instanceKey: "a".repeat(64) },
  order: 0,
  slotKey: "c".repeat(64),
  props: { size: ["number", "-0"] },
  propsKey: "3".repeat(64),
} satisfies DetailRecords["instances"][number];
const slot = {
  key: "c".repeat(64),
  instanceKey: "a".repeat(64),
  name: "glyph",
  owner: { kind: "entry" },
} satisfies DetailRecords["slots"][number];
const root = {
  id: "r-0",
  target: { kind: "instance", instanceKey: "a".repeat(64) },
} satisfies DetailRecords["ranges"][number];
const slotRange = {
  id: "r-1",
  target: { kind: "slot", slotKey: "c".repeat(64) },
  parentId: "r-0",
} satisfies DetailRecords["ranges"][number];
const addedRange = {
  id: "r-2",
  target: { kind: "instance", instanceKey: "b".repeat(64) },
  parentId: "r-1",
} satisfies DetailRecords["ranges"][number];

function view(
  viewport: DetailFileView["viewport"],
  colorScheme: DetailFileView["colorScheme"],
  usage: DetailFileView["usage"],
): DetailFileView {
  return { viewport, colorScheme, documentKey: "d".repeat(64), usage };
}

test("a family expands shared and differing views and a variant's added record", () => {
  const details = { description: "", relatedDocs: [] };
  const schema = {
    propSchema: { type: "object", additionalProperties: false },
    controls: {},
    controlOrder: [],
  } as const;
  const head = {
    schemaVersion: 5,
    identity: { id: "a".repeat(64), title: "Mokly" },
    detailId: "e".repeat(64),
    revision: 17,
  } as const;
  const file = readEntryDetail({
    ...head,
    ...schema,
    kind: "screen",
    path: "home",
    records: {
      instances: [first, different, added],
      slots: [slot],
      ranges: [root, slotRange, addedRange],
    },
    entries: [
      {
        path: "home",
        props: {},
        details,
        views: [
          view("mobile", "light", {
            status: "ready",
            instances: [0],
            slots: [0],
            ranges: [0, 1],
          }),
          view("mobile", "dark", {
            status: "ready",
            instances: [0],
            slots: [0],
            ranges: [0, 1],
          }),
          view("desktop", "light", {
            status: "ready",
            instances: [1],
            slots: [],
            ranges: [0],
          }),
        ],
      },
      {
        path: "home/variant",
        props: {},
        details,
        views: [
          view("mobile", "light", {
            status: "ready",
            instances: [0, 2],
            slots: [0],
            ranges: [0, 1, 2],
          }),
        ],
      },
    ],
  });

  const shared = {
    status: "ready",
    instances: [first],
    slots: [slot],
    ranges: [root, slotRange],
  } satisfies CatalogueUsage;
  const differing = {
    status: "ready",
    instances: [different],
    slots: [],
    ranges: [root],
  } satisfies CatalogueUsage;
  const variant = {
    status: "ready",
    instances: [first, added],
    slots: [slot],
    ranges: [root, slotRange, addedRange],
  } satisfies CatalogueUsage;
  const documentKey = "d".repeat(64);
  assert.deepStrictEqual(decodeEntryDetail(file), [
    {
      ...head,
      ...schema,
      entry: { kind: "screen", path: "home" },
      props: {},
      details,
      views: [
        {
          viewport: "mobile",
          colorScheme: "light",
          documentKey,
          usage: shared,
        },
        { viewport: "mobile", colorScheme: "dark", documentKey, usage: shared },
        {
          viewport: "desktop",
          colorScheme: "light",
          documentKey,
          usage: differing,
        },
      ],
    },
    {
      ...head,
      ...schema,
      entry: { kind: "screen", path: "home/variant" },
      props: {},
      details,
      views: [
        {
          viewport: "mobile",
          colorScheme: "light",
          documentKey,
          usage: variant,
        },
      ],
    },
  ]);
});
