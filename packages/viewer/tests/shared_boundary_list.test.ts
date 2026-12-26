import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { InstanceBoundary } from "@mokly/frame";

import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../src/shell/frame_registry.js";
import {
  adoptUsage,
  type ActiveSession,
} from "../src/shell/frame_session_usage.js";
import { InstanceBoxModelReader } from "../src/shell/instance_box_model.js";

import { animationFrames } from "./geometry_frames_fixture.js";
import {
  boxModelReaderFixture,
  deferred,
  firstKey,
  model,
  secondKey,
} from "./instance_box_model_fixture.js";

const once = [firstKey, secondKey];
const repeated = [firstKey, firstKey, secondKey, secondKey];

/**
 * The boundary list of a page whose ranges belong to `rangeKeys`. The first
 * copy of each instance stands at `x`.
 */
const boundariesAt = (
  x: number,
  rangeKeys: readonly string[] = once,
): readonly InstanceBoundary[] =>
  once.map((key, index) => ({
    key,
    ranges: rangeKeys
      .flatMap((rangeKey, range) => (rangeKey === key ? [range] : []))
      .map((range, copy) => ({
        id: `r-${range}`,
        boxes: [{ x: x + copy * 100, y: index * 50, width: 40, height: 20 }],
      })),
  }));

/** Two outlines of instances without a box model on one frame, whose lists wait. */
function outlines(t: TestContext, rangeKeys: readonly string[] = once) {
  const fixture = boxModelReaderFixture(t, false, [], rangeKeys);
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

const sharesOneList = async (t: TestContext, rangeKeys: readonly string[]) => {
  const { boxes, lists, registry, select, selected } = outlines(t, rangeKeys);
  const frames = animationFrames();
  t.after(registry.geometry.acquire({}, frames.root, () => [selected]));
  const settle = async (x: number) => {
    await setImmediate();
    frames.flush();
    await setImmediate();
    lists.at(-1)!.resolve(boundariesAt(x, rangeKeys));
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
    boundaries: boundariesAt(30, rangeKeys),
  });
};

test("the outlines and the markers of a frame share one boundary list for each geometry event", (t) =>
  sharesOneList(t, once));

test("the outlines of repeated instances share the boundary list that they read at once", (t) =>
  sharesOneList(t, repeated));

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

/** Give a mounted session its usage again, which its adapter must apply. */
const adopt = (registry: ShellFrameRegistry, selected: ShellFrameSession) => {
  const session: ActiveSession = Object.assign(selected, {
    appliedUsageRevision: 0,
    initializing: false,
    rejectReady() {},
    updates: Promise.resolve(),
  });
  return adoptUsage(
    registry,
    session,
    session.usage,
    () => {},
    () => {},
  );
};

test("an outline asks for no box model before the adapter applied new usage", async (t) => {
  const { reader, registry, requests, selected } = boxModelReaderFixture(t);
  const applied = deferred<void>();
  selected.mounted!.updateUsage = () => applied.promise;
  const adopted = adopt(registry, selected);
  reader.select(selected, firstKey);
  await setImmediate();
  assert.equal(requests.length, 0);
  applied.resolve();
  await adopted;
  await setImmediate();
  assert.equal(requests.length, 1);
  requests[0]!.result.resolve(model);
  await setImmediate();
  assert.deepEqual(reader.read(selected, firstKey)?.box, model.box);
});

test("an outline measures a ready frame while another frame applies new usage", async (t) => {
  const { reader, registry, requests, selected, session } =
    boxModelReaderFixture(t);
  const ready = session();
  registry.add(ready);
  const applied = deferred<void>();
  selected.mounted!.updateUsage = () => applied.promise;
  const adopted = adopt(registry, selected);
  reader.select(selected, firstKey);
  await setImmediate();
  reader.select(ready, secondKey);
  await setImmediate();
  assert.deepEqual(
    requests.map(({ key }) => key),
    [secondKey],
  );
  requests[0]!.result.resolve(model);
  applied.resolve();
  await adopted;
  await setImmediate();
  assert.deepEqual(reader.read(ready, secondKey)?.box, model.box);
  assert.equal(requests.length, 1);
});

test("an outline that waits for new usage does not hold the outline of the next frame", async (t) => {
  const { reader, registry, requests, selected, session } =
    boxModelReaderFixture(t);
  const ready = session();
  registry.add(ready);
  reader.select(selected, firstKey);
  await setImmediate();
  const applied = deferred<void>();
  selected.mounted!.updateUsage = () => applied.promise;
  const adopted = adopt(registry, selected);
  reader.select(ready, secondKey);
  requests[0]!.result.resolve(null);
  await setImmediate();
  assert.deepEqual(
    requests.map(({ key }) => key),
    [firstKey, secondKey],
  );
  applied.resolve();
  await adopted;
});

test("an outline asks nothing of a mount that new usage replaces", async (t) => {
  const { reader, registry, requests, selected } = boxModelReaderFixture(t);
  const adopted = adopt(registry, selected);
  reader.select(selected, firstKey);
  await adopted;
  await setImmediate();
  assert.equal(requests.length, 0);
});

test("the outlines and the markers of a frame take no shared list from before the adapter applied new usage", async (t) => {
  const { boxes, lists, registry, select, selected } = outlines(t, repeated);
  const frames = animationFrames();
  t.after(registry.geometry.acquire({}, frames.root, () => [selected]));
  const step = async () => {
    await setImmediate();
    frames.flush();
    await setImmediate();
  };
  select();
  await step();
  lists[0]!.resolve(boundariesAt(10, repeated));
  await step();

  const applied = deferred<void>();
  selected.mounted!.updateUsage = () => applied.promise;
  const adopted = adopt(registry, selected);
  await step();
  assert.equal(lists.length, 1);
  applied.resolve();
  await adopted;
  await step();
  assert.equal(lists.length, 2);
  lists[1]!.resolve(boundariesAt(30, repeated));
  await step();
  assert.deepEqual(boxes(), boxesAt(30));
  assert.deepEqual(registry.geometry.snapshot(selected).result, {
    kind: "ready",
    boundaries: boundariesAt(30, repeated),
  });
});

test("a failed shared list leaves the next reader of the same change its own list", async (t) => {
  const { lists, registry, selected } = outlines(t);
  const { lists: shared } = registry.geometry;
  const since = shared.now();
  const failed = shared.read(selected, since);
  const joined = shared.read(selected, since);
  await setImmediate();
  lists[0]!.reject(new Error("limit"));
  await assert.rejects(failed, { message: "limit" });
  await assert.rejects(joined, { message: "limit" });
  const next = shared.read(selected, since);
  await setImmediate();
  lists[1]!.resolve(boundariesAt(10));
  assert.deepEqual(await next, boundariesAt(10));
  assert.equal(lists.length, 2);
});
