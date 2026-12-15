import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import type { ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import {
  addFrame,
  countedMount,
  elementRegistry,
  elementStateChanges,
  layers,
  readyUsage,
} from "./frame_elements_fixture.js";
import { deferred, settled } from "./frame_inspection_fixture.js";

/** The fixture's page after a script added a second element with id 2. */
const grown: ElementLayers = {
  layers: [
    ...layers.layers,
    { ...layers.layers[0]!, element: 2, tag: "aside" },
  ],
  places: [],
};

test("a layers event lists again in any tab, keeps the held layers until the list settles, and a failed list loses them until a later one", async (t) => {
  const changedPage = deferred<ElementLayers>();
  const restoredPage = deferred<ElementLayers>();
  const { counted, mounted } = countedMount(
    async () => layers,
    () => changedPage.promise,
    () => restoredPage.promise,
  );
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted });
  registry.emit(session, { type: "layers" });
  assert.equal(counted.lists, 0, "a frame without layers lists nothing");
  const first = await registry.elements.prepare(session);
  assert.equal(first.kind, "ready");
  const { states, unsubscribe } = elementStateChanges(registry, session);
  t.after(unsubscribe);

  registry.emit(session, { type: "geometry" });
  await setImmediate();
  assert.equal(counted.lists, 1, "geometry lists nothing");
  registry.emit(session, { type: "layers" });
  await setImmediate();
  assert.equal(counted.lists, 2);
  // The held layers stay while the list runs, with no pending state.
  const held = registry.elements.getState(session);
  assert.equal(held.kind, "ready");
  assert.equal(held === first, true);
  changedPage.reject(new FrameError("invalid-message"));
  await changedPage.promise.catch(() => undefined);
  await setImmediate();
  assert.deepEqual(registry.elements.getState(session), {
    kind: "unavailable",
    reason: "list",
  });

  registry.emit(session, { type: "layers" });
  await setImmediate();
  assert.equal(counted.lists, 3);
  restoredPage.resolve(grown);
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind === "ready" && state.layers.count, 2);
  assert.deepEqual(
    states.map(({ kind }) => kind),
    ["unavailable", "pending", "ready"],
  );
});

test("a failed list reports to the active element pick", async () => {
  const changedPage = deferred<ElementLayers>();
  const { mounted } = countedMount(
    async () => layers,
    () => changedPage.promise,
  );
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const failures: number[] = [];
  const stop = registry.elements.watchPick([session], (frame) => {
    failures.push(frame.generation);
    stop();
  });
  registry.emit(session, { type: "layers" });
  changedPage.reject(new FrameError("invalid-message"));
  await changedPage.promise.catch(() => undefined);
  await setImmediate();
  assert.deepEqual(failures, [session.generation]);
});

test("layers events during a list list once more after it", async () => {
  const relist = deferred<ElementLayers>();
  const { counted, mounted } = countedMount(
    async () => layers,
    () => relist.promise,
    async () => grown,
  );
  const { registry } = elementRegistry();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  registry.emit(session, { type: "layers" });
  registry.emit(session, { type: "layers" });
  registry.emit(session, { type: "layers" });
  await setImmediate();
  assert.equal(counted.lists, 2);
  relist.resolve(layers);
  await relist.promise;
  await setImmediate();
  assert.equal(counted.lists, 3);
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind === "ready" && state.layers.count, 2);
});

test("an event that names an element that the held layers lack lists again", async () => {
  const { counted, mounted } = countedMount(
    async () => layers,
    async () => grown,
  );
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  registry.emit(session, { type: "hover", key: null, boxes: [], element: 1 });
  registry.emit(session, { type: "click", key: null, boxes: [] });
  await setImmediate();
  assert.equal(counted.lists, 1);
  registry.emit(session, { type: "click", key: null, boxes: [], element: 2 });
  await setImmediate();
  assert.equal(counted.lists, 2);
  const state = await registry.elements.prepare(session);
  assert.equal(state.kind === "ready" && state.layers.positions.has(2), true);
});

test("a usage revision fences an outstanding list and lists again for the new revision", async () => {
  const listStarted = deferred<void>();
  const oldList = deferred<ElementLayers>();
  const { counted, mounted } = countedMount(
    () => {
      listStarted.resolve();
      return oldList.promise;
    },
    async () => layers,
  );
  const { registry } = elementRegistry();
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted });
  const oldState = registry.elements.prepare(session);
  assert.equal(registry.elements.getState(session).kind, "pending");
  await listStarted.promise;

  session.usage = { status: "unavailable" };
  session.usageRevision++;
  registry.changed();
  assert.deepEqual(await settled(oldState), {
    kind: "unavailable",
    reason: "usage",
  });
  session.usage = readyUsage;
  session.usageRevision++;
  registry.changed();
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  oldList.reject(new FrameError("invalid-message"));
  await oldList.promise.catch(() => undefined);

  assert.equal(registry.elements.getState(session).kind, "ready");
  assert.equal(counted.lists, 2);
});

test("a removed session fences its late list and a remount lists again", async () => {
  const oldList = deferred<ElementLayers>();
  const { counted, mounted } = countedMount(
    async () => layers,
    () => oldList.promise,
    async () => layers,
  );
  const { registry } = elementRegistry();
  registry.elements.setDemand({ inspect: true });
  const first = addFrame(registry, { mounted }).session;
  assert.equal((await registry.elements.prepare(first)).kind, "ready");
  registry.emit(first, { type: "layers" });
  await setImmediate();
  assert.equal(counted.lists, 2);
  const states: string[] = [];
  const unsubscribe = registry.elements.subscribe(() =>
    states.push(registry.elements.getState(first).kind),
  );
  registry.remove(first);
  oldList.reject(new FrameError("invalid-message"));
  await oldList.promise.catch(() => undefined);
  await setImmediate();
  unsubscribe();
  assert.deepEqual(states, ["unavailable"]);
  const second = addFrame(registry, { mounted }).session;
  assert.equal((await registry.elements.prepare(second)).kind, "ready");
  assert.equal(counted.lists, 3);
});
