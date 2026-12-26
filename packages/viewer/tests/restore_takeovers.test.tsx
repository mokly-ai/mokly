/**
 * A restore after a usage update of the Mobile frame, while other work takes
 * the inspection over or only tries to: a newer owner keeps the inspection,
 * and a call that rejects before it takes over leaves the restore its end.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { settle } from "./frame_element_page_fixture.js";
import { readyUpdate } from "./usage_update_harness.js";
import {
  follow,
  highlightBoth,
  holdMode,
  twoFrames,
} from "./waiting_highlight_fixture.js";

test("a pick that starts while an instance highlight restores stays active", async (t) => {
  const { host, mobile } = await twoFrames(t, highlightBoth);
  const restored = holdMode(mobile, "highlight");
  host.update(readyUpdate(), "mobile");
  await settle();
  await act(() => host.handle().startPick());
  restored.resolve();
  await settle();
  assert.deepEqual(host.heard, ["start"]);
});

test("Highlight components keeps the inspection that it takes while an instance highlight restores", async (t) => {
  const { desktop, host, mobile } = await twoFrames(t, highlightBoth);
  const restored = holdMode(mobile, "highlight");
  host.update(readyUpdate(), "mobile");
  await settle();
  const { inspection } = host.registry();
  const claim = inspection.claim("workspace");
  await settle();
  restored.resolve();
  await settle();
  assert.equal(inspection.current(claim), true);
  assert.equal(desktop.calls.includes("off"), false);
});

test("Highlight components keeps the inspection when new usage ends the element highlight before it", async (t) => {
  const { host } = await twoFrames(t, (shown) =>
    shown.handle().highlightElements([shown.element, shown.mobileElement]),
  );
  const { inspection } = host.registry();
  const claim = inspection.claim("workspace");
  host.update({ status: "unavailable" }, "mobile");
  await settle();
  assert.equal(inspection.current(claim), true);
  assert.deepEqual(host.heard, []);
});

test("a call that clears the highlight while it restores resolves", async (t) => {
  const { host, mobile } = await twoFrames(t, highlightBoth);
  const restored = holdMode(mobile, "highlight");
  host.update(readyUpdate(), "mobile");
  await settle();
  const outcome = await follow(() => host.handle().highlightInstances([]));
  restored.resolve();
  await settle();
  assert.equal(outcome(), "shown");
  assert.deepEqual(mobile.calls, ["update", "highlight", "off"]);
});

for (const [target, mode, heard] of [
  ["highlight", "highlight", []],
  ["pick", "pick", ["start", { reason: "error" }]],
] as const)
  test(`an instance ${target} whose restore fails ends after a call that rejected before it took over`, async (t) => {
    const { desktop, host, mobile } = await twoFrames(t, (shown) =>
      target === "pick" ? shown.handle().startPick() : highlightBoth(shown),
    );
    const restored = holdMode(mobile, mode);
    host.update(readyUpdate(), "mobile");
    await settle();
    const outcome = await follow(() =>
      host
        .handle()
        .highlightElements([{ ...host.element, path: [9], tag: "p" }]),
    );
    const rejected = outcome();
    desktop.calls.length = 0;
    restored.reject(new FrameError("limit"));
    await settle();
    assert.equal(rejected, "missing-instance");
    assert.equal(desktop.calls.includes("off"), true);
    assert.deepEqual(
      host.heard.filter((event) => event !== "frame"),
      heard,
    );
  });
