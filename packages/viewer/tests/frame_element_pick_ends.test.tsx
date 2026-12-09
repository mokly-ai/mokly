import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { elementHost, visibleBox } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** A desktop mount that records each element pick request of the viewer. */
function pickRecorder() {
  const framePicks: boolean[] = [];
  const mounted = elementMount();
  mounted.pickElements = async (active) => {
    framePicks.push(active);
  };
  return { framePicks, mounted };
}

test("a pick-end from the frame ends the element pick once with escape and stops the frame pick", async (t) => {
  const { framePicks, mounted } = pickRecorder();
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  host.emit({ type: "pick-end", reason: "escape" });
  host.emit({ type: "pick-end", reason: "escape" });
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "escape" }]);
  assert.deepEqual(framePicks, [true, false]);
});

test("another target cancels an active element pick before the instance pick starts", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount();
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  const stopped = deferred<void>();
  const stopEntered = deferred<void>();
  mounted.pickElements = async (active) => {
    calls.push(`pick:${active}`);
    if (!active) {
      stopEntered.resolve();
      await stopped.promise;
    }
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  await act(() => handle.startPick("element"));
  await act(async () => {
    const instancePick = handle.startPick();
    await stopEntered.promise;
    assert.deepEqual(host.picks, ["start", { reason: "cancelled" }]);
    assert.equal(calls.includes("pick"), false);
    stopped.resolve();
    await instancePick;
  });
  assert.deepEqual(host.picks, ["start", { reason: "cancelled" }, "start"]);
  act(() => handle.cancelPick());
});

test("another target cancels a pending element pick, which rejects with disposed, before the instance pick starts, and a click then selects the instance", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount();
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  // The element pick stays pending until the frame answers its pick request.
  const entered = deferred<void>();
  const held = deferred<void>();
  mounted.pickElements = async (active) => {
    calls.push(`pick:${active}`);
    if (!active) return;
    entered.resolve();
    await held.promise;
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  const { elementPick } = await act(async () => {
    const pick = handle.startPick("element");
    pick.catch(() => undefined);
    await entered.promise;
    return { elementPick: pick };
  });
  await act(async () => {
    const instancePick = handle.startPick();
    // The frame answers before the instance pick is awaited, so a pick that
    // the call failed to cancel ends the test at an assertion, not a hang.
    held.resolve();
    await instancePick;
  });
  await assert.rejects(elementPick, { code: "disposed" });
  // The frame stops the element pick before the instance pick's mode; the
  // release of the element pick also clears the frame with "off".
  assert.deepEqual(
    calls.filter((call) => call !== "off"),
    ["pick:true", "pick:false", "pick"],
  );
  assert.deepEqual(host.picks, ["start"]);
  host.emit({
    type: "click",
    key: host.instance.key,
    boxes: [visibleBox],
    element: 0,
  });
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", instance: host.instance },
  ]);
});

test("Escape at the focused element after an element pick starts ends the pick with escape", async (t) => {
  const host = await elementHost(t);
  await act(() => host.handle().startPick("element"));
  const focused = document.activeElement;
  assert.ok(focused);
  fireEvent.keyDown(focused, { key: "Escape" });
  assert.deepEqual(host.picks, ["start", { reason: "escape" }]);
});

test("an element pick start with a missing map rejects with unavailable, sends no pick event, and reports one frame error", async (t) => {
  const host = await elementHost(t, { mapStatus: 404 });
  await act(async () => {
    await assert.rejects(host.handle().startPick("element"), {
      code: "unavailable",
    });
  });
  assert.deepEqual(host.picks, []);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );
});

test("a box limit from an element highlight rejects the call and leaves the element pick active", async (t) => {
  const { framePicks, mounted } = pickRecorder();
  mounted.listElementBoundaries = async () => {
    throw new FrameError("limit");
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  await act(async () => {
    await assert.rejects(host.handle().highlightElements([host.element]), {
      code: "limit",
    });
  });
  await act(flush);
  assert.deepEqual(host.picks, ["start"]);
  assert.deepEqual(framePicks, [true]);
});
