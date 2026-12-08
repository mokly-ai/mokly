/**
 * A usage update of a frame of an active element pick: the pick goes on and
 * the frame picks again after its new runtime check passes, or the pick ends
 * once with `evidence`, or with `error` when the frame rejects the restart.
 * An update during the pick's activation cancels the activation. While a
 * frame restarts, a newer update, an end of the pick, a frame error, and a
 * click in another frame keep their own outcomes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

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

test("a newer ready usage update while the first restart waits ends nothing and starts the frame's pick once", async (t) => {
  // Check 1 starts the pick, and check 2 is the first restart's.
  const firstRestartCheck = deferred<void>();
  const { calls, mounted, next } = recordingMount(async (call) => {
    if (call === 2) await firstRestartCheck.promise;
  });
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  const checking = next("check");
  host.update(readyUpdate(1));
  await act(() => checking);
  // The newer usage differs, so it starts its own restart.
  const settled = next("pick:true", "pick:false");
  host.update(readyUpdate(2));
  await act(() => settled);
  firstRestartCheck.resolve();
  await act(flush);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(calls, [
    "update",
    "check",
    "update",
    "check",
    "off",
    "pick:true",
  ]);
  assert.deepEqual(host.errors, []);
});

test("a click in another frame of the element pick selects its element while one frame restarts", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const host = await usageUpdateHost(t, desktop.mounted, {
    mobile: { elementMap: true, mounted: mobile.mounted },
  });
  await act(() => host.handle().startPick("element"));
  // The Desktop frame's next pick start settles only on release.
  const restart = deferred<void>();
  desktop.mounted.pickElements = async (active) => {
    desktop.record(`pick:${active}`);
    if (active) await restart.promise;
  };
  const restarting = desktop.next("pick:true", "pick:false");
  host.update(readyUpdate(1));
  await act(() => restarting);
  host.emit({ type: "click", key: null, boxes: [], element: 0 }, "mobile");
  const whileRestarting = [...host.picks];
  restart.resolve();
  await act(flush);
  assert.deepEqual(whileRestarting, [
    "start",
    { reason: "selected", element: host.mobileElement },
  ]);
  assert.deepEqual(host.picks, whileRestarting);
  assert.deepEqual(host.errors, []);
});

test("a cancel while a restart waits for its check ends the element pick once with cancelled and starts no frame pick after it", async (t) => {
  // Check 1 starts the pick, and check 2 is the restart's.
  const restartCheck = deferred<void>();
  const { calls, mounted, next } = recordingMount(async (call) => {
    if (call === 2) await restartCheck.promise;
  });
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  const checking = next("check");
  host.update(readyUpdate(1));
  await act(() => checking);
  act(() => host.handle().cancelPick());
  restartCheck.resolve();
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  // The cancel stops the frame's pick and releases the claim, and the
  // restart then starts nothing.
  assert.deepEqual(calls, ["update", "check", "pick:false", "off"]);
  assert.deepEqual(host.errors, []);
});

test("an error event of a frame whose pick starts again ends the element pick once with error before the start settles", async (t) => {
  const { mounted, next, record } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // The frame's next pick start settles only on release.
  const restart = deferred<void>();
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) await restart.promise;
  };
  const restarting = next("pick:true", "pick:false");
  host.update(readyUpdate(1));
  await act(() => restarting);
  host.emit({ type: "error", code: "invalid-boundary" });
  const beforeStart = {
    picks: [...host.picks],
    errors: host.errors.map(({ code }) => code),
  };
  restart.resolve();
  await act(flush);
  assert.deepEqual(beforeStart, {
    picks: ["start", { reason: "error" }],
    errors: ["frame"],
  });
  assert.deepEqual(host.picks, beforeStart.picks);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});
