/**
 * The hold of a loading canvas frame, under the canvas selection contract:
 * in every tab, each canvas frame's page takes no input while the frame's
 * mount loads, so a pinch over it zooms the canvas, not the page. A held
 * frame takes no focus, so a Try again moves focus to it once its page
 * takes input, under the recovery focus rule.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter, MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { RetryContent, RetryFocus } from "../src/shell/retry_focus.js";

import { registerDom, renderInShell } from "./canvas_frame_fixture.js";
import { liveFrames } from "./canvas_frame_kinds_fixture.js";
import { flush } from "./data_fakes.js";
import { deferred } from "./frame_inspection_fixture.js";

/** A mount that is ready at once, with no optional method. */
const MOUNTED: MountedFrame = {
  dispose: () => undefined,
  highlight: async () => undefined,
  listInstanceBoundaries: async () => [],
  scrollTo: async () => undefined,
  subscribe: () => () => undefined,
};

/**
 * The frame's hold: whether its document is inert, and whether its box
 * carries the mark that the canvas's gestures read.
 */
function hold(container: HTMLElement): string {
  const frame = container.querySelector("iframe");
  assert.ok(frame);
  return `${frame.hasAttribute("inert") ? "inert" : "live"} ${
    frame.closest("[data-canvas-held]") ? "marked" : "plain"
  }`;
}

test("each canvas frame holds its page while its mount loads, and its page takes input once the mount is ready", async (t) => {
  registerDom(t);
  for (const { kind, path, node } of liveFrames()) {
    const mount = deferred<MountedFrame>();
    const adapter: FrameAdapter = { mount: () => mount.promise };
    const frame = renderInShell(adapter, path, node);
    try {
      await act(flush);
      assert.equal(hold(frame.container), "inert marked", kind);
      act(() => mount.resolve(MOUNTED));
      await act(flush);
      assert.equal(hold(frame.container), "live plain", kind);
    } finally {
      frame.unmount();
    }
  }
});

/** Whether the frame's `<iframe>` holds the document's focus. */
function frameFocused(container: HTMLElement): boolean {
  const frame = container.querySelector("iframe");
  assert.ok(frame);
  return frame.ownerDocument.activeElement === frame;
}

test("each canvas frame claims the stage's Try again while it loads, and takes focus once its page takes input", async (t) => {
  registerDom(t);
  for (const { kind, path, node } of liveFrames()) {
    const mount = deferred<MountedFrame>();
    const adapter: FrameAdapter = { mount: () => mount.promise };
    // The stage's Try again was pressed, and its status has left.
    const recovery = new RetryFocus();
    recovery.retry(() => undefined)();
    const frame = renderInShell(
      adapter,
      path,
      <RetryContent.Provider value={recovery}>{node}</RetryContent.Provider>,
    );
    try {
      await act(flush);
      assert.equal(frameFocused(frame.container), false, kind);
      act(() => mount.resolve(MOUNTED));
      await act(flush);
      assert.equal(frameFocused(frame.container), true, kind);
    } finally {
      frame.unmount();
    }
  }
});

test("each canvas frame's own Try again takes focus once the frame's page takes input", async (t) => {
  registerDom(t);
  for (const { kind, path, node } of liveFrames()) {
    const retried = deferred<MountedFrame>();
    let mounts = 0;
    const adapter: FrameAdapter = {
      mount: () =>
        ++mounts === 1
          ? Promise.reject(new FrameError("unavailable"))
          : retried.promise,
    };
    const frame = renderInShell(adapter, path, node);
    try {
      await act(flush);
      const retry = [...frame.container.querySelectorAll("button")].find(
        (button) => button.textContent === "Try again",
      );
      assert.ok(retry, kind);
      act(() => retry.click());
      await act(flush);
      assert.equal(frameFocused(frame.container), false, kind);
      act(() => retried.resolve(MOUNTED));
      await act(flush);
      assert.equal(frameFocused(frame.container), true, kind);
    } finally {
      frame.unmount();
    }
  }
});
