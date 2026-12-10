/**
 * The dimmed frames of an Overlay comparison on the real canvas stage: a
 * press in one version of a compared frame makes that frame active, so its
 * stack stays clear and the stack of every other compared frame dims. A
 * live frame that Overlay hides stays active and dims no compared frame.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, waitFor } from "@testing-library/react";

import { fakeAdapter } from "./canvas_frame_fixture.js";
import {
  ComparedHome,
  homeFrames,
  registerComparisonDom,
  renderComparedHome,
  shownDims,
  shownPanes,
} from "./comparison_canvas_fixture.js";
import { flush } from "./data_fakes.js";

test("a press in one Overlay stack dims the other stack only", async (t) => {
  registerComparisonDom(t);
  const { adapter } = fakeAdapter();
  const view = renderComparedHome(
    adapter,
    <ComparedHome frames={homeFrames(["light", "dark"])} />,
  );
  try {
    const panes = () => shownPanes(view.container);
    await waitFor(() => assert.equal(panes().length, 4));
    assert.deepEqual(shownDims(view.container), [false, false]);
    // A press in the current version of Desktop · Dark, once its document
    // has loaded.
    const current = panes()[3];
    await waitFor(() =>
      assert.equal(current?.contentDocument?.body.textContent, "Version"),
    );
    const pane = current?.contentWindow;
    assert.ok(pane);
    act(() => {
      pane.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerType: "mouse",
        }),
      );
    });
    assert.deepEqual(shownDims(view.container), [true, false]);
  } finally {
    view.unmount();
  }
});

test("an active live frame that Overlay hides dims no compared frame, and the other live frame dims again in Current", async (t) => {
  registerComparisonDom(t);
  const { adapter, mounts } = fakeAdapter();
  const frames = homeFrames(["light", "dark"]);
  const view = renderComparedHome(
    adapter,
    <ComparedHome frames={frames} mode="current" />,
  );
  try {
    await act(flush);
    // A press in the live Desktop · Light frame makes it active.
    act(() => mounts[0]!.onEvent!({ type: "canvas-press" }));
    assert.deepEqual(shownDims(view.container), [false, true]);
    view.rerender(<ComparedHome frames={frames} mode="overlay" />);
    await waitFor(() => assert.equal(shownPanes(view.container).length, 4));
    await act(flush);
    assert.deepEqual(shownDims(view.container), [false, false]);
    view.rerender(<ComparedHome frames={frames} mode="current" />);
    await act(flush);
    assert.deepEqual(shownDims(view.container), [false, true]);
  } finally {
    view.unmount();
  }
});
