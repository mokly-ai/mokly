import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import { CanvasFrameShownContext } from "../src/shell/canvas_frame_shown.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";

import {
  ActiveCanvas,
  dims,
  frames,
  twoPlans,
} from "./canvas_active_frame_fixture.js";
import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

test("the other frames dim only while the active frame shows on the canvas", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts } = fakeAdapter();
  // The section keeps a hidden frame mounted, and tells it that it does not
  // show.
  const node = (secondShown: boolean) => (
    <ActiveCanvas>
      {frames([plans[0]])}
      <CanvasFrameShownContext value={secondShown}>
        {frames([plans[1]])}
      </CanvasFrameShownContext>
    </ActiveCanvas>
  );
  const view = renderInShell(adapter, plans[0].entry.path, node(true));
  try {
    await act(flush);
    act(() => mounts[1]!.onEvent!({ type: "canvas-press" }));
    assert.deepEqual(dims(view.container), [true, false]);
    // The Frames filter hides the active frame, which stays active, so the
    // frame that shows does not dim.
    view.rerender(node(false));
    await act(flush);
    assert.deepEqual(dims(view.container), [false, false]);
    view.rerender(node(true));
    await act(flush);
    assert.deepEqual(dims(view.container), [true, false]);
  } finally {
    view.unmount();
  }
});

test("the frames that share the active key, as both versions of a compared frame do, stay clear", async (t) => {
  registerDom(t);
  const [first, second, third] = canvasPlans("product/browse/home");
  assert.ok(first && second && third);
  // The second frame shares the first frame's key, as Side by side's panes
  // share the key of their compared frame.
  const plans = [first, { ...second, key: first.key }, third];
  const { adapter, mounts } = fakeAdapter();
  const view = renderInShell(
    adapter,
    first.entry.path,
    <ActiveCanvas>
      {plans.map((plan, index) => (
        <CanvasLiveFrame
          hasDarkFragments={false}
          key={index}
          plan={plan}
          size={DESKTOP_FRAME_SIZE}
        />
      ))}
    </ActiveCanvas>,
  );
  try {
    await act(flush);
    act(() => mounts[1]!.onEvent!({ type: "canvas-press" }));
    assert.deepEqual(dims(view.container), [false, false, true]);
  } finally {
    view.unmount();
  }
});
