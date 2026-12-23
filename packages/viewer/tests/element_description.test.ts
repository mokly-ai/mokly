import assert from "node:assert/strict";
import { test } from "node:test";

import type { ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import { describeLayer } from "../src/shell/element_description.js";
import { matchElement } from "../src/shell/element_match.js";
import { frameLayers } from "../src/shell/frame_layers.js";

const ranges: readonly ComponentRangeRecord[] = [
  { id: "r-0", target: { kind: "instance", instanceKey: "card" } },
  { id: "r-1", target: { kind: "slot", slotKey: "body" } },
  { id: "r-2", target: { kind: "instance", instanceKey: "card" } },
];

function layer(
  element: number,
  tag: string,
  parent: number | null,
  region: string | null,
  text = 2166136261,
): ElementLayer {
  const fields = { id: null, className: null, namespace: "html" } as const;
  return { element, tag, parent, region, text, ...fields };
}

/**
 * A page `div` that holds two copies of the card: an `article` and a
 * `section`, whose `p` and `em` the second copy writes around a `span` of the
 * slot.
 */
const layers = frameLayers(
  {
    layers: [
      layer(1, "div", null, null),
      layer(2, "article", 1, "r-0"),
      layer(3, "section", 1, "r-2"),
      layer(4, "p", 3, "r-2", 7),
      layer(5, "span", 3, "r-1"),
      layer(6, "em", 3, "r-2", 8),
    ],
    places: [],
  },
  ranges,
);

test("a description names the owner's copy, the path from its top elements, and the layer's details", () => {
  assert.ok(layers);
  const em = describeLayer(layers, ranges, 6);
  // The `em` is the third child of the second copy's top element, after the
  // slot's `span`.
  assert.deepEqual(em, {
    owner: { kind: "instance", key: "card", copy: 1 },
    path: [0, 2],
    tag: "em",
    id: null,
    className: null,
    text: 8,
  });
  assert.deepEqual(describeLayer(layers, ranges, 5), {
    owner: { kind: "slot", key: "body", copy: 0 },
    path: [0],
    tag: "span",
    id: null,
    className: null,
    text: 2166136261,
  });
  assert.equal(describeLayer(layers, ranges, 1)?.owner, null);
  assert.equal(describeLayer(layers, ranges, 9), undefined);
  assert.ok(em);
  const scope = {
    screenPath: "home",
    viewport: "mobile",
    colorScheme: "dark",
  } as const;
  assert.deepEqual(matchElement({ ...scope, ...em }, layers, ranges), {
    kind: "exact",
    element: 6,
  });
});
