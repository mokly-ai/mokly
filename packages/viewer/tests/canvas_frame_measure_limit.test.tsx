/**
 * How long a component frame that loaded while hidden stays out of sight when
 * its adapter does not answer the measurement.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { Box } from "@mokly/frame";

import type { CanvasFrameSize } from "../src/shell/canvas_frame_size.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
} from "./canvas_frame_fixture.js";
import {
  BUTTON,
  BUTTON_FRAME,
  failsAfterFirst,
  mountFrame,
} from "./canvas_frame_measure_fixture.js";
import { flush } from "./data_fakes.js";

test("a frame whose size never comes shows after five seconds at the size that it has, and a later answer sizes it", async (t) => {
  registerDom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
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
    // The limit starts when the frame shows, and starts again at each show.
    act(() => t.mock.timers.tick(5_000));
    frame.rerender(plan);
    act(() => t.mock.timers.tick(4_999));
    frame.rerender(plan, "hidden");
    frame.rerender(plan);
    act(() => t.mock.timers.tick(4_999));
    assert.equal(frame.unsized(), true);
    act(() => t.mock.timers.tick(1));
    assert.equal(frame.unsized(), false);
    assert.deepEqual(sizes, []);
    assert.deepEqual(calls, { measures: 2, mounts: 1 });
    pending[1]!(BUTTON);
    await act(flush);
    assert.deepEqual(sizes, [[plan.key, BUTTON_FRAME]]);
    assert.equal(frame.unsized(), false);
  } finally {
    frame.unmount();
  }
});

test("a frame that showed without its size waits again at its next show", async (t) => {
  registerDom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  const pending: ((box: Box) => void)[] = [];
  const { adapter } = fakeAdapter(
    () => new Promise<Box>((resolve) => pending.push(resolve)),
  );
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, plan, sizes, "hidden");
  try {
    await act(flush);
    frame.rerender(plan);
    act(() => t.mock.timers.tick(5_000));
    assert.equal(frame.unsized(), false);
    frame.rerender(plan, "hidden");
    frame.rerender(plan);
    assert.equal(frame.unsized(), true);
    pending[1]!(BUTTON);
    await act(flush);
    assert.deepEqual(sizes, [[plan.key, BUTTON_FRAME]]);
    assert.equal(frame.unsized(), false);
  } finally {
    frame.unmount();
  }
});

test("a hidden frame, a replaced document, and an unmounted frame leave no wait", async (t) => {
  registerDom(t);
  const [light, dark] = canvasPlans("components/action");
  assert.ok(light && dark?.preview);
  const waits = new Set<unknown>();
  const { clearTimeout: clear, setTimeout: start } = globalThis;
  t.mock.method(globalThis, "setTimeout", (run: () => void, delay?: number) => {
    const timer = start(run, delay);
    if (delay === 5_000) waits.add(timer);
    return timer;
  });
  t.mock.method(globalThis, "clearTimeout", (timer?: NodeJS.Timeout) => {
    waits.delete(timer);
    clear(timer);
  });
  const fake = fakeAdapter(() => new Promise<Box>(() => undefined));
  const frame = mountFrame(failsAfterFirst(fake), light, [], "hidden");
  await act(flush);
  assert.equal(waits.size, 0);
  frame.rerender(light);
  assert.equal(waits.size, 1);
  frame.rerender(light, "hidden");
  assert.equal(waits.size, 0);
  frame.rerender(light);
  assert.equal(waits.size, 1);
  // The next document fails, so no other measurement ends the first one's.
  frame.rerender({ ...light, preview: dark.preview });
  await act(flush);
  assert.equal(waits.size, 0);
  frame.unmount();
  const next = mountFrame(fake.adapter, light, [], "hidden");
  await act(flush);
  next.rerender(light);
  assert.equal(waits.size, 1);
  next.unmount();
  assert.equal(waits.size, 0);
});
