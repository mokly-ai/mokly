import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { InstanceBoundary } from "@mokly/frame";

import { InstanceBoxModelReader } from "../src/shell/instance_box_model.js";

import { animationFrames } from "./geometry_frames_fixture.js";
import {
  boxModelReaderFixture,
  deferred,
  firstKey,
  secondKey,
} from "./instance_box_model_fixture.js";

/** The boundary list of a page whose two instances stand at `x`. */
const boundariesAt = (x: number): readonly InstanceBoundary[] =>
  [firstKey, secondKey].map((key, index) => ({
    key,
    ranges: [
      {
        id: `r-${index}`,
        boxes: [{ x, y: index * 50, width: 40, height: 20 }],
      },
    ],
  }));

/** Two outlines of instances without a box model on one frame, whose lists wait. */
function outlines(t: TestContext) {
  const fixture = boxModelReaderFixture(t, false);
  const { mounted, reader: first, registry, selected } = fixture;
  const second = new InstanceBoxModelReader(registry);
  t.after(second.connect());
  const lists: ReturnType<typeof deferred<readonly InstanceBoundary[]>>[] = [];
  mounted.listInstanceBoundaries = () => {
    const list = deferred<readonly InstanceBoundary[]>();
    lists.push(list);
    return list.promise;
  };
  return {
    lists,
    registry,
    selected,
    select() {
      first.select(selected, firstKey);
      second.select(selected, secondKey);
    },
    boxes: () => [
      first.read(selected, firstKey)?.box,
      second.read(selected, secondKey)?.box,
    ],
  };
}

const boxesAt = (x: number) => [
  { x, y: 0, width: 40, height: 20 },
  { x, y: 50, width: 40, height: 20 },
];

test("the outlines and the markers of a frame share one boundary list for each geometry event", async (t) => {
  const { boxes, lists, registry, select, selected } = outlines(t);
  const frames = animationFrames();
  t.after(registry.geometry.acquire({}, frames.root, () => [selected]));
  const settle = async (x: number) => {
    await setImmediate();
    frames.flush();
    await setImmediate();
    lists.at(-1)!.resolve(boundariesAt(x));
    await setImmediate();
  };

  select();
  await settle(10);
  assert.equal(lists.length, 1);
  assert.deepEqual(boxes(), boxesAt(10));

  registry.emit(selected, { type: "geometry" });
  await settle(30);
  assert.equal(lists.length, 2);
  assert.deepEqual(boxes(), boxesAt(30));
  assert.deepEqual(registry.geometry.snapshot(selected).result, {
    kind: "ready",
    boundaries: boundariesAt(30),
  });
});

test("an outline takes no shared list from before the latest geometry event or its own selection", async (t) => {
  const { boxes, lists, registry, select, selected } = outlines(t);
  select();
  await setImmediate();
  registry.emit(selected, { type: "geometry" });
  lists[0]!.resolve(boundariesAt(10));
  await setImmediate();
  assert.equal(lists.length, 2);
  lists[1]!.resolve(boundariesAt(30));
  await setImmediate();
  assert.deepEqual(boxes(), boxesAt(30));

  const later = new InstanceBoxModelReader(registry);
  t.after(later.connect());
  later.select(selected, firstKey);
  await setImmediate();
  assert.equal(lists.length, 3);
  lists[2]!.resolve(boundariesAt(50));
  await setImmediate();
  assert.deepEqual(later.read(selected, firstKey)?.box, boxesAt(50)[0]);
});

test("a failed shared list leaves the next reader of the same change its own list", async (t) => {
  const { lists, registry, selected } = outlines(t);
  const { lists: shared } = registry.geometry;
  const since = shared.now();
  const failed = shared.read(selected.mounted!, since);
  const joined = shared.read(selected.mounted!, since);
  lists[0]!.reject(new Error("limit"));
  await assert.rejects(failed, { message: "limit" });
  await assert.rejects(joined, { message: "limit" });
  const next = shared.read(selected.mounted!, since);
  lists[1]!.resolve(boundariesAt(10));
  assert.deepEqual(await next, boundariesAt(10));
  assert.equal(lists.length, 2);
});
