import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { Box, FrameAdapter } from "@mokly/frame";

import { CanvasFrameShownContext } from "../src/shell/canvas_frame_shown.js";
import {
  DESKTOP_FRAME_SIZE,
  type CanvasFrameSize,
} from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { CanvasComparisonContext } from "../src/shell/comparison_canvas_context.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

/** A leaf component's content box: a 160 × 40 button 24px from the top left. */
const BUTTON: Box = { x: 24, y: 24, width: 160, height: 40 };

/** The size that the button's frame takes: its box with the same margins. */
const BUTTON_FRAME: CanvasFrameSize = { width: 208, height: 88 };

/**
 * Whether the canvas shows a frame, hides its cell, or stands under a state
 * of a comparison.
 */
type Place = "covered" | "hidden" | "shown";

/** A comparison whose state covers the canvas. */
const COVERED = {
  covered: true,
  fitKey: (live: string) => live,
  frames: <Frames,>(live: Frames) => live,
};

/** One canvas frame in a live shell whose frames mount through `adapter`. */
function mountFrame(
  adapter: FrameAdapter,
  plan: CanvasFramePlan,
  sizes: [string, CanvasFrameSize][],
  first: Place = "shown",
) {
  const frame = (next: CanvasFramePlan, place: Place) => (
    <CanvasComparisonContext value={place === "covered" ? COVERED : undefined}>
      <CanvasFrameShownContext value={place !== "hidden"}>
        <CanvasLiveFrame
          hasDarkFragments={false}
          onSize={(key, size) => sizes.push([key, size])}
          plan={next}
          size={DESKTOP_FRAME_SIZE}
        />
      </CanvasFrameShownContext>
    </CanvasComparisonContext>
  );
  const view = renderInShell(adapter, plan.entry.path, frame(plan, first));
  return {
    rerender: (next: CanvasFramePlan, place: Place = "shown") =>
      view.rerender(frame(next, place)),
    unmount: () => view.unmount(),
    /** Whether the frame shows nothing because its size is not known. */
    unsized: () => view.container.querySelector("[data-unsized]") !== null,
  };
}

/** An adapter whose first mount is that of `adapter`, and whose later mounts fail. */
function failsAfterFirst({
  adapter,
  calls,
}: ReturnType<typeof fakeAdapter>): FrameAdapter {
  return {
    mount: (element, view) =>
      calls.mounts === 0
        ? adapter.mount(element, view)
        : Promise.reject(new Error("unavailable")),
  };
}

test("a component frame measures its document once after each load and takes the content's size", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light?.kind === "component" && dark?.preview);
  const { adapter, calls } = fakeAdapter(async () => BUTTON);
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, light, sizes);
  try {
    await act(flush);
    assert.deepEqual(calls, { measures: 1, mounts: 1 });
    assert.deepEqual(sizes, [[light.key, BUTTON_FRAME]]);
    // A render that loads no other document measures nothing again.
    frame.rerender({ ...light });
    await act(flush);
    assert.deepEqual(calls, { measures: 1, mounts: 1 });
    // The frame's next document is measured once it loads.
    frame.rerender({ ...light, preview: dark.preview });
    await act(flush);
    assert.deepEqual(calls, { measures: 2, mounts: 2 });
    assert.deepEqual(sizes, [
      [light.key, BUTTON_FRAME],
      [light.key, BUTTON_FRAME],
    ]);
  } finally {
    frame.unmount();
  }
});

test("a component frame keeps the desktop size when its document has no measurement", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  for (const measure of [
    undefined,
    async () => null,
    () => Promise.reject(new Error("limit")),
  ]) {
    const { adapter, calls } = fakeAdapter(measure);
    const sizes: [string, CanvasFrameSize][] = [];
    const frame = mountFrame(adapter, plan, sizes);
    try {
      await act(flush);
    } finally {
      frame.unmount();
    }
    assert.deepEqual(calls, { measures: measure ? 1 : 0, mounts: 1 });
    assert.deepEqual(sizes, [[plan.key, DESKTOP_FRAME_SIZE]]);
  }
});

