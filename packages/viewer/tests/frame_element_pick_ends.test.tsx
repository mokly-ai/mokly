import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** A desktop mount that records each element pick request of the viewer. */
function pickRecorder() {
  const framePicks: boolean[] = [];
  const mounted = hostMount();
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
  assert.deepEqual(host.picks, ["start", { reason: "escape" }]);
  host.emit({ type: "pick-end", reason: "escape" });
  await act(flush);
  assert.deepEqual(host.picks, ["start", { reason: "escape" }]);
  assert.deepEqual(framePicks, [true, false]);
});

test("another target cancels an active element pick before the instance pick starts", async (t) => {
  const calls: string[] = [];
  const mounted = hostMount();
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

test("a host that calls cancelPick inside onPickEnd keeps the pick of the other target that ended it", async (t) => {
  const host = await elementHost(t);
  await act(() => host.handle().startPick("element"));
  // The fixture's onPickEnd records each end with `picks.push`.
  const record = host.picks.push.bind(host.picks);
  host.picks.push = (...ends) => {
    if (ends.some((end) => end !== "start")) host.handle().cancelPick();
    return record(...ends);
  };
  await act(() => host.handle().startPick());
  assert.deepEqual(
    [...host.picks],
    ["start", { reason: "cancelled" }, "start"],
  );
});

test("another target cancels a pending element pick, which rejects with disposed, before the instance pick starts, and a click then selects the instance", async (t) => {
  const calls: string[] = [];
  const mounted = hostMount();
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
    element: 1,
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

test("a click inside the host's click listener selects nothing, and a listener that throws leaves the element pick active", async (t) => {
  // The Action's `main` holds a `button`, session id 2.
  const main = fixtureLayers.layers[0]!;
  const button = { ...main, element: 2, tag: "button", parent: 1 };
  const mounted = hostMount({ layers: [main, button], places: [] });
  const host = await elementHost(t, { mounted });
  host.update(undefined, true);
  await act(flush);
  await act(() => host.handle().startPick("element"));
  const click = (element: number) =>
    ({
      type: "click",
      key: host.instance.key,
      boxes: [visibleBox],
      element,
    }) as const;
  // The host's click listener records each click with `clicked.push`. It
  // throws at the first click, and clicks the button inside the second.
  const record = host.clicked.push.bind(host.clicked);
  host.clicked.push = (...events) => {
    const length = record(...events);
    if (length === 1) throw new Error("The host failed.");
    if (length === 2) host.emit(click(2));
    return length;
  };
  assert.throws(() => host.emit(click(1)), { message: "The host failed." });
  assert.deepEqual(host.picks, ["start"]);
  host.emit(click(1));
  await act(flush);
  assert.deepEqual(
    [...host.clicked].map(({ element }) => element?.tag),
    ["main", "main", "button"],
  );
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.errors, []);
});

test("a click inside the click listener of a click without an element selects its element", async (t) => {
  const host = await elementHost(t);
  host.update(undefined, true);
  await act(flush);
  await act(() => host.handle().startPick("element"));
  const click = {
    type: "click",
    key: host.instance.key,
    boxes: [visibleBox],
  } as const;
  // The host answers the first click, which names no element, with a click
  // on the Action's `main`.
  const record = host.clicked.push.bind(host.clicked);
  host.clicked.push = (...events) => {
    const length = record(...events);
    if (length === 1) host.emit({ ...click, element: 1 });
    return length;
  };
  host.emit(click);
  await act(flush);
  assert.deepEqual(
    [...host.clicked].map(({ element }) => element),
    [null, host.element],
  );
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", element: host.element },
  ]);
  assert.deepEqual(host.errors, []);
});

test("a click that ends a host pick in Inspect keeps the reader's selection, and the next click selects", async (t) => {
  const host = await elementHost(t, { tab: "Inspect" });
  const handle = host.handle();
  // The row of the selection, which Inspect's Layers tree marks, after each
  // click.
  const rows: (string | undefined)[] = [];
  const click = async () => {
    host.emit({
      type: "click",
      key: host.instance.key,
      boxes: [visibleBox],
      element: 1,
    });
    await act(flush);
    const row = host.rendered.queryByRole("treeitem", { selected: true });
    rows.push(row?.textContent ?? undefined);
  };
  // The host bridge hears each click before the canvas, and each pick ends
  // in its click: by the selection without a click listener, by the
  // selection after the listener, and by a cancel inside the listener.
  await act(() => handle.startPick());
  await click();
  host.update(undefined, true);
  await act(flush);
  await act(() => handle.startPick("element"));
  await click();
  const record = host.clicked.push.bind(host.clicked);
  host.clicked.push = (...events) => {
    handle.cancelPick();
    return record(...events);
  };
  await act(() => handle.startPick());
  await click();
  await click();
  assert.deepEqual(host.picks, [
    "start",
    { reason: "selected", instance: host.instance },
    "start",
    { reason: "selected", element: host.element },
    "start",
    { reason: "cancelled" },
  ]);
  // Without a pick, the click selects the Action, whose id is `action`.
  assert.deepEqual(rows, [undefined, undefined, undefined, "Action · action"]);
  assert.deepEqual(host.errors, []);
});
