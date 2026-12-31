/**
 * The picture of a canvas frame's earlier page, under `frame_elements.ts`:
 * only a switch to another
 * screen's page keeps the old element as a picture. A load of the shown
 * screen, such as a publication that reloads the page in a new element,
 * keeps none. A new element for the destination of a switch keeps the
 * picture of the switch. The picture goes two animation frames after the new page is
 * ready, at once when the new page fails or the canvas leaves the frame out,
 * and a page that did not paint, or that painted only while the canvas left
 * the frame out, never becomes the picture.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";

import { useFrameElements } from "../src/shell/frame_elements.js";
import { useLivePaint } from "../src/shell/frame_paint.js";
import type { ShellFrameStatus } from "../src/shell/frame_session_usage.js";
import {
  newFrameElement,
  startPageLoad,
} from "../src/shell/frame_standby_record.js";

import { unregisterDom } from "./dom_teardown.js";

/**
 * What a test gives a frame: `generation` names its element, and a new one
 * loads the page again in a new element, as a new document key does.
 */
interface FramePictureInput {
  away: boolean;
  generation: number;
  page: string | undefined;
  /** The live document of the frame, if it runs live. */
  screen?: string | undefined;
  src: string;
  status: ShellFrameStatus;
}

const REGISTRY = {};

/** The elements of a frame and the live element's paint, for one input. */
function usePicture(input: FramePictureInput) {
  const elements = useFrameElements({
    away: input.away,
    source: input.src,
    wanted: input.src,
    documentKey: `key-${input.generation}`,
    owner: REGISTRY,
    page: input.page,
    refused: false,
    target: undefined,
    family: undefined,
    screen: input.screen,
  });
  useLivePaint(elements.live, input.status, elements.changed);
  // As the stage frame does, the live element opens with its source.
  elements.live.src = input.src;
  return elements.picture;
}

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
  const hook = renderHook((input: FramePictureInput) => usePicture(input), {
    initialProps: initial,
    wrapper: ({ children }: { children: ReactNode }) => (
      <StrictMode>{children}</StrictMode>
    ),
  });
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

test("a change between the live and the static document of the shown screen keeps the painted page as the picture", (t) => {
  const frame = paintedHome(t);
  frame.set({ screen: "live /home.html", status: "loading" });
  assert.equal(frame.picture(), 0);
  frame.set({ status: "ready" });
  frame.frame();
  frame.frame();
  assert.equal(frame.picture(), undefined);
  frame.set({ screen: undefined, status: "loading" });
  assert.equal(frame.picture(), 1);
});

test("a load of the same screen in a new element keeps no picture", (t) => {
  const frame = paintedHome(t);
  frame.set({ generation: 1, status: "loading" });
  assert.equal(frame.picture(), undefined);
});

test("a new element for the same destination during a switch keeps the picture until the destination paints", (t) => {
  const frame = paintedHome(t);
  frame.set({
    generation: 1,
    page: "details",
    src: "/details.html",
    status: "loading",
  });
  assert.equal(frame.picture(), 0);
  // A new document key of Details loads it again in a new element.
  frame.set({ generation: 2 });
  assert.equal(frame.picture(), 0);
  frame.set({ status: "ready" });
  frame.frame();
  assert.equal(frame.picture(), 0);
  frame.frame();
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

const DETAILS: Partial<FramePictureInput> = {
  generation: 1,
  page: "details",
  src: "/details.html",
  status: "loading",
};

test("a page that painted only while the canvas left its frame out is no picture of a switch that shows the frame", (t) => {
  const frame = renderPicture(t, { ...HOME, away: true });
  frame.set({ status: "ready" });
  frame.frame();
  frame.frame();
  frame.set({ ...DETAILS, away: false });
  assert.equal(frame.picture(), undefined);
});

test("a page that the canvas showed and then hid is the picture of a switch that shows the frame", (t) => {
  const frame = paintedHome(t);
  frame.set({ away: true });
  frame.set({ ...DETAILS, away: false });
  assert.equal(frame.picture(), 0);
});

test("a page that painted while its frame was hidden is the picture of the next switch once the canvas showed it", (t) => {
  const frame = renderPicture(t, { ...HOME, away: true });
  frame.set({ status: "ready" });
  frame.frame();
  frame.frame();
  frame.set({ away: false });
  frame.set(DETAILS);
  assert.equal(frame.picture(), 0);
});

test("a page whose paint joins the render of the next switch stays under the earlier picture", (t) => {
  const frame = paintedHome(t);
  frame.set(DETAILS);
  frame.set({ status: "ready" });
  frame.frame();
  act(() => {
    frame.frame();
    frame.set({
      generation: 2,
      page: "third",
      src: "/third.html",
      status: "loading",
    });
  });
  assert.equal(frame.picture(), 0);
});

test("a seen page stays seen after mounts that keep its document, also when one replaces another, and not after a new document", () => {
  const element = { contentDocument: {} } as unknown as HTMLIFrameElement;
  const record = newFrameElement(0, "home");
  record.seen = true;
  startPageLoad(record, element);
  const endSecond = startPageLoad(record, element);
  assert.equal(record.seen, false, "while the mounts load");
  endSecond();
  assert.equal(record.seen, true, "the same document");

  startPageLoad(record, element);
  const endLast = startPageLoad(record, element);
  Object.assign(element, { contentDocument: {} });
  endLast();
  assert.equal(record.seen, false, "a new document");
});
