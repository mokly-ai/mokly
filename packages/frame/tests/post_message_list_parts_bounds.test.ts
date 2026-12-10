import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";

import {
  boundary,
  element,
  listFixture,
  outcome,
  range,
} from "./post_message_list_parts_fixture.js";

const numbers = Array.from({ length: 1024 }, (_, number) => number);
const keys = Array.from({ length: 1025 }, (_, number) =>
  number.toString(16).padStart(64, "0"),
);

for (const scenario of [
  {
    name: "1,024 element numbers",
    type: "element-boundaries",
    requested: numbers,
    parts: [numbers.map((number) => element(number)), [element(1024)]],
  },
  {
    name: "8,192 element boxes",
    type: "element-boundaries",
    requested: Array.from({ length: 129 }, (_, number) => number),
    parts: [
      Array.from({ length: 64 }, (_, number) => element(number, 64)),
      Array.from({ length: 64 }, (_, number) => element(number + 64, 64)),
      [element(128, 1)],
    ],
  },
  {
    name: "1,024 instance keys",
    type: "boundaries",
    parts: [
      keys.slice(0, 1024).map((key) => boundary(key, [])),
      [boundary(keys[1024]!, [])],
    ],
  },
  {
    name: "4,096 instance ranges",
    type: "boundaries",
    parts: [
      [
        {
          key: instanceKey,
          ranges: Array.from({ length: 4096 }, (_, number) => range(number)),
        },
      ],
      [boundary(instanceKey, [4096])],
    ],
  },
  {
    name: "8,192 instance boxes",
    type: "boundaries",
    parts: [
      [
        {
          key: instanceKey,
          ranges: Array.from({ length: 64 }, (_, number) => range(number, 64)),
        },
      ],
      [
        {
          key: instanceKey,
          ranges: Array.from({ length: 64 }, (_, number) =>
            range(number + 64, 64),
          ),
        },
      ],
      [{ key: instanceKey, ranges: [range(128, 1)] }],
    ],
  },
  {
    name: "64 boxes for an instance range",
    type: "boundaries",
    parts: [
      [boundary(instanceKey)],
      [{ key: instanceKey, ranges: [range(1, 65)] }],
    ],
  },
]) {
  test(`list parts stop collecting as soon as they exceed ${scenario.name}`, async (t) => {
    const fake = await listFixture(t);
    const result =
      scenario.type === "element-boundaries"
        ? outcome(fake.mounted.listElementBoundaries!(scenario.requested!))
        : outcome(fake.mounted.listInstanceBoundaries());
    for (const boundaries of scenario.parts.slice(0, -1)) {
      fake.send({ type: scenario.type, requestId: 1, boundaries, more: true });
      assert.equal(fake.timers.size, 1);
    }
    fake.send({
      type: scenario.type,
      requestId: 1,
      boundaries: scenario.parts.at(-1),
      more: true,
    });
    assert.equal(fake.timers.size, 0);
    assert.deepEqual(await result, {
      status: "rejected",
      code: "invalid-message",
    });
    const next = outcome(fake.mounted.contentBox!());
    fake.send({ type: "content-box", requestId: 2, contentBox: null });
    assert.deepEqual(await next, { status: "fulfilled", value: null });
  });
}
