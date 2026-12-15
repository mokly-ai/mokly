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
