import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { FrameMount } from "@mokly/frame";

import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

function pan(mount: FrameMount, deltaX: number): void {
  mount.onEvent!({ type: "canvas-scroll", deltaX, deltaY: 0, deltaMode: 0 });
}

test("a committed reader pan keeps its view when a host sets the view before the report", async (t) => {
  const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
  const initial = { frame: DESKTOP, zoom: 1, x: 857, y: 401 };
  const count = views.length;
  act(() => pan(mounts[0]!, 40));
  act(() => handle.current!.setStageView(initial));
  assert.equal(views.length, count);
  nextFrame();
  assert.deepEqual(views.slice(count), [
    { view: { ...initial, x: 897 }, reader: true },
  ]);

  act(() => handle.current!.setStageView(initial));
  nextFrame();
  assert.deepEqual(views.at(-1), { view: initial, reader: false });
});

test("a committed reader zoom drops the host views queued behind an earlier host command", async (t) => {
  const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
  const host = { frame: DESKTOP, zoom: 2, x: 100, y: 200 };
  act(() => {
    handle.current!.setStageView(host);
    handle.current!.setStageView({ ...host, zoom: 3 });
    mounts[0]!.onEvent!({ type: "canvas-key", key: "zoom-out" });
  });
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...host, zoom: 1.6 },
    reader: true,
  });
  const count = views.length;
  nextFrame();
  assert.equal(views.length, count);
});

test("opposite reader pans still report reader input when the view returns to its last position", async (t) => {
  const { mounts, nextFrame, views } = await stageViewer(t, HOME);
  const count = views.length;
  act(() => pan(mounts[0]!, 40));
  act(() => pan(mounts[0]!, -40));
  nextFrame();
  assert.deepEqual(views.slice(count), [
    { view: { frame: DESKTOP, zoom: 1, x: 857, y: 401 }, reader: true },
  ]);
});
