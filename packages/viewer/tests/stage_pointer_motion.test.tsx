import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

test("a still pointer follows the canvas under it and a scroll report keeps that position", async (t) => {
  const { canvas, mounts, nextFrame, pointers } = await stageViewer(t, HOME);
  const stage = canvas.querySelector(".mbk-canvas-stage");
  const frame = canvas.querySelector('iframe[data-workspace-frame="desktop"]');
  const mount = mounts.find(({ url }) =>
    url.pathname.endsWith(".desktop.html"),
  );
  assert.ok(stage && frame && mount?.onEvent);
  t.mock.method(
    stage,
    "getBoundingClientRect",
    () => new DOMRect(0, 0, 1800, 1100),
  );
  let left = 43;
  t.mock.method(
    frame,
    "getBoundingClientRect",
    () => new DOMRect(left, 149, 1280, 800),
  );
  const send = (x: number | null, y: number | null, scrollY: number) =>
    mount.onEvent!({ type: "canvas-pointer", x, y, scrollX: 11, scrollY });
  const pan = (deltaX: number) => {
    left -= deltaX;
    act(() =>
      mount.onEvent!({
        type: "canvas-scroll",
        deltaX,
        deltaY: 0,
        deltaMode: 0,
      }),
    );
  };
  fireEvent.pointerOver(frame, {
    pointerType: "mouse",
    clientX: 73,
    clientY: 189,
  });
  send(41, 54, 14);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 41,
    y: 54,
    dx: 0,
    dy: 0,
  });

  pan(40);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 81,
    y: 54,
    dx: 0,
    dy: 0,
  });
  send(41, 94, 54);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 81,
    y: 94,
    dx: 0,
    dy: 0,
  });

  send(1286, 94, 54);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 1286,
    y: 94,
    dx: 0,
    dy: 0,
  });
  pan(40);
  send(null, null, 54);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 1291,
    y: 94,
    dx: 35,
    dy: 0,
  });
});

test("a pointer that a frame still reports past its edge becomes a gap offset, and an exact point again over the frame", async (t) => {
  const { canvas, mounts, nextFrame, pointers } = await stageViewer(t, HOME);
  const stage = canvas.querySelector(".mbk-canvas-stage");
  const frame = canvas.querySelector('iframe[data-workspace-frame="desktop"]');
  const mount = mounts.find(({ url }) =>
    url.pathname.endsWith(".desktop.html"),
  );
  assert.ok(stage && frame && mount?.onEvent);
  t.mock.method(
    stage,
    "getBoundingClientRect",
    () => new DOMRect(0, 0, 1800, 1100),
  );
  let iframeWidth = 1280;
  t.mock.method(
    frame,
    "getBoundingClientRect",
    () => new DOMRect(43, 149, iframeWidth, 800),
  );
  const report = (x: number, y: number) => {
    mount.onEvent!({
      type: "canvas-pointer",
      x,
      y,
      scrollX: 11,
      scrollY: 26,
    });
    nextFrame();
    return pointers.at(-1);
  };
  fireEvent.pointerOver(frame, {
    pointerType: "mouse",
    clientX: 73,
    clientY: 189,
  });
  assert.deepEqual(report(41, 66), {
    frame: DESKTOP,
    x: 41,
    y: 66,
    dx: 0,
    dy: 0,
  });

  // The host hears no pointer event while a control of the page holds the
  // drag. The frame is 1280 wide, so its right edge is at document x 1291.
  assert.deepEqual(report(1299, 66), {
    frame: DESKTOP,
    x: 1291,
    y: 66,
    dx: 8,
    dy: 0,
  });

  assert.deepEqual(report(1286, 66), {
    frame: DESKTOP,
    x: 1286,
    y: 66,
    dx: 0,
    dy: 0,
  });

  // The iframe of a frame whose size holds a fraction of a pixel is wider than
  // the frame, whose box clips the rest.
  const clip = frame.closest<HTMLElement>(".mbk-canvas-frame-clip");
  assert.ok(clip);
  clip.style.overflow = "hidden";
  t.mock.method(
    clip,
    "getBoundingClientRect",
    () => new DOMRect(43, 149, 1280, 800),
  );
  t.mock.getter(clip, "clientWidth", () => 1280);
  t.mock.getter(clip, "clientHeight", () => 800);
  iframeWidth = 1281;
  assert.deepEqual(report(1291.5, 66), {
    frame: DESKTOP,
    x: 1291,
    y: 66,
    dx: 0.5,
    dy: 0,
  });
});
