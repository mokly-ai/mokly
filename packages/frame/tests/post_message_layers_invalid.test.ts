import assert from "node:assert/strict";
import test from "node:test";

import { listFixture, outcome } from "./post_message_list_parts_fixture.js";

const id = 2_000_000;
const layer = (fields: Record<number, unknown> = {}) => {
  const tuple: unknown[] = [id, "p", 0, null, "r-0", null, null, 2166136261];
  for (const [index, value] of Object.entries(fields))
    tuple[Number(index)] = value;
  return tuple;
};
const reply = (layers: unknown[], places: unknown[] = []) => ({
  type: "element-layers",
  layers,
  places,
});

// The usage of the fixture holds one region, `r-0`.
const invalid: readonly { name: string; parts: object[] }[] = [
  { name: "a repeated session id", parts: [reply([layer(), layer()])] },
  {
    name: "a parent after its child",
    parts: [reply([layer({ 3: id + 1 }), layer({ 0: id + 1 })])],
  },
  { name: "a parent that is the layer", parts: [reply([layer({ 3: id })])] },
  { name: "a region outside the usage", parts: [reply([layer({ 4: "r-1" })])] },
  { name: "a region id with a zero", parts: [reply([layer({ 4: "r-00" })])] },
  { name: "a place outside the usage", parts: [reply([], [["r-1", null, 0]])] },
  {
    name: "a region placed twice",
    parts: [
      reply(
        [],
        [
          ["r-0", null, 0],
          ["r-0", null, 0],
        ],
      ),
    ],
  },
  {
    name: "a place of a region with a layer",
    parts: [reply([layer()], [["r-0", null, 0]])],
  },
  {
    name: "a place under an absent layer",
    parts: [reply([], [["r-0", id, 0]])],
  },
  {
    name: "a position after every child",
    parts: [reply([layer({ 4: null })], [["r-0", null, 2]])],
  },
  { name: "session id 0", parts: [reply([layer({ 0: 0 })])] },
  {
    name: "a session id above 2^53 - 1",
    parts: [reply([layer({ 0: 2 ** 53 })])],
  },
  { name: "an empty tag", parts: [reply([layer({ 1: "" })])] },
  {
    name: "a tag of 1,025 code points",
    parts: [reply([layer({ 1: "a".repeat(1025) })])],
  },
  {
    name: "a class of 1,025 code points",
    parts: [reply([layer({ 6: "\u{1F600}".repeat(1025) })])],
  },
  { name: "namespace 4", parts: [reply([layer({ 2: 4 })])] },
  { name: "a text digest of 2^32", parts: [reply([layer({ 7: 2 ** 32 })])] },
  { name: "a ninth layer field", parts: [reply([[...layer(), 0]])] },
  { name: "a layer object", parts: [reply([{ element: id }])] },
  {
    name: "4,097 places",
    parts: [
      reply(
        [],
        Array.from({ length: 4097 }, () => ["r-0", null, 0]),
      ),
    ],
  },
  { name: "an unknown field", parts: [{ ...reply([layer()]), extra: 1 }] },
  {
    name: "an empty middle part",
    parts: [{ ...reply([]), more: true }, reply([layer()])],
  },
  {
    name: "an empty final part",
    parts: [{ ...reply([layer()]), more: true }, reply([])],
  },
];

for (const { name, parts } of invalid)
  test(`listElements rejects a layer list with ${name}`, async (t) => {
    const fake = await listFixture(t);
    const result = outcome(fake.mounted.listElements!());
    for (const part of parts) fake.send({ ...part, requestId: 1 });
    assert.deepEqual(await result, {
      status: "rejected",
      code: "invalid-message",
    });
  });

test("listElements accepts strings of 1,024 code points and the largest values", async (t) => {
  const fake = await listFixture(t);
  const result = outcome(fake.mounted.listElements!());
  const tuple = layer({
    0: 2 ** 53 - 1,
    1: "a".repeat(1024),
    2: 3,
    5: "\u{1F600}".repeat(1024),
    7: 2 ** 32 - 1,
  });
  fake.send({ ...reply([tuple]), requestId: 1 });
  assert.deepEqual(await result, {
    status: "fulfilled",
    value: {
      layers: [
        {
          element: 9_007_199_254_740_991,
          tag: "a".repeat(1024),
          namespace: "other",
          parent: null,
          region: "r-0",
          id: "\u{1F600}".repeat(1024),
          className: null,
          text: 4_294_967_295,
        },
      ],
      places: [],
    },
  });
});
