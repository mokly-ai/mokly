/**
 * A restart of an element pick's frame after a usage update waits for its
 * map read and its runtime check, then for the frame's mode `off`, then for
 * its pick start. Another event can come during each wait: a newer update of
 * the frame, an end of the pick, a frame error, or a click in another frame.
 * Each keeps its own outcome, and the restart then starts nothing that the
 * event replaced.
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

/** How many times the frame started its pick from a record on. */
function startsFrom(calls: readonly string[], from: number): number {
  return calls.slice(from).filter((call) => call === "pick:true").length;
}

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
  host.update(readyUpdate());
  await act(() => checking);
  // The newer usage differs, so it starts its own restart.
  const settled = next("pick:true", "pick:false");
  host.update(readyUpdate());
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
  host.update(readyUpdate());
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
  host.update(readyUpdate());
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
  host.update(readyUpdate());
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

test("an end of the pick while the restart's mode off waits starts no frame pick after it", async (t) => {
  const { calls, mounted, next, record } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // Each mode call of the frame settles only on release.
  const off = deferred<void>();
  mounted.highlight = async (_keys, mode) => {
    record(mode);
    await off.promise;
  };
  const turningOff = next("off");
  host.update(readyUpdate());
  await act(() => turningOff);
  act(() => host.handle().cancelPick());
  const stopped = calls.lastIndexOf("pick:false");
  off.resolve();
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
  assert.notEqual(stopped, -1);
  assert.equal(startsFrom(calls, stopped), 0);
  assert.deepEqual(host.errors, []);
});

test("a late rejection of an ended pick's restart start leaves a newer element pick active", async (t) => {
  const { mounted, next, record } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // The restart's start settles only when the test rejects it.
  const restartStart = deferred<void>();
  let starts = 0;
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active && ++starts === 1) await restartStart.promise;
  };
  const restarting = next("pick:true", "pick:false");
  host.update(readyUpdate());
  await act(() => restarting);
  act(() => host.handle().cancelPick());
  await act(() => host.handle().startPick("element"));
  restartStart.reject(new FrameError("unavailable"));
  await act(flush);
  const afterRejection = [...host.picks];
  // The newer pick still picks.
  host.emit({ type: "click", key: null, boxes: [], element: 0 });
  assert.deepEqual(afterRejection, ["start", { reason: "cancelled" }, "start"]);
  assert.deepEqual(host.picks, [
    ...afterRejection,
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.errors, []);
});

test("an older restart whose mode off outlasts a newer update starts no frame pick before the newer check passes", async (t) => {
  // Check 1 starts the pick, check 2 is the older restart's, and check 3 the
  // newer one's.
  const newerCheck = deferred<void>();
  const { calls, mounted, next, record } = recordingMount(async (call) => {
    if (call === 3) await newerCheck.promise;
  });
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // The older restart's mode off settles only on release.
  const olderOff = deferred<void>();
  let offs = 0;
  mounted.highlight = async (_keys, mode) => {
    record(mode);
    if (++offs === 1) await olderOff.promise;
  };
  const updated = calls.length;
  const turningOff = next("off");
  host.update(readyUpdate());
  await act(() => turningOff);
  const checking = next("check");
  host.update(readyUpdate());
  await act(() => checking);
  olderOff.resolve();
  await act(flush);
  const beforeNewerCheck = startsFrom(calls, updated);
  newerCheck.resolve();
  await act(flush);
  assert.equal(beforeNewerCheck, 0);
  assert.equal(startsFrom(calls, updated), 1);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(host.errors, []);
});

test("a late start of an older restart keeps the click hold of the newer restart's frame", async (t) => {
  const { mounted, next, record } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  // Each restart's start settles only on its own release.
  const olderStart = deferred<void>();
  const newerStart = deferred<void>();
  let starts = 0;
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (!active) return;
    starts += 1;
    await (starts === 1 ? olderStart.promise : newerStart.promise);
  };
  const older = next("pick:true");
  host.update(readyUpdate());
  await act(() => older);
  const newer = next("pick:true");
  host.update(readyUpdate());
  await act(() => newer);
  olderStart.resolve();
  await act(flush);
  const click = { type: "click", key: null, boxes: [], element: 0 } as const;
  host.emit(click);
  const whileNewerStarts = [...host.picks];
  newerStart.resolve();
  await act(flush);
  host.emit(click);
  assert.deepEqual(whileNewerStarts, ["start"]);
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.errors, []);
});
