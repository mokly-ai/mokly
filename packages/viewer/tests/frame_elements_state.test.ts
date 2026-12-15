import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import {
  addFrame,
  countedMount,
  elementMount,
  elementRegistry,
  layers,
} from "./frame_elements_fixture.js";
import { deferred, settled } from "./frame_inspection_fixture.js";

test("an Inspect frame with ready usage stays pending from its first show through the first list", async () => {
  const { registry } = elementRegistry();
  const loading = deferred<MountedFrame>();
  const listStarted = deferred<void>();
  const list = deferred<void>();
  let lists = 0;
  const mounted = elementMount(async () => {
    lists++;
    listStarted.resolve();
    await list.promise;
    return layers;
  });
  registry.elements.setDemand({ inspect: true });
  const { session } = addFrame(registry, { loading: loading.promise });
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  assert.equal(await settled(listStarted.promise), "pending");
  assert.equal(lists, 0);

  session.mounted = mounted;
  session.status = "ready";
  loading.resolve(mounted);
  registry.changed();
  await listStarted.promise;
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  const result = registry.elements.prepare(session);
  list.resolve();
  assert.equal((await result).kind, "ready");
  assert.equal(registry.elements.getState(session).kind, "ready");
  assert.equal(lists, 1);
});

test("a frame outside Inspect with no read moment stays idle", () => {
  const { registry } = elementRegistry();
  const { counted, mounted } = countedMount();
  const { session } = addFrame(registry, { mounted });
  registry.changed();
  registry.emit(session, { type: "geometry" });
  registry.emit(session, { type: "layers" });
  assert.deepEqual(registry.elements.getState(session), { kind: "idle" });
  assert.equal(counted.lists, 0);
});

test("a pending Inspect frame becomes unsupported when its mount lacks an element method", async () => {
  const { registry } = elementRegistry();
  const loading = deferred<MountedFrame>();
  const { counted, mounted } = countedMount();
  delete mounted.elementBoxModel;
  registry.elements.setDemand({ inspect: true });
  const { session } = addFrame(registry, { loading: loading.promise });
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  const result = registry.elements.prepare(session);
  session.mounted = mounted;
  session.status = "ready";
  loading.resolve(mounted);
  registry.changed();
  assert.deepEqual(await result, { kind: "unsupported" });
  assert.deepEqual(registry.elements.getState(session), {
    kind: "unsupported",
  });
  assert.equal(counted.lists, 0);
});

test("a pending Inspect frame becomes unavailable when its mount fails", async () => {
  const { registry } = elementRegistry();
  const loading = deferred<MountedFrame>();
  registry.elements.setDemand({ inspect: true });
  const { session } = addFrame(registry, { loading: loading.promise });
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  const result = registry.elements.prepare(session);
  session.status = "error";
  loading.reject(new FrameError("disposed"));
  registry.changed();
  const unavailable = { kind: "unavailable", reason: "usage" };
  assert.deepEqual(await result, unavailable);
  assert.deepEqual(registry.elements.getState(session), unavailable);
});
