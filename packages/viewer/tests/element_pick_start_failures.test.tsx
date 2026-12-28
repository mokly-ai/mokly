/**
 * The failure of one frame while an element pick starts, a rejected start or
 * a failed list of its layers. It leaves only that frame out until
 * `onPickStart`, and the call rejects when no frame is left. After
 * `onPickStart`, a failed list ends the pick once with `evidence`.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

const click = { type: "click", key: null, boxes: [], element: 1 } as const;

type Mount = ReturnType<typeof recordingMount>;

/** A mount whose lists from call `from` on fail, until call `to`. */
function failingLists(from: number, to = Infinity): Mount {
  return recordingMount(async (call) => {
    if (call >= from && call < to) throw new FrameError("invalid-message");
  });
}

/** Reject each start of the mount's pick with `code`. */
function rejectStart(
  { mounted, record }: Mount,
  code: "invalid-boundary" | "unavailable",
): void {
  mounted.pickElements = async (active) => {
    record(`pick:${active}`);
    if (active) throw new FrameError(code);
  };
}

/** Start an element pick, and hold the start of the Desktop frame's pick. */
async function heldStart(t: TestContext, desktop: Mount, mobile: Mount) {
  const starting = deferred<void>();
  desktop.mounted.pickElements = async (active) => {
    desktop.record(`pick:${active}`);
    if (active) await starting.promise;
  };
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const held = desktop.next("pick:true");
  let pick!: Promise<void>;
  await act(async () => {
    pick = host.handle().startPick("element");
    pick.catch(() => undefined);
    await held;
  });
  return { host, pick, starting, release: () => starting.resolve() };
}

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

test("a frame whose later list fails while the other frame still lists takes no part in the element pick", async (t) => {
  const list = deferred<void>();
  const desktop = recordingMount(() => list.promise);
  const mobile = failingLists(2);
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  const listed = mobile.next("list");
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
  assert.deepEqual(host.heard, ["start"]);
  assert.equal(mobile.calls.includes("pick:true"), false);
  assert.equal(desktop.calls.includes("pick:true"), true);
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