test("a measurement that ends after the frame loads another document is dropped", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light && dark?.preview);
  const pending: ((box: Box) => void)[] = [];
  const { adapter } = fakeAdapter(
    () => new Promise<Box>((resolve) => pending.push(resolve)),
  );
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, light, sizes);
  try {
    await act(flush);
    frame.rerender({ ...light, preview: dark.preview });
    await act(flush);
    assert.equal(pending.length, 2);
    pending[0]!({ x: 0, y: 0, width: 900, height: 500 });
    pending[1]!(BUTTON);
    await act(flush);
    assert.deepEqual(sizes, [[light.key, BUTTON_FRAME]]);
  } finally {
    frame.unmount();
  }
});

test("a component frame that loads while the canvas hides it is measured once, when it first shows, and shows nothing until then", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  const pending: ((box: Box) => void)[] = [];
  const { adapter, calls } = fakeAdapter(
    () => new Promise<Box>((resolve) => pending.push(resolve)),
  );
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, plan, sizes, "hidden");
  try {
    await act(flush);
    assert.deepEqual(calls, { measures: 0, mounts: 1 });
    frame.rerender(plan);
    assert.equal(calls.measures, 1);
    assert.equal(frame.unsized(), true);
    // A frame that hides again before its answer is measured at its next show.
    frame.rerender(plan, "hidden");
    pending[0]!({ x: 0, y: 0, width: 0, height: 0 });
    await act(flush);
    assert.deepEqual(sizes, []);
    frame.rerender(plan);
    pending[1]!(BUTTON);
    await act(flush);
    assert.deepEqual(sizes, [[plan.key, BUTTON_FRAME]]);
    assert.equal(frame.unsized(), false);
    // Its document has its size, so a later show measures nothing again.
    frame.rerender(plan, "hidden");
    frame.rerender(plan);
    await act(flush);
    assert.deepEqual(calls, { measures: 2, mounts: 1 });
    assert.equal(frame.unsized(), false);
  } finally {
    frame.unmount();
  }
});

test("a component frame that loads under a comparison's state is measured once the canvas shows it again", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  const { adapter, calls } = fakeAdapter(async () => BUTTON);
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, plan, sizes, "covered");
  try {
    await act(flush);
    assert.deepEqual(calls, { measures: 0, mounts: 1 });
    frame.rerender(plan);
    await act(flush);
    assert.deepEqual(calls, { measures: 1, mounts: 1 });
    assert.deepEqual(sizes, [[plan.key, BUTTON_FRAME]]);
  } finally {
    frame.unmount();
  }
});

test("a hidden document that a failed one replaced is not measured and does not hide the failure", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light && dark?.preview);
  const fake = fakeAdapter(async () => BUTTON);
  const { calls } = fake;
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(failsAfterFirst(fake), light, sizes, "hidden");
  try {
    await act(flush);
    const replaced = { ...light, preview: dark.preview };
    frame.rerender(replaced, "hidden");
    await act(flush);
    frame.rerender(replaced);
    assert.equal(frame.unsized(), false);
    await act(flush);
    assert.deepEqual(calls, { measures: 0, mounts: 1 });
    assert.deepEqual(sizes, []);
  } finally {
    frame.unmount();
  }
});

test("a measurement that ends after a failed document replaced its own is dropped", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light && dark?.preview);
  const pending: ((box: Box) => void)[] = [];
  const fake = fakeAdapter(
    () => new Promise<Box>((resolve) => pending.push(resolve)),
  );
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(failsAfterFirst(fake), light, sizes);
  try {
    await act(flush);
    assert.equal(pending.length, 1);
    frame.rerender({ ...light, preview: dark.preview });
    await act(flush);
    pending[0]!(BUTTON);
    await act(flush);
    assert.deepEqual(sizes, []);
  } finally {
    frame.unmount();
  }
});

test("a screen frame keeps its viewport's size and measures nothing", async (t) => {
  registerDom(t);
  const [desktop] = canvasPlans("product/browse/home");
  assert.ok(desktop?.kind === "desktop");
  const { adapter, calls } = fakeAdapter(async () => BUTTON);
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, desktop, sizes);
  try {
    await act(flush);
    assert.deepEqual(calls, { measures: 0, mounts: 1 });
    assert.deepEqual(sizes, []);
  } finally {
    frame.unmount();
  }
});
