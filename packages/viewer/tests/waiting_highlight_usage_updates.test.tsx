/**
 * A `highlightElements` call that waits for the Desktop frame while the
 * Mobile frame takes new usage: the inspection that shows restores or ends by
 * itself, and the call still shows its highlight.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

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

type Host = Awaited<ReturnType<typeof usageUpdateHost>>;

function listingMount() {
  const mount = recordingMount();
  mount.mounted.listInstanceBoundaries = async () => [
    { key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  return mount;
}

/** Two frames that show `before`, and a call that waits for the Desktop frame. */
async function waitingCall(
  t: TestContext,
  before: (host: Host) => Promise<void>,
) {
  const desktop = listingMount();
  const mobile = listingMount();
  const host = await usageUpdateHost(t, desktop.mounted, { mobile });
  await act(() => before(host));
  await settle();
  const answer = deferred<void>();
  const list = desktop.mounted.listElementBoundaries.bind(desktop.mounted);
  desktop.mounted.listElementBoundaries = async (elements) => {
    await answer.promise;
    return list(elements);
  };
  desktop.calls.length = 0;
  mobile.calls.length = 0;
  let outcome = "pending";
  await act(async () => {
    void host
      .handle()
      .highlightElements([host.element])
      .then(
        () => (outcome = "shown"),
        (error: { code: string }) => (outcome = error.code),
      );
    await flush();
  });
  assert.equal(outcome, "pending");
  return { answer, desktop, host, mobile, outcome: () => outcome };
}

const highlight = (host: Host) => host.handle().highlightInstances(both);

test("a waiting element highlight shows after another frame takes new usage, and the instance highlight restores meanwhile", async (t) => {
  const { answer, host, mobile, outcome } = await waitingCall(t, highlight);
  host.update(readyUpdate(), "mobile");
  await settle();
  const waiting = { calls: [...mobile.calls], outcome: outcome() };
  answer.resolve();
  await settle();
  assert.deepEqual(
    { waiting, outcome: outcome() },
    {
      waiting: { calls: ["update", "highlight"], outcome: "pending" },
      outcome: "shown",
    },
  );
  assert.deepEqual(host.heard, []);
});

test("a waiting element highlight shows after another frame of the element highlight before it takes new usage", async (t) => {
  const { answer, host, outcome } = await waitingCall(t, (shown) =>
    shown.handle().highlightElements([shown.element, shown.mobileElement]),
  );
  host.update(readyUpdate(), "mobile");
  await settle();
  answer.resolve();
  await settle();
  assert.equal(outcome(), "shown");
  assert.deepEqual(host.heard, []);
});

for (const [name, rejects] of [
  ["is not ready", false],
  ["is rejected by the frame", true],
] as const)
  test(`a waiting element highlight shows after new usage of another frame that ${name} ends the instance highlight, whose frames get mode off at once`, async (t) => {
    const { answer, desktop, host, mobile, outcome } = await waitingCall(
      t,
      highlight,
    );
    if (rejects)
      mobile.mounted.updateUsage = () =>
        Promise.reject(new FrameError("unavailable"));
    host.update(rejects ? readyUpdate() : { status: "unavailable" }, "mobile");
    await settle();
    const modes = desktop.calls.filter((call) => call !== "list");
    const waiting = { modes, outcome: outcome() };
    answer.resolve();
    await settle();
    assert.deepEqual(
      { waiting, outcome: outcome() },
      { waiting: { modes: ["off"], outcome: "pending" }, outcome: "shown" },
    );
  });

test("a second usage update during a restore keeps the instance highlight and the waiting element highlight", async (t) => {
  const { answer, host, mobile, outcome } = await waitingCall(t, highlight);
  const restored = deferred<void>();
  mobile.mounted.highlight = async (_keys, mode) => {
    mobile.record(mode);
    if (mode === "highlight") await restored.promise;
  };
  host.update(readyUpdate(), "mobile");
  await settle();
  host.update(readyUpdate(), "mobile");
  await settle();
  restored.resolve();
  await settle();
  const calls = [...mobile.calls];
  answer.resolve();
  await settle();
  assert.deepEqual(
    { calls, outcome: outcome() },
    {
      calls: ["update", "highlight", "update", "highlight"],
      outcome: "shown",
    },
  );
});

test("a restore that still runs when a waiting element highlight takes over leaves the new highlight alone", async (t) => {
  const { answer, host, mobile, outcome } = await waitingCall(t, highlight);
  const restored = deferred<void>();
  mobile.mounted.highlight = async (_keys, mode) => {
    mobile.record(mode);
    if (mode === "highlight") await restored.promise;
  };
  host.update(readyUpdate(), "mobile");
  await settle();
  answer.resolve();
  await settle();
  const shown = outcome();
  const { active } = host.registry().inspection.getSnapshot();
  const calls = [...mobile.calls];
  restored.resolve();
  await settle();
  assert.deepEqual(
    { shown, calls },
    { shown: "shown", calls: ["update", "highlight", "off"] },
  );
  assert.ok(active);
  assert.equal(host.registry().inspection.current(active), true);
  assert.deepEqual(mobile.calls, calls);
  assert.deepEqual(host.heard, []);
});

for (const [name, next, waits, ends] of [
  ["restores", readyUpdate, [], [{ reason: "cancelled" }]],
  [
    "ends with evidence",
    () => ({ status: "unavailable" }) as const,
    [{ reason: "evidence" }],
    [{ reason: "evidence" }],
  ],
] as const)
  for (const target of ["instance", "element"] as const)
    test(`a waiting element highlight shows after new usage of another frame, and the ${target} pick ${name}`, async (t) => {
      const { answer, host, outcome } = await waitingCall(t, (shown) =>
        shown.handle().startPick(target),
      );
      host.update(next(), "mobile");
      await settle();
      const waiting = { heard: [...host.heard], outcome: outcome() };
      answer.resolve();
      await settle();
      assert.deepEqual(
        { waiting, heard: host.heard, outcome: outcome() },
        {
          waiting: { heard: ["start", ...waits], outcome: "pending" },
          heard: ["start", ...ends],
          outcome: "shown",
        },
      );
    });

test("a pick that starts while an instance highlight restores stays active", async (t) => {
  const mobile = listingMount();
  const host = await usageUpdateHost(t, listingMount().mounted, { mobile });
  await act(() => highlight(host));
  const restored = deferred<void>();
  mobile.mounted.highlight = async (_keys, mode) => {
    if (mode === "highlight") await restored.promise;
  };
  host.update(readyUpdate(), "mobile");
  await settle();
  await act(() => host.handle().startPick());
  restored.resolve();
  await settle();
  assert.deepEqual(host.heard, ["start"]);
});
