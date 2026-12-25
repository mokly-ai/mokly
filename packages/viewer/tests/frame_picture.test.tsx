/**
 * The picture of a canvas frame's earlier page: only a switch to another
 * screen's page keeps the old element as a picture. A load of the same
 * screen, such as a publication that reloads the page in a new element,
 * keeps none. The picture goes two animation frames after the new page is
 * ready, at once when the new page fails or the canvas leaves the frame out,
 * and a page that did not paint never becomes the picture.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";

import {
  useFramePicture,
  type FramePictureInput,
} from "../src/shell/frame_picture.js";

import { unregisterDom } from "./dom_teardown.js";

/** The hook in StrictMode, with animation frames that the test runs. */
function renderPicture(t: TestContext, initial: FramePictureInput) {
  GlobalRegistrator.register({ url: "https://viewer.test/" });
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  t.mock.method(
    window,
    "requestAnimationFrame",
    (run: FrameRequestCallback) => {
      frames.set((next += 1), run);
      return next;
    },
  );
  t.mock.method(window, "cancelAnimationFrame", (id: number) =>
    frames.delete(id),
  );
  const hook = renderHook(
    (input: FramePictureInput) => useFramePicture(input),
    {
      initialProps: initial,
      wrapper: ({ children }: { children: ReactNode }) => (
        <StrictMode>{children}</StrictMode>
      ),
    },
  );
  t.after(async () => {
    cleanup();
    await unregisterDom();
  });
  let input = initial;
  return {
    picture: () => hook.result.current?.generation,
    set: (change: Partial<FramePictureInput>) =>
      act(() => hook.rerender((input = { ...input, ...change }))),
    /** Run the animation frames that wait. */
    frame: () =>
      act(() => {
        const due = [...frames.values()];
        frames.clear();
        for (const run of due) run(0);
      }),
  };
}

const HOME: FramePictureInput = {
  away: false,
  generation: 0,
  page: "home",
  sandbox: undefined,
  src: "/home.html",
  status: "loading",
};

/** A frame whose page of Home is ready and painted. */
function paintedHome(t: TestContext) {
  const frame = renderPicture(t, HOME);
  frame.set({ status: "ready" });
  frame.frame();
  frame.frame();
  return frame;
}

test("a switch to another screen keeps the painted page as the picture until the new page is ready and two frames pass", (t) => {
  const frame = paintedHome(t);
  frame.set({
    generation: 1,
    page: "details",
    src: "/details.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 0);
  frame.set({ status: "ready" });
  frame.frame();
  assert.equal(frame.picture(), 0);
  frame.frame();
  assert.equal(frame.picture(), undefined);
});

test("a load of the same screen in a new element keeps no picture", (t) => {
  const frame = paintedHome(t);
  frame.set({ generation: 1, status: "loading" });
  assert.equal(frame.picture(), undefined);
});

test("a second switch keeps the last painted page, not the page that still loads", (t) => {
  const frame = paintedHome(t);
  frame.set({
    generation: 1,
    page: "details",
    src: "/details.html",
    status: "loading",
  });
  // Ready, but not painted before the next switch.
  frame.set({ status: "ready" });
  frame.set({
    generation: 2,
    page: "empty",
    src: "/empty.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 0);
  frame.set({ status: "ready" });
  frame.frame();
  frame.frame();
  frame.set({
    generation: 3,
    page: "home",
    src: "/home.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 2);
});

test("a new page that fails drops the picture at once", (t) => {
  const frame = paintedHome(t);
  frame.set({
    generation: 1,
    page: "details",
    src: "/details.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 0);
  frame.set({ status: "error" });
  assert.equal(frame.picture(), undefined);
});

test("a frame that the canvas leaves out drops the picture at once", (t) => {
  const frame = paintedHome(t);
  frame.set({
    generation: 1,
    page: "details",
    src: "/details.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 0);
  frame.set({ away: true });
  assert.equal(frame.picture(), undefined);
});
