/**
 * A frame that leaves during an instance highlight or an instance pick: the
 * highlight clears in every frame without an error, and the pick ends once
 * with `navigation`. A frame outside the inspection changes nothing, and a
 * newer owner and a host call that still waits go on.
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
const both: InstanceRef[] = [
  desktopInstance,
  { ...desktopInstance, viewport: "mobile" },
];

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

test("an instance pick ends once with navigation when one of its frames leaves during a restore", async (t) => {
  const { desktop, host } = await twoFrames(t);
  await act(() => host.handle().startPick());
  const answer = deferred<void>();
  desktop.mounted.highlight = async (_keys, mode) => {
    if (mode === "pick") await answer.promise;
  };
  host.update(readyUpdate());
  await act(flush);
  host.mountMobile(0);
  answer.resolve();
  await settle();
  assert.deepEqual(host.heard, ["start", { reason: "navigation" }]);
});

test("a highlight clears and gives every frame mode off when one of its frames leaves during a restore", async (t) => {
  const { desktop, host } = await twoFrames(t);
  await act(() => host.handle().highlightInstances(both));
  const answer = deferred<void>();
  desktop.mounted.highlight = async (_keys, mode) => {
    desktop.record(mode);
    if (mode === "highlight") await answer.promise;
  };
  desktop.calls.length = 0;
  host.update(readyUpdate());
  await act(flush);
  const restoring = [...desktop.calls];
  host.mountMobile(0);
  await act(flush);
  const left = [...desktop.calls];
  answer.resolve();
  await settle();
  assert.deepEqual(
    { restoring, left },
    {
      restoring: ["update", "highlight"],
      left: ["update", "highlight", "off"],
    },
  );
  assert.deepEqual(desktop.calls, left);
  assert.equal(host.registry().inspection.getSnapshot().active, undefined);
  assert.deepEqual(host.heard, []);
});

test("a newer owner keeps its claim and its measurements when a frame of the highlight before it leaves", async (t) => {
  const { desktop, host } = await twoFrames(t);
  await act(() => host.handle().highlightInstances(both));
  const registry = host.registry();
  const { geometry, inspection } = registry;
  const [session] = registry.values();
  const measured = () => geometry.snapshot(session!).result?.kind;
  assert.equal(measured(), "ready");
  const claim = inspection.claim("workspace");
  desktop.calls.length = 0;
  const answer = deferred<void>();
  desktop.mounted.listInstanceBoundaries = async () => {
    await answer.promise;
    return [];
  };
  host.mountMobile(0);
  await settle();
  assert.equal(inspection.current(claim), true);
  assert.equal(measured(), "ready");
  assert.deepEqual(desktop.calls, []);
  answer.resolve();
  await settle();
});

test("a highlight call that still measures rejects with disposed when one of its frames leaves", async (t) => {
  const { desktop, host } = await twoFrames(t);
  const { mounted } = desktop;
  const list = mounted.listInstanceBoundaries.bind(mounted);
  const answer = deferred<void>();
  mounted.listInstanceBoundaries = async () => {
    await answer.promise;
    return list();
  };
  let outcome = "pending";
  await act(async () => {
    void host
      .handle()
      .highlightInstances(both)
      .then(
        () => (outcome = "shown"),
        (error: { code: string }) => (outcome = error.code),
      );
    await flush();
  });
  await settle();
  const measuring = outcome;
  host.mountMobile(0);
  await settle();
  const left = outcome;
  answer.resolve();
  await settle();
  assert.deepEqual([measuring, left], ["pending", "disposed"]);
  assert.equal(desktop.calls.at(-1), "off");
  assert.deepEqual(host.heard, []);
});

for (const [target, before, after] of [
  ["highlight", [], []],
  ["pick", ["start"], ["start", { reason: "navigation" }]],
] as const)
  test(`an element highlight that is still pending shows after a frame of the instance ${target} leaves`, async (t) => {
    const { desktop, host } = await twoFrames(t);
    await act(() =>
      target === "pick"
        ? host.handle().startPick()
        : host.handle().highlightInstances(both),
    );
    const answer = deferred<void>();
    const { mounted } = desktop;
    const list = mounted.listElementBoundaries.bind(mounted);
    mounted.listElementBoundaries = async (elements) => {
      await answer.promise;
      return list(elements);
    };
    desktop.calls.length = 0;
    let pending!: Promise<void>;
    await act(async () => {
      pending = host.handle().highlightElements([host.element]);
      await flush();
    });
    const state = () => ({
      cleared: desktop.calls.includes("off"),
      heard: [...host.heard],
    });
    const waiting = state();
    host.mountMobile(0);
    await act(flush);
    const left = state();
    answer.resolve();
    await act(() => pending);
    // The old inspection ends at once, also in the frame that stays.
    assert.deepEqual(
      { waiting, left },
      {
        waiting: { cleared: false, heard: before },
        left: { cleared: true, heard: after },
      },
    );
    assert.deepEqual(host.heard, after);
  });
