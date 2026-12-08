/**
 * A usage update of a frame of an active element pick: the pick goes on and
 * the frame picks again after its new runtime check passes, or the pick ends
 * once with `evidence`, or with `error` when the frame rejects the restart.
 * An update during the pick's activation cancels the activation.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { readyUpdate, usageUpdateHost } from "./usage_update_harness.js";

/**
 * A mount that records its frame calls in order: each runtime check, each
 * instance mode, each element pick request, and each usage update. `check`
 * answers the runtime check of each call, counted from 1, and `next` waits
 * for the next record of one of the named calls.
 */
function recordingMount(
  check: (call: number) => Promise<void> = async () => {},
) {
  const calls: string[] = [];
  const waiting: { calls: readonly string[]; resolve(): void }[] = [];
  const record = (call: string) => {
    calls.push(call);
    for (const waiter of waiting.splice(0))
      if (waiter.calls.includes(call)) waiter.resolve();
      else waiting.push(waiter);
  };
  let checks = 0;
  const mounted = elementMount(async () => {
    record("check");
    await check(++checks);
  });
  mounted.highlight = async (_keys, mode) => record(mode);
  mounted.pickElements = async (active) => record(`pick:${active}`);
  mounted.updateUsage = async () => record("update");
  const next = (...names: string[]) =>
    new Promise<void>((resolve) => waiting.push({ calls: names, resolve }));
  return { calls, mounted, next, record };
}

test("a ready usage update keeps the element pick and starts the frame's pick again after its new check passes", async (t) => {
  const { calls, mounted, next } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  // The frame picks again, or the end of the pick stops it.
  const settled = next("pick:true", "pick:false");
  host.update(readyUpdate(1));
  await act(() => settled);
  await act(flush);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(calls, ["update", "check", "off", "pick:true"]);
  assert.deepEqual(host.errors, []);
});

test("usage that is not ready ends the element pick once with evidence in the run of the update", async (t) => {
  const { calls, mounted } = recordingMount();
  const updating = deferred<void>();
  mounted.updateUsage = async () => {
    calls.push("update");
    await updating.promise;
  };
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  host.update({ status: "pending" });
  // The frame has not applied the update yet.
  const atUpdate = [...host.picks];
  updating.resolve();
  await act(flush);
  assert.deepEqual(atUpdate, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  // The end stops the frame's pick and releases the claim before the update.
  assert.deepEqual(calls, ["pick:false", "off", "update"]);
  assert.deepEqual(host.errors, []);
});

test("a usage update whose new runtime check fails ends the element pick once with evidence", async (t) => {
  const { calls, mounted } = recordingMount(async (call) => {
    if (call === 2) throw new FrameError("invalid-boundary");
  });
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  host.update(readyUpdate(1));
  // The update, the map read, and the check settle in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  // No restart: the end stops the frame's pick and releases the claim.
  assert.deepEqual(calls, ["update", "check", "pick:false", "off"]);
  assert.deepEqual(host.errors, []);
});

test("a usage update that the frame rejects ends the element pick once with evidence", async (t) => {
  const { calls, mounted } = recordingMount();
  mounted.updateUsage = async () => {
    calls.push("update");
    throw new Error("The frame did not take the usage.");
  };
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  host.update(readyUpdate(1));
  // The rejected update settles in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  // No runtime check and no restart: the end stops the frame's pick.
  assert.deepEqual(calls, ["update", "pick:false", "off"]);
  assert.deepEqual(host.errors, []);
});

test("a ready usage update whose frame rejects the restart ends the element pick once with error and reports one frame error", async (t) => {
  const { calls, mounted, record } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // The frame rejects the next start of its pick.
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) throw new FrameError("unavailable");
  };
  calls.length = 0;
  host.update(readyUpdate(1));
  // The update, the check, and the rejected start settle in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "error" }]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
  // The end stops the frame's pick and releases the claim.
  assert.deepEqual(calls, [
    "update",
    "check",
    "off",
    "pick:true",
    "pick:false",
    "off",
  ]);
});

test("a click in a frame whose pick starts again after a passed check picks nothing until the start settles", async (t) => {
  const { mounted, next, record } = recordingMount();
  const restart = deferred<void>();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // The frame's next pick start settles only on release.
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) await restart.promise;
  };
  // The frame starts to pick again, or the end of the pick stops it.
  const restarting = next("pick:true", "pick:false");
  host.update(readyUpdate(1));
  await act(() => restarting);
  const click = { type: "click", key: null, boxes: [], element: 0 } as const;
  host.emit(click);
  const whileRestarting = [...host.picks];
  restart.resolve();
  await act(flush);
  host.emit(click);
  assert.deepEqual(whileRestarting, ["start"]);
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
});

test("a ready usage update while the element pick activates cancels the activation with disposed, no event, and no restart", async (t) => {
  const { calls, mounted, next, record } = recordingMount();
  // The first start of the frame's pick holds the activation.
  const starting = deferred<void>();
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) await starting.promise;
  };
  const host = await usageUpdateHost(t, mounted);
  const held = next("pick:true");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    pick.catch(() => undefined);
    await held;
  });
  host.update(readyUpdate(1));
  starting.resolve();
  await act(async () => {
    await assert.rejects(pick, { code: "disposed" });
  });
  await act(flush);
  assert.deepEqual(host.picks, []);
  // The cancel stops the frame's pick and releases the claim. No restart
  // checks the frame or starts its pick again after the update.
  assert.deepEqual(calls, [
    "check",
    "off",
    "pick:true",
    "pick:false",
    "off",
    "update",
  ]);
  assert.deepEqual(host.errors, []);
});
