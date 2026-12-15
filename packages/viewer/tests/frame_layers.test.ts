import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementLayer, ElementLayers } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import { frameLayers } from "../src/shell/frame_layers.js";

import {
  addFrame,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";

const ranges: readonly ComponentRangeRecord[] = [
  { id: "r-0", target: { kind: "instance", instanceKey: "a".repeat(64) } },
  { id: "r-1", target: { kind: "instance", instanceKey: "b".repeat(64) } },
];

function layer(
  element: number,
  parent: number | null,
  fields: Partial<ElementLayer> = {},
): ElementLayer {
  return {
    element,
    tag: "div",
    namespace: "html",
    parent,
    region: null,
    id: null,
    className: null,
    text: 2166136261,
    ...fields,
  };
}

// `body` holds 7 and 9, 9 holds 4, and the region r-1 holds no layer.
const valid: ElementLayers = {
  layers: [
    layer(7, null, { region: "r-0" }),
    layer(9, null),
    layer(4, 9, { tag: "svg", namespace: "svg", className: "a b" }),
  ],
  places: [{ region: "r-1", parent: 9, position: 1 }],
};

test("a valid list gives the table of its layers by position", () => {
  const table = frameLayers(valid, ranges);
  assert.ok(table);
  assert.equal(table.count, 3);
  assert.deepEqual(
    [...table.positions],
    [
      [7, 0],
      [9, 1],
      [4, 2],
    ],
  );
  assert.deepEqual([...table.parents], [-1, -1, 1]);
  assert.deepEqual([...table.owners], [0, -1, -1]);
  assert.deepEqual(table.places, [undefined, [1, 1]]);
});

test("a list that breaks one rule of the wire gives no table", () => {
  const cases: readonly [string, ElementLayers][] = [
    ["session id 0", { layers: [layer(0, null)], places: [] }],
    [
      "repeated session id",
      { layers: [layer(1, null), layer(1, null)], places: [] },
    ],
    [
      "parent after its child",
      { layers: [layer(1, 2), layer(2, null)], places: [] },
    ],
    ["unknown parent", { layers: [layer(1, 5)], places: [] }],
    ["empty tag", { layers: [layer(1, null, { tag: "" })], places: [] }],
    [
      "unknown namespace",
      { layers: [layer(1, null, { namespace: "xml" as "other" })], places: [] },
    ],
    [
      "class past 1,024 code points",
      { layers: [layer(1, null, { className: "x".repeat(1025) })], places: [] },
    ],
    [
      "text digest past 32 bits",
      { layers: [layer(1, null, { text: 2 ** 32 })], places: [] },
    ],
    [
      "region the usage does not name",
      { layers: [layer(1, null, { region: "r-2" })], places: [] },
    ],
    [
      "place of a region with a layer",
      {
        layers: [layer(1, null, { region: "r-0" })],
        places: [{ region: "r-0", parent: null, position: 0 }],
      },
    ],
    [
      "second place of a region",
      {
        layers: [],
        places: [
          { region: "r-1", parent: null, position: 0 },
          { region: "r-1", parent: null, position: 0 },
        ],
      },
    ],
    [
      "place under an unknown parent",
      { layers: [], places: [{ region: "r-1", parent: 3, position: 0 }] },
    ],
    [
      "place past its parent's children",
      {
        layers: [layer(1, null)],
        places: [{ region: "r-1", parent: null, position: 2 }],
      },
    ],
  ];
  for (const [name, list] of cases)
    assert.equal(frameLayers(list, ranges), undefined, name);
});

test("a list that breaks a rule of the wire leaves the frame without element details", async () => {
  const { registry } = elementRegistry();
  const mounted = elementMount(async () => ({
    layers: [layer(1, null, { region: "r-0" })],
    places: [],
  }));
  const { session } = addFrame(registry, { mounted });
  assert.deepEqual(await registry.elements.prepare(session), {
    kind: "unavailable",
    reason: "list",
  });
});
