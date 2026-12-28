/**
 * A usage update of a frame of an active element pick: the pick goes on and
 * the frame picks again after a new list of its layers succeeds, or the pick
 * ends once with `evidence`, or with `error` when the frame rejects the
 * restart.
 * An update during the pick's activation cancels the activation. An update
 * that replaces the frame ends a pick of either target once with `navigation`.
 * The cases
 * of a restart that waits while another event comes are in
 * `element_pick_restart_waits.test.tsx`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

test("a ready usage update keeps the element pick and starts the frame's pick again after its new list succeeds", async (t) => {
  const { calls, mounted, next } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  // The frame picks again, or the end of the pick stops it.
  const settled = next("pick:true", "pick:false");
  host.update(readyUpdate());
  await act(() => settled);
  await act(flush);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(calls, ["update", "list", "off", "pick:true"]);
  assert.deepEqual(host.errors, []);
});

test("usage that is not ready ends the element pick once with evidence right after the run of the update", async (t) => {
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
  await Promise.resolve();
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

test("a usage update whose new list fails ends the element pick once with evidence", async (t) => {
  const { calls, mounted } = recordingMount(async (call) => {
    if (call === 2) throw new FrameError("invalid-message");
  });
  const host = await usageUpdateHost(t, mounted);
  await act(() => host.handle().startPick("element"));
  calls.length = 0;
  host.update(readyUpdate());
  // The update and the list settle in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  // No restart: the end stops the frame's pick and releases the claim.
  assert.deepEqual(calls, ["update", "list", "pick:false", "off"]);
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
  host.update(readyUpdate());
  // The rejected update settles in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  // No list and no restart: the end stops the frame's pick.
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
  host.update(readyUpdate());
  // The update, the list, and the rejected start settle in one turn of tasks.
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "error" }]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
  // The end stops the frame's pick and releases the claim.
  assert.deepEqual(calls, [
    "update",
    "list",
    "off",
    "pick:true",
    "pick:false",
    "off",
  ]);
});

test("a click in a frame whose pick starts again after a new list picks nothing until the start settles", async (t) => {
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
  host.update(readyUpdate());
  await act(() => restarting);
  const click = { type: "click", key: null, boxes: [], element: 1 } as const;
  host.emit(click);
  const whileRestarting = [...host.picks];
  restart.resolve();
  await act(flush);
  host.emit(click);
  await act(flush);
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
  host.update(readyUpdate());
  starting.resolve();
  await act(async () => {
    await assert.rejects(pick, { code: "disposed" });
  });
  await act(flush);
  assert.deepEqual(host.picks, []);
  // The cancel stops the frame's pick and releases the claim. No restart
  // lists the frame or starts its pick again after the update.
  assert.deepEqual(calls, [
    "list",
    "off",
    "pick:true",
    "pick:false",
    "off",
    "update",
  ]);
  assert.deepEqual(host.errors, []);
});

for (const target of ["element", "instance"] as const)
  test(`a usage update that replaces a frame of an active ${target} pick ends the pick once with navigation right after the run of the update`, async (t) => {
    const { mounted } = recordingMount();
    delete mounted.updateUsage;
    const host = await usageUpdateHost(t, mounted);
    await act(() => host.handle().startPick(target));
    host.update(readyUpdate());
    const inUpdate = [...host.picks];
    // The frame's removal ends nothing before a later microtask.
    await Promise.resolve();
    const afterUpdate = [...host.picks];
    await settle();
    const ended = ["start", { reason: "navigation" }];
    assert.deepEqual(
      { inUpdate, afterUpdate, settled: host.picks },
      { inUpdate: ["start"], afterUpdate: ended, settled: ended },
    );
    assert.deepEqual(host.errors, []);
  });

test("a usage update that replaces a shown frame without element details ends the element pick once with navigation right after the run of the update", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const plain: MountedFrame = mobile.mounted;
  delete plain.updateUsage;
  delete plain.listElements;
  const host = await usageUpdateHost(t, desktop.mounted, {
    mobile: { mounted: plain },
  });
  await act(() => host.handle().startPick("element"));
  host.update(readyUpdate(), "mobile");
  await Promise.resolve();
  const atUpdate = [...host.picks];
  await settle();
  const ended = ["start", { reason: "navigation" }];
  assert.deepEqual(
    { atUpdate, settled: host.picks },
    { atUpdate: ended, settled: ended },
  );
  assert.deepEqual(host.errors, []);
});

test("a usage update that replaces a frame that joined after the start keeps the element pick, and a click then selects", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  delete mobile.mounted.updateUsage;
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  host.mountMobile(0);
  await act(() => host.handle().startPick("element"));
  host.mountMobile(1);
  await settle();
  host.update(readyUpdate(), "mobile");
  await settle();
  assert.deepEqual(host.picks, ["start"]);
  host.emit({ type: "click", key: null, boxes: [], element: 1 });
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
});
