/**
 * A frame that leaves during an instance highlight or an instance pick: the
 * highlight clears in every frame without an error, and the pick ends once
 * with `navigation`. A frame outside the inspection, a call that is still
 * pending, and a frame that a usage update replaces keep their own rules.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { InstanceRef } from "../src/host/types.js";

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
const desktopInstance: InstanceRef = {
  screenPath,
  viewport: "desktop",
  colorScheme: "light",
  key,
};
const both = [desktopInstance, { ...desktopInstance, viewport: "mobile" }];

function listingMount() {
  const mount = recordingMount();
  mount.mounted.listInstanceBoundaries = async () => [
    { key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  return mount;
}

async function twoFrames(t: TestContext) {
  const desktop = listingMount();
  const mobile = listingMount();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  return { desktop, host, mobile };
}

for (const [name, next] of [
  ["leaves", 0],
  ["mounts again", 2],
] as const) {
  test(`a highlight clears in every frame without an error when one of its frames ${name}`, async (t) => {
    const { desktop, host } = await twoFrames(t);
    await act(() => host.handle().highlightInstances(both));
    desktop.calls.length = 0;
    host.mountMobile(next);
    await settle();
    // A cleared highlight is not restored after the next update.
    host.update(readyUpdate());
    await settle();
    assert.deepEqual(desktop.calls, ["off", "update"]);
    assert.deepEqual(host.heard, []);
  });

  test(`an instance pick ends once with navigation when one of its frames ${name}`, async (t) => {
    const { desktop, host } = await twoFrames(t);
    await act(() => host.handle().startPick());
    desktop.calls.length = 0;
    host.mountMobile(next);
    await settle();
    assert.deepEqual(desktop.calls, ["off"]);
    assert.deepEqual(host.heard, ["start", { reason: "navigation" }]);
  });
}

test("a highlight stays when a frame outside it leaves", async (t) => {
  const { desktop, host } = await twoFrames(t);
  await act(() => host.handle().highlightInstance(desktopInstance));
  desktop.calls.length = 0;
  host.mountMobile(0);
  await settle();
  assert.deepEqual(desktop.calls, []);
});

test("a new highlight that is still pending shows after a frame of the old one leaves", async (t) => {
  const { desktop, host } = await twoFrames(t);
  await act(() => host.handle().highlightInstances(both));
  const answer = deferred<void>();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    if (mode === "highlight") await answer.promise;
  };
  desktop.calls.length = 0;
  let pending!: Promise<void>;
  await act(async () => {
    pending = host.handle().highlightInstance(desktopInstance);
    await flush();
  });
  host.mountMobile(0);
  await act(flush);
  answer.resolve();
  await act(() => pending);
  assert.deepEqual(desktop.calls, ["highlight"]);
  assert.deepEqual(host.heard, []);
});
