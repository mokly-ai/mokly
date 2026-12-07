import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { FrameError } from "@mokly/frame/internal";

import {
  addFrame,
  elementMount,
  elementRegistry,
  elementStateChanges,
  readyUsage,
} from "./frame_elements_fixture.js";
import { deferred, settled } from "./frame_inspection_fixture.js";

test("an Inspect frame loses element details after a page change and regains them after a later check", async (t) => {
  const { registry, reads } = elementRegistry();
  const changedPage = deferred<void>();
  const restoredPage = deferred<void>();
  const answers = [
    Promise.resolve(),
    changedPage.promise,
    restoredPage.promise,
  ];
  let checks = 0;
  const mounted = elementMount(() => answers[checks++]!);
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const { states, unsubscribe } = elementStateChanges(registry, session);
  t.after(unsubscribe);

  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 2);
  assert.equal(registry.elements.getState(session).kind, "ready");
  changedPage.reject(new FrameError("invalid-boundary"));
  await changedPage.promise.catch(() => undefined);
  assert.deepEqual(registry.elements.getState(session), {
    kind: "unavailable",
    reason: "check",
  });

  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 3);
  assert.equal(registry.elements.getState(session).kind, "unavailable");
  restoredPage.resolve();
  await restoredPage.promise;
  assert.equal(registry.elements.getState(session).kind, "ready");
  assert.deepEqual(
    states.map(({ kind }) => kind),
    ["unavailable", "ready"],
  );
  assert.equal(reads.length, 1);
});

test("Changes ignores geometry outside a pick and reports a failed check to the active pick", async () => {
  const { registry } = elementRegistry();
  const changedPage = deferred<void>();
  let checks = 0;
  const mounted = elementMount(() =>
    ++checks === 1 ? Promise.resolve() : changedPage.promise,
  );
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 1);
  const failures: number[] = [];
  const stop = registry.elements.watchPick([session], (frame) => {
    failures.push(frame.generation);
    stop();
  });
  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 2);
  changedPage.reject(new FrameError("invalid-boundary"));
  await changedPage.promise.catch(() => undefined);
  assert.deepEqual(failures, [session.generation]);
  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 2);
});

test("returning to Inspect checks a change in Changes once and keeps the state ready until the check fails", async () => {
  const { registry } = elementRegistry();
  const recheck = deferred<void>();
  let checks = 0;
  const mounted = elementMount(() =>
    ++checks === 1 ? Promise.resolve() : recheck.promise,
  );
  registry.elements.setDemand({ inspect: true });
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  registry.elements.setDemand({ inspect: false });
  registry.elements.setDemand({ inspect: true });
  assert.equal(checks, 1, "returning without a change");

  registry.elements.setDemand({ inspect: false });
  registry.emit(session, { type: "geometry" });
  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 1, "changes outside Inspect");
  registry.elements.setDemand({ inspect: true });
  assert.equal(checks, 2);
  assert.equal(registry.elements.getState(session).kind, "ready");

  const result = registry.elements.prepare(session);
  recheck.reject(new FrameError("invalid-boundary"));
  assert.deepEqual(await result, { kind: "unavailable", reason: "check" });
  registry.elements.setDemand({ inspect: false });
  registry.elements.setDemand({ inspect: true });
  assert.equal(checks, 2, "the failed check cleared the flag");
});

test("geometry during an outstanding runtime check requires one later check", async () => {
  const { registry } = elementRegistry();
  const recheck = deferred<void>();
  let checks = 0;
  const mounted = elementMount(() =>
    ++checks === 2 ? recheck.promise : Promise.resolve(),
  );
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted });
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  registry.emit(session, { type: "geometry" });
  registry.emit(session, { type: "geometry" });
  registry.emit(session, { type: "geometry" });
  assert.equal(checks, 2);
  recheck.resolve();
  await recheck.promise;
  assert.equal(checks, 3);
});

test("a usage revision invalidates an outstanding check and reuses the held map when ready", async () => {
  const { registry, reads } = elementRegistry();
  const checkStarted = deferred<void>();
  const oldCheck = deferred<void>();
  let checks = 0;
  const mounted = elementMount(() => {
    if (++checks > 1) return Promise.resolve();
    checkStarted.resolve();
    return oldCheck.promise;
  });
  registry.elements.setDemand({ inspect: true, hostListens: false });
  const { session } = addFrame(registry, { mounted });
  const oldState = registry.elements.prepare(session);
  assert.equal(registry.elements.getState(session).kind, "pending");
  await checkStarted.promise;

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
  oldCheck.reject(new FrameError("invalid-boundary"));
  await oldCheck.promise.catch(() => undefined);

  assert.equal(registry.elements.getState(session).kind, "ready");
  assert.equal(checks, 2);
  assert.equal(reads.length, 1);
});

test("a removed session fences its late check and a remount rechecks the cached map", async () => {
  const { registry, reads } = elementRegistry();
  const oldCheck = deferred<void>();
  let checks = 0;
  const mounted = elementMount(() => {
    checks++;
    return checks === 2 ? oldCheck.promise : Promise.resolve();
  });
  registry.elements.setDemand({ inspect: true });
  const first = addFrame(registry, { mounted }).session;
  assert.equal((await registry.elements.prepare(first)).kind, "ready");
  registry.emit(first, { type: "geometry" });
  assert.equal(checks, 2);
  const states: string[] = [];
  const unsubscribe = registry.elements.subscribe(() =>
    states.push(registry.elements.getState(first).kind),
  );
  registry.remove(first);
  oldCheck.reject(new FrameError("invalid-boundary"));
  await oldCheck.promise.catch(() => undefined);
  await setImmediate();
  unsubscribe();
  assert.deepEqual(states, ["unavailable"]);
  const second = addFrame(registry, { mounted }).session;
  assert.equal((await registry.elements.prepare(second)).kind, "ready");
  assert.equal(checks, 3);
  assert.equal(reads.length, 1);
});
