/**
 * The hold of a loading canvas frame, under the canvas selection contract:
 * in every tab, each canvas frame's page takes no input until the frame's
 * mount is ready, so a pinch over it zooms the canvas, not the page.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { FrameAdapter, MountedFrame } from "@mokly/frame";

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
