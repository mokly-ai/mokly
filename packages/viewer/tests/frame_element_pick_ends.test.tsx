import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";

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
