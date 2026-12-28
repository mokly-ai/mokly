/**
 * Box readers behind a custom adapter that settles a request late or never,
 * under the replacement rule of the frame adapter contract: a request of a
 * replaced target, session, or frame holds no later selection, ends no pick,
 * and never fills the request slots of its frame.
 */

import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { InstanceBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import {
  boxModelReaderFixture,
  deferred,
  firstKey,
  model,
  secondKey,
} from "./instance_box_model_fixture.js";

type Fixture = ReturnType<typeof boxModelReaderFixture>;

const moved = { ...model, box: { ...model.box, x: 300 } };

/** Each change of the selection, with the session and the key that it selects. */
const changes = [
  [
    "another instance of the frame",
    ({ selected }: Fixture) => ({ next: selected, key: secondKey }),
  ],
  [
    "another frame",
    ({ registry, session }: Fixture) => {
      const next = session();
      registry.add(next);
      return { next, key: firstKey };
    },
  ],
  [
    "the frame that replaces its own",
    ({ registry, selected, session }: Fixture) => {
      const next = session();
      selected.controller.abort();
      registry.remove(selected);
      registry.add(next);
      return { next, key: firstKey };
    },
  ],
] as const;

for (const [name, change] of changes)
  test(`a selection of ${name} shows its box while the box model of the selection before it still waits`, async (t) => {
    const fixture = boxModelReaderFixture(t);
    const { reader, requests, selected } = fixture;
    reader.select(selected, firstKey);
    const { key, next } = change(fixture);
    reader.select(next, key);
    assert.deepEqual(
      requests.map((request) => request.key),
      [firstKey, key],
    );
    requests[1]!.result.resolve(moved);
    await setImmediate();
    assert.deepEqual(reader.read(next, key)?.box, moved.box);
    requests[0]!.result.resolve(model);
    await setImmediate();
    assert.deepEqual(reader.read(next, key)?.box, moved.box);
  });

test("a selection on another frame shows its box while the shared boundary list of the frame before it still waits", async (t) => {
  const box = { x: 5, y: 6, width: 70, height: 8 };
  const { mounted, reader, registry, selected, session } =
    boxModelReaderFixture(t, false);
  const next = session();
  next.mounted = {
    ...mounted,
    listInstanceBoundaries: async () => [
      { key: firstKey, ranges: [{ id: "r-0", boxes: [box] }] },
    ],
  };
  next.ready = Promise.resolve(next.mounted);
  registry.add(next);
  mounted.listInstanceBoundaries = () =>
    deferred<readonly InstanceBoundary[]>().promise;
  reader.select(selected, firstKey);
  await setImmediate();
  reader.select(next, firstKey);
  await setImmediate();
  assert.deepEqual(reader.read(next, firstKey), { box });
});

/** The errors that reach an element pick of the fixture's frame. */
function pickErrors(t: TestContext, { registry, selected }: Fixture) {
  const errors: unknown[] = [];
  t.after(
    registry.elements.watchPick(
      [selected],
      () => {},
      (error) => errors.push(error),
    ),
  );
  return errors;
}

test("the error of a replaced box model reaches no element pick, and the error of the current one does", async (t) => {
  const fixture = boxModelReaderFixture(t);
  const { reader, requests, selected } = fixture;
  const errors = pickErrors(t, fixture);
  const [late, current] = [
    new FrameError("unavailable"),
    new FrameError("unavailable"),
  ];
  reader.select(selected, firstKey);
  reader.select(selected, secondKey);
  requests[0]!.result.reject(late);
  await setImmediate();
  assert.deepEqual(errors, []);
  requests[1]!.result.reject(current);
  await setImmediate();
  assert.equal(errors.length, 1);
  assert.equal(errors[0], current);
});

test("a frame that answers no box model gets four requests at most, and then the newest selection's once one settles", async (t) => {
  const { reader, requests, selected } = boxModelReaderFixture(t);
  const keys = () => requests.map(({ key }) => key);
  const started = [firstKey, secondKey, firstKey, secondKey];
  for (const key of [...started, firstKey, secondKey])
    reader.select(selected, key);
  await setImmediate();
  assert.deepEqual(keys(), started);
  requests[0]!.result.reject(new FrameError("timeout"));
  await setImmediate();
  assert.deepEqual(keys(), [...started, secondKey]);
  requests[4]!.result.resolve(moved);
  await setImmediate();
  assert.deepEqual(reader.read(selected, secondKey)?.box, moved.box);
});

test("a scroll in a frame that leaves rejects with disposed, also when the adapter never settles it", async (t) => {
  const { mounted, registry, selected } = boxModelReaderFixture(t);
  mounted.scrollTo = () => deferred<void>().promise;
  const { entryPath, viewport, colorScheme } = selected.identity;
  assert.ok(viewport && colorScheme);
  const scroll = registry.inspection.scrollToInstance(
    { screenPath: entryPath, viewport, colorScheme, key: firstKey },
    [selected],
  );
  await setImmediate();
  selected.controller.abort();
  await assert.rejects(scroll, { code: "disposed" });
});
