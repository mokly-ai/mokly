/**
 * The failure of one frame's layer list while an element pick starts. It
 * leaves only that frame out until `onPickStart`. After `onPickStart`, a
 * failed list ends the pick once with `evidence`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  click,
  failingLists,
  heldStart,
} from "./element_pick_start_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

test("a frame whose list fails while the element pick starts is stopped and offers no element, and the pick starts on the other frame", async (t) => {
  const desktop = recordingMount();
  const mobile = failingLists(2);
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  host.emit({ type: "layers" }, "mobile");
  await act(flush);
  assert.deepEqual(mobile.calls, [
    "list",
    "off",
    "pick:true",
    "list",
    "pick:false",
  ]);
  release();
  await act(() => pick);
  // The frame left the pick, so its next failed list and its click end nothing.
  host.emit({ type: "layers" }, "mobile");
  await act(flush);
  host.emit(click, "mobile");
  await act(flush);
  assert.deepEqual(host.heard, ["start"]);
  host.emit(click);
  assert.deepEqual(host.heard, [
    "start",
    { reason: "selected", element: host.element },
  ]);
});

test("a failed list of the last frame of a starting element pick rejects the call at once with unavailable", async (t) => {
  const desktop = failingLists(2);
  const mobile = failingLists(1);
  const { host, pick } = await heldStart(t, desktop, mobile);
  // The start of the Desktop frame's pick never settles.
  host.emit({ type: "layers" });
  await act(async () => {
    await assert.rejects(pick, { code: "unavailable" });
  });
  assert.deepEqual(host.heard, ["frame"]);
  assert.equal(desktop.calls.filter((call) => call === "pick:false").length, 1);
});

test("a list that runs when the element pick starts and fails after it ends the pick once with evidence", async (t) => {
  const list = deferred<void>();
  const desktop = recordingMount();
  const mobile = recordingMount(async (call) => {
    if (call === 2) await list.promise;
  });
  const { host, pick, release } = await heldStart(t, desktop, mobile);
  host.emit({ type: "layers" }, "mobile");
  release();
  await act(() => pick);
  assert.deepEqual(host.heard, ["start"]);
  list.reject(new FrameError("invalid-message"));
  await act(flush);
  assert.deepEqual(host.heard, ["start", { reason: "evidence" }]);
});

test("a frame whose later list fails while the other frame still lists takes no part in the element pick, also after a good list", async (t) => {
  const list = deferred<void>();
  const desktop = recordingMount(() => list.promise);
  const mobile = failingLists(2, 3);
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const listed = mobile.next("list");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    await listed;
  });
  await act(flush);
  for (let list = 2; list <= 3; list++) {
    host.emit({ type: "layers" }, "mobile");
    await act(flush);
  }
  list.resolve();
  await act(() => pick);
  assert.deepEqual(host.heard, ["start"]);
  assert.equal(mobile.calls.includes("pick:true"), false);
  assert.equal(desktop.calls.includes("pick:true"), true);
});

test("an element pick waits no longer for the start of a frame whose list failed", async (t) => {
  // The Desktop frame never answers its start.
  const desktop = failingLists(2);
  const mobile = recordingMount();
  const { host, pick } = await heldStart(t, desktop, mobile);
  host.emit({ type: "layers" });
  await act(() => pick);
  host.emit(click, "mobile");
  assert.deepEqual(host.heard, [
    "start",
    { reason: "selected", element: host.mobileElement },
  ]);
});

test("a starting element pick hears of a failed list at once, so it cannot start before the news", async (t) => {
  const { mounted } = failingLists(2);
  const host = await usageUpdateHost(t, mounted);
  const { elements } = host.registry();
  const sessions = host.registry().values();
  const [session] = sessions;
  assert.ok(session);
  await act(async () => void (await elements.prepare(session)));
  const order: string[] = [];
  elements.watchPickStart(sessions, () => order.push("heard"));
  elements.subscribe(() => queueMicrotask(() => order.push("next task")));
  host.emit({ type: "layers" });
  await act(flush);
  assert.deepEqual(order.slice(0, 2), ["heard", "next task"]);
});

test("a frame whose first list fails takes no part in the element pick, also when it lists again before the start", async (t) => {
  const list = deferred<void>();
  const desktop = recordingMount(() => list.promise);
  const mobile = failingLists(1, 2);
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const listed = desktop.next("list");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    await listed;
  });
  await act(flush);
  host.emit({ type: "layers" }, "mobile");
  await act(flush);
  list.resolve();
  await act(() => pick);
  assert.deepEqual(mobile.calls, ["list", "list", "off"]);
  assert.deepEqual(host.heard, ["start"]);
});

test("a frame whose list fails while the starting element pick turns the frames' modes off starts no pick", async (t) => {
  const off = deferred<void>();
  const desktop = recordingMount();
  const mobile = failingLists(2);
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    await off.promise;
  };
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const turningOff = desktop.next("off");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    await turningOff;
  });
  host.emit({ type: "layers" }, "mobile");
  await act(flush);
  off.resolve();
  await act(() => pick);
  host.update(readyUpdate(), "mobile");
  await act(flush);
  assert.equal(mobile.calls.includes("pick:true"), false);
  assert.deepEqual(host.heard, ["start"]);
});

test("a list that fails while a frame's pick starts again after a usage update ends the element pick once with evidence", async (t) => {
  // List 1 starts the pick, list 2 is the restart's, and list 3 fails.
  const desktop = failingLists(3);
  const mobile = recordingMount();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(() => host.handle().startPick("element"));
  const restart = deferred<void>();
  desktop.mounted.pickElements = async (active) => {
    desktop.record(`pick:${active}`);
    if (active) await restart.promise;
  };
  const restarting = desktop.next("pick:true", "pick:false");
  host.update(readyUpdate());
  await act(() => restarting);
  host.emit({ type: "layers" });
  await act(flush);
  restart.resolve();
  await act(flush);
  assert.deepEqual(host.heard, ["start", { reason: "evidence" }]);
});

test("an error event of a frame without a list does not end the element pick that turns the frames' modes off", async (t) => {
  const off = deferred<void>();
  const desktop = recordingMount();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    await off.promise;
  };
  const mobile = failingLists(1);
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const turningOff = desktop.next("off");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    await turningOff;
  });
  host.emit({ type: "error", code: "invalid-boundary" }, "mobile");
  off.resolve();
  await act(() => pick);
  assert.deepEqual(host.heard, ["start"]);
});
