/**
 * A failed frame request of an active instance pick or of a restored instance
 * highlight: the pick ends once with `error`, a refused highlight clears, and
 * the host hears one `frame` error. Lost evidence ends them without an error.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { entryInstanceKey } from "./expected_keys.js";
import { screenPath, visibleBox } from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import {
  readyUpdate,
  recordingMount,
  usageUpdateHost,
} from "./usage_update_harness.js";

const key = entryInstanceKey("action");
const instance = {
  screenPath,
  viewport: "desktop",
  colorScheme: "light",
  key,
} as const;

/** What a frame does at its next requests, as each test sets it. */
interface FrameFaults {
  /** What each boundary list waits for. */
  list?: Promise<void>;
  /** The instance mode that the frame refuses. */
  mode?: "highlight" | "pick";
  update?: boolean;
}

function faultyMount() {
  const faults: FrameFaults = {};
  const { calls, mounted, record } = recordingMount();
  mounted.listInstanceBoundaries = async () => {
    await faults.list;
    return [{ key, ranges: [{ id: "r-0", boxes: [visibleBox] }] }];
  };
  mounted.highlight = async (_keys, mode) => {
    record(mode);
    // The code of a missing instance, which this frame does hold.
    if (faults.mode === mode) throw new FrameError("missing-instance");
  };
  mounted.updateUsage = async () => {
    record("update");
    if (faults.update) throw new Error("The frame did not take the usage.");
  };
  return { calls, faults, mounted };
}

async function faultyHost(t: TestContext) {
  const desktop = faultyMount();
  const mobile = faultyMount();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  return { desktop, heard: host.heard, host, mobile };
}

test("a failed measurement after a geometry event ends an instance pick once with error and reports one frame error", async (t) => {
  const { desktop, heard, host, mobile } = await faultyHost(t);
  await act(() => host.handle().startPick());
  desktop.calls.length = 0;
  const lists = [deferred<void>(), deferred<void>()] as const;
  desktop.faults.list = lists[0].promise;
  mobile.faults.list = lists[1].promise;
  host.emit({ type: "geometry" }, "desktop");
  host.emit({ type: "geometry" }, "mobile");
  await settle();
  // Each event started its own cycle, and both fail before the next draw.
  await act(async () => {
    for (const list of lists) list.reject(new FrameError("limit"));
    await flush();
  });
  await settle();
  assert.deepEqual(heard, ["start", { reason: "error" }, "frame"]);
  assert.deepEqual(desktop.calls, ["off"]);
});

for (const [name, fail] of [
  [
    "whose measurement fails",
    (faults: FrameFaults) => {
      faults.list = Promise.reject(new FrameError("limit"));
      faults.list.catch(() => undefined);
    },
  ],
  [
    "whose frame refuses the pick",
    (faults: FrameFaults) => {
      faults.mode = "pick";
    },
  ],
] as const)
  test(`a ready usage update ${name} ends an instance pick once with error and reports one frame error`, async (t) => {
    const { desktop, heard, host } = await faultyHost(t);
    await act(() => host.handle().startPick());
    fail(desktop.faults);
    host.update(readyUpdate());
    await settle();
    assert.deepEqual(heard, ["start", { reason: "error" }, "frame"]);
  });

test("a usage update that the frame rejects ends an instance pick once with evidence", async (t) => {
  const { desktop, heard, host } = await faultyHost(t);
  await act(() => host.handle().startPick());
  desktop.faults.update = true;
  host.update(readyUpdate());
  await settle();
  assert.deepEqual(heard, ["start", { reason: "evidence" }]);
});

test("a ready usage update whose frame refuses the highlight clears it and reports one frame error", async (t) => {
  const { desktop, heard, host } = await faultyHost(t);
  await act(() => host.handle().highlightInstance(instance));
  desktop.calls.length = 0;
  desktop.faults.mode = "highlight";
  host.update(readyUpdate());
  await settle();
  // A cleared highlight is not restored after the next update.
  host.update(readyUpdate());
  await settle();
  assert.deepEqual(heard, ["frame"]);
  assert.equal(desktop.calls.filter((call) => call === "highlight").length, 1);
  assert.equal(desktop.calls.at(-1), "update");
});

test("usage that is not ready ends an instance pick with evidence right after the run of the update", async (t) => {
  const { desktop, heard, host, mobile } = await faultyHost(t);
  await act(() => host.handle().startPick());
  // The frame holds the update while the other frame fails.
  const updating = deferred<void>();
  desktop.mounted.updateUsage = () => updating.promise;
  host.update({ status: "pending" });
  await Promise.resolve();
  const atUpdate = [...heard];
  mobile.faults.list = Promise.reject(new FrameError("limit"));
  mobile.faults.list.catch(() => undefined);
  host.emit({ type: "geometry" }, "mobile");
  await settle();
  updating.resolve();
  await settle();
  assert.deepEqual(atUpdate, ["start", { reason: "evidence" }]);
  assert.deepEqual(heard, atUpdate);
});

test("a usage update that one frame rejects clears the highlight of every frame without an error", async (t) => {
  const { desktop, heard, host, mobile } = await faultyHost(t);
  await act(() =>
    host
      .handle()
      .highlightInstances([instance, { ...instance, viewport: "mobile" }]),
  );
  const shown = mobile.calls.at(-1);
  desktop.faults.update = true;
  host.update(readyUpdate());
  await settle();
  assert.deepEqual(
    { heard, shown, cleared: mobile.calls.at(-1) },
    { heard: [], shown: "highlight", cleared: "off" },
  );
});
