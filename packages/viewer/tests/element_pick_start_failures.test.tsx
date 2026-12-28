/**
 * A frame that rejects its start leaves only itself out of an element pick,
 * and the call rejects when no frame is left. The failed lists of a start are
 * in `element_pick_start_lists.test.tsx`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  click,
  failingLists,
  heldStart,
  rejectStart,
} from "./element_pick_start_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

test("an element pick starts on the other frame when one frame rejects its start", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  rejectStart(mobile, "invalid-boundary");
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(() => host.handle().startPick("element"));
  assert.deepEqual(host.heard, ["start"]);
  assert.deepEqual(mobile.calls, ["list", "off", "pick:true", "pick:false"]);
  host.emit(click, "mobile");
  await act(flush);
  assert.deepEqual(host.heard, ["start"]);
  host.emit(click);
  assert.deepEqual(host.heard, [
    "start",
    { reason: "selected", element: host.element },
  ]);
});

test("an element pick that every frame rejects rejects with the first frame's code, one frame error and no pick event", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  rejectStart(desktop, "invalid-boundary");
  rejectStart(mobile, "unavailable");
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(async () => {
    await assert.rejects(host.handle().startPick("element"), {
      code: "invalid-boundary",
    });
  });
  await act(flush);
  assert.deepEqual(host.heard, ["frame"]);
  for (const { calls } of [desktop, mobile])
    assert.equal(calls.filter((call) => call === "pick:false").length, 1);
});

test("an error event of a frame that the start left out does not end the element pick", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  rejectStart(mobile, "unavailable");
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  await act(flush);
  host.emit({ type: "error", code: "invalid-boundary" }, "mobile");
  release();
  await act(() => pick);
  assert.deepEqual(host.heard, ["start"]);
});

test("a late rejected start of a cancelled element pick leaves the frames of a newer pick", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const { host, starting } = await heldStart(t, desktop, mobile);
  desktop.mounted.pickElements = async () => {};
  act(() => host.handle().cancelPick());
  await act(() => host.handle().startPick("element"));
  starting.reject(new FrameError("unavailable"));
  await act(flush);
  host.emit(click);
  await act(flush);
  assert.deepEqual(host.heard, [
    "start",
    { reason: "selected", element: host.element },
  ]);
});

test("no frame counts as picking elements before the element pick has started", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  const picking = () => {
    const registry = host.registry();
    return registry
      .values()
      .map((session) => registry.elements.picksElements(session));
  };
  assert.deepEqual(picking(), [false, false]);
  release();
  await act(() => pick);
  assert.deepEqual(picking(), [true, true]);
});

test("a usage update of a frame that the start left out neither ends the element pick nor starts the frame's pick", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  rejectStart(mobile, "unavailable");
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  await act(flush);
  mobile.calls.length = 0;
  // The first update comes while the pick starts, and the second after it.
  host.update(readyUpdate(), "mobile");
  await act(flush);
  release();
  await act(() => pick);
  host.update(readyUpdate(), "mobile");
  await act(flush);
  assert.deepEqual(host.heard, ["start"]);
  assert.equal(mobile.calls.includes("pick:true"), false);
  // The frame that picks still starts again after its own update.
  desktop.calls.length = 0;
  host.update(readyUpdate());
  await act(flush);
  assert.deepEqual(desktop.calls, ["update", "list", "off", "pick:true"]);
  assert.deepEqual(host.heard, ["start"]);
});

test("a usage update of a frame that still starts cancels the element pick with disposed after another frame left it", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  rejectStart(mobile, "unavailable");
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  await act(flush);
  host.update(readyUpdate());
  release();
  await act(async () => {
    await assert.rejects(pick, { code: "disposed" });
  });
  await act(flush);
  assert.deepEqual(host.heard, []);
});

test("a usage update of a frame without element details cancels the element pick while the modes turn off", async (t) => {
  const off = deferred<void>();
  const desktop = recordingMount();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    await off.promise;
  };
  const mobile = recordingMount();
  const plain: MountedFrame = mobile.mounted;
  delete plain.listElements;
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const turningOff = desktop.next("off");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    pick.catch(() => undefined);
    await turningOff;
  });
  host.update(readyUpdate(), "mobile");
  off.resolve();
  await act(async () => {
    await assert.rejects(pick, { code: "disposed" });
  });
  assert.deepEqual(host.heard, []);
});

test("an element pick keeps the code of a rejected start when a list of the frame fails right after it", async (t) => {
  const desktop = failingLists(2);
  const mobile = failingLists(1);
  const { host, pick, starting } = await heldStart(t, desktop, mobile);
  host.emit({ type: "layers" });
  starting.reject(new FrameError("invalid-boundary"));
  await act(async () => {
    await assert.rejects(pick, { code: "invalid-boundary" });
  });
});

test("a frame without element details neither keeps a rejected element pick nor joins a started one", async (t) => {
  const desktop = recordingMount();
  const mobile = recordingMount();
  const plain: MountedFrame = mobile.mounted;
  delete plain.listElements;
  const { pickElements } = desktop.mounted;
  assert.ok(pickElements);
  rejectStart(desktop, "invalid-boundary");
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(async () => {
    await assert.rejects(host.handle().startPick("element"), {
      code: "invalid-boundary",
    });
  });
  desktop.mounted.pickElements = pickElements;
  await act(() => host.handle().startPick("element"));
  host.update(readyUpdate(), "mobile");
  await act(flush);
  assert.deepEqual(host.heard, ["frame", "start"]);
});
