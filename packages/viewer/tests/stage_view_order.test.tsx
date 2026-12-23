import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { FrameMount } from "@mokly/frame";

import {
  DESKTOP,
  HOME,
  HOME_NAMES,
  stageViewer,
} from "./stage_presence_fixture.js";

function pan(mount: FrameMount, deltaX: number): void {
  mount.onEvent!({ type: "canvas-scroll", deltaX, deltaY: 0, deltaMode: 0 });
}

test("a committed reader pan keeps its view when a host sets the view before the report", async (t) => {
  const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
  const initial = { frame: DESKTOP, zoom: 1, x: 857, y: 401, ...HOME_NAMES };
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
    view: { ...host, zoom: 1.6, ...HOME_NAMES },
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
    {
      view: { frame: DESKTOP, zoom: 1, x: 857, y: 401, ...HOME_NAMES },
      reader: true,
    },
  ]);
});

test("a reader pan drops a later anchored host view in the same batch", async (t) => {
  const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
  const count = views.length;
  act(() => {
    pan(mounts[0]!, 40);
    handle.current!.setStageView({ frame: DESKTOP, zoom: 1, x: 100, y: 401 });
  });
  nextFrame();
  assert.deepEqual(views.slice(count), [
    {
      view: { frame: DESKTOP, zoom: 1, x: 897, y: 401, ...HOME_NAMES },
      reader: true,
    },
  ]);
});

test("opposite reader pans in one batch still produce a reader report", async (t) => {
  const { mounts, nextFrame, views } = await stageViewer(t, HOME);
  const count = views.length;
  act(() => {
    pan(mounts[0]!, 40);
    pan(mounts[0]!, -40);
  });
  nextFrame();
  assert.deepEqual(views.slice(count), [
    {
      view: { frame: DESKTOP, zoom: 1, x: 857, y: 401, ...HOME_NAMES },
      reader: true,
    },
  ]);
});

for (const { order, zoom, x } of [
  { order: "reader first", zoom: 1, x: 897 },
  { order: "host first", zoom: 2, x: 877 },
] as const) {
  test(`a reader pan reports in a batch with a zoom-only host command, ${order}`, async (t) => {
    const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
    const count = views.length;
    const host = () =>
      handle.current!.setStageView({
        frame: { ...DESKTOP, screenPath: "absent" },
        zoom: 2,
        x: 100,
        y: 200,
      });
    const reader = () => pan(mounts[0]!, 40);
    act(() => {
      const commands =
        order === "reader first" ? [reader, host] : [host, reader];
      for (const command of commands) command();
    });
    nextFrame();
    assert.deepEqual(views.slice(count), [
      {
        view: { frame: DESKTOP, zoom, x, y: 401, ...HOME_NAMES },
        reader: true,
      },
    ]);
  });
}

test("zooming in at the zoom limit leaves the next host view available", async (t) => {
  const { handle, mounts, nextFrame, views } = await stageViewer(t, HOME);
  act(() => {
    handle.current!.setStageView({
      frame: DESKTOP,
      zoom: 3,
      x: 100.25,
      y: 200,
    });
    handle.current!.setStageView({
      frame: { ...DESKTOP, screenPath: "absent" },
      zoom: 4,
      x: 100,
      y: 200,
    });
  });
  nextFrame();
  assert.equal(views.at(-1)?.view?.zoom, 4);
  const count = views.length;
  const host = { frame: DESKTOP, zoom: 2, x: 100, y: 200 };
  act(() => {
    mounts[0]!.onEvent!({ type: "canvas-key", key: "zoom-in" });
    handle.current!.setStageView(host);
  });
  nextFrame();
  assert.deepEqual(views.slice(count), [
    { view: { ...host, ...HOME_NAMES }, reader: false },
  ]);
});
