import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";

import {
  addFrame,
  elementMount,
  elementRegistry,
  savedView,
} from "./frame_elements_fixture.js";
import { adapter, deferred, settled } from "./frame_inspection_fixture.js";

test("an Inspect frame with ready usage stays pending from its first show through the first check", async () => {
  const { registry, reads } = elementRegistry();
  const loading = deferred<MountedFrame>();
  const checkStarted = deferred<void>();
  const check = deferred<void>();
  const mounted = elementMount(async () => {
    checkStarted.resolve();
    await check.promise;
  });
  registry.elements.setDemand({ inspect: true });
  const { session } = addFrame(registry, { loading: loading.promise });
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  assert.equal(await settled(checkStarted.promise), "pending");
  assert.deepEqual(reads, []);

  session.mounted = mounted;
  session.status = "ready";
  loading.resolve(mounted);
  registry.changed();
  await checkStarted.promise;
  assert.deepEqual(registry.elements.getState(session), { kind: "pending" });
  const result = registry.elements.prepare(session);
  check.resolve();
  assert.equal((await result).kind, "ready");
  assert.equal(registry.elements.getState(session).kind, "ready");
  assert.equal(reads.length, 1);
});

test("a frame outside Inspect with no read moment stays idle", () => {
  const { registry, reads } = elementRegistry();
  const { session } = addFrame(registry);
  registry.changed();
  registry.emit(session, { type: "geometry" });
  assert.deepEqual(registry.elements.getState(session), { kind: "idle" });
  assert.deepEqual(reads, []);
});

test("a frame becomes unavailable when Inspect shows it without a map read environment or identity", () => {
  const { registry, reads } = elementRegistry();
  const cases = [
    {
      name: "read environment",
      registry: new ShellFrameRegistry(adapter),
      identity: savedView,
    },
    { name: "map identity", registry, identity: null },
  ];
  for (const { name, registry, identity } of cases) {
    registry.elements.setDemand({ inspect: true });
    const { session, visibility } = addFrame(registry, {
      identity,
      shown: false,
    });
    assert.deepEqual(
      registry.elements.getState(session),
      { kind: "idle" },
      name,
    );
    visibility.shown = true;
    registry.changed();
    assert.deepEqual(
      registry.elements.getState(session),
      { kind: "unavailable", reason: "map" },
      name,
    );
  }
  assert.deepEqual(reads, []);
});

test("a pending Inspect frame becomes unsupported when its mount lacks an element method", async () => {
  const { registry, reads } = elementRegistry();
  const loading = deferred<MountedFrame>();
  const mounted = elementMount();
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
  assert.deepEqual(reads, []);
});

test("a pending Inspect frame becomes unavailable when its mount fails", async () => {
  const { registry, reads } = elementRegistry();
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
  assert.deepEqual(reads, []);
});
