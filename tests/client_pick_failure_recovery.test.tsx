/** An instance pick over the real event runtime of the frame, whose list fails once. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { runtimeFixture } from "../packages/frame/tests/probe_runtime_fixture.js";
import { entryInstanceKey } from "../packages/viewer/tests/expected_keys.js";
import { settle } from "../packages/viewer/tests/frame_element_page_fixture.js";
import { deferred } from "../packages/viewer/tests/frame_inspection_fixture.js";
import {
  recordingMount,
  usageUpdateHost,
} from "../packages/viewer/tests/usage_update_harness.js";

test("a pick selects after a waiting list replaces a failed one", async (t) => {
  const key = entryInstanceKey("action");
  const { mounted } = recordingMount();
  const host = await usageUpdateHost(t, mounted);
  const frame = runtimeFixture(
    t,
    () => ({
      screenPath: "details",
      target: { kind: "self" },
      activation: "primary",
    }),
    { ranges: [[key, null]], links: [] },
    host.emit,
  );
  const { doc, events, runtime, win } = frame;
  doc.body.innerHTML =
    `<!--mokly-instance:start id="r-0" instance="${key}"-->` +
    '<a>Action</a><!--mokly-instance:end id="r-0"-->';
  const link = doc.querySelector("a")!;
  let boxes = 1;
  link.getClientRects = () => {
    const rects = Array.from(
      { length: boxes },
      (_, index) => new win.DOMRect(25 + index * 4, 25, 2, 2),
    );
    return Object.assign(rects, {
      item: (index: number) => rects[index] ?? null,
    });
  };
  runtime.__subscribe(["click", "navigation"]);
  const reply = deferred<void>();
  const lists: string[] = [];
  mounted.highlight = async (keys, mode) => runtime.__highlight(keys, mode);
  mounted.listInstanceBoundaries = async () => {
    try {
      const boundaries = runtime.__list();
      lists.push("ready");
      return boundaries;
    } catch {
      lists.push("limit");
      await reply.promise;
      throw new FrameError("limit");
    }
  };
  await act(() => host.handle().startPick());
  await settle();
  lists.length = 0;

  const resize = () =>
    act(() => void window.dispatchEvent(new Event("resize")));
  boxes = 65;
  resize();
  await settle();
  resize();
  boxes = 1;
  await act(async () => reply.resolve());
  await settle();
  assert.deepEqual(lists, ["limit", "ready"]);

  await act(async () => {
    frame.point("click", 25, link);
  });
  assert.deepEqual(
    events.map(({ type }) => type),
    ["click"],
  );
  assert.deepEqual(
    host.picks.map((pick) => (pick === "start" ? pick : pick.reason)),
    ["start", "selected"],
  );
  assert.deepEqual(host.errors, []);
});
