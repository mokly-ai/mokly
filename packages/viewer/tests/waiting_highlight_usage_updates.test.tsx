/**
 * A `highlightElements` call that waits for the Desktop frame while the
 * Mobile frame takes new usage: the inspection that shows restores or ends by
 * itself, and the call still shows its highlight.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { FrameError } from "@mokly/frame/internal";

import { fixtureLayers } from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { readyUpdate } from "./usage_update_harness.js";
import {
  highlightBoth,
  holdMode,
  waitingCall,
} from "./waiting_highlight_fixture.js";

test("a waiting element highlight shows after another frame takes new usage, and the instance highlight restores meanwhile", async (t) => {
  const { answer, host, mobile, outcome } = await waitingCall(t, highlightBoth);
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
      highlightBoth,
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
  const { answer, host, mobile, outcome } = await waitingCall(t, highlightBoth);
  const restored = holdMode(mobile, "highlight");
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
  const { answer, host, mobile, outcome } = await waitingCall(t, highlightBoth);
  const restored = holdMode(mobile, "highlight");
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

for (const [name, lists] of [
  ["turns the frame modes off", false],
  ["matches a new list", true],
] as const)
  test(`an element highlight that took over keeps every frame in mode off when another frame takes new usage while it ${name}`, async (t) => {
    const { answer, desktop, host, mobile, outcome } = await waitingCall(
      t,
      highlightBoth,
    );
    const off = holdMode(mobile, "off");
    const measured = deferred<void>();
    answer.resolve();
    await settle();
    if (lists) {
      // The new list makes the match stale, so the call measures again.
      const measure = desktop.mounted.listElementBoundaries.bind(
        desktop.mounted,
      );
      desktop.mounted.listElementBoundaries = async (elements) => {
        await measured.promise;
        return measure(elements);
      };
      desktop.mounted.listElements = async () => structuredClone(fixtureLayers);
      host.emit({ type: "layers" });
      await settle();
      off.resolve();
      await settle();
    }
    host.update(readyUpdate(), "mobile");
    await settle();
    const waiting = outcome();
    off.resolve();
    measured.resolve();
    await settle();
    const modes = [desktop, mobile].map(({ calls }) =>
      calls.filter((call) => call === "off" || call === "highlight"),
    );
    assert.deepEqual(
      { waiting, outcome: outcome(), modes },
      { waiting: "pending", outcome: "shown", modes: [["off"], ["off"]] },
    );
    assert.deepEqual(host.heard, []);
  });
