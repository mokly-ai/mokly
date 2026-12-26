/**
 * A canvas frame of a screen with no view at its viewport keeps its cell and
 * shows the unavailable note, also after a switch from a screen that has a
 * view there.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
import type { CanvasFrameSize } from "../src/shell/canvas_frame_size.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
} from "./canvas_frame_fixture.js";
import { mountFrame } from "./canvas_frame_measure_fixture.js";
import { flush } from "./data_fakes.js";

const UNAVAILABLE = "This preview is unavailable.";

test("a screen frame with no view shows the unavailable note, also after a switch from a frame with a view", async (t) => {
  registerDom(t);
  const mobile = canvasPlans("product/browse/home").find(
    (plan) => plan.kind === "mobile",
  );
  assert.ok(mobile?.view);
  const missing = { ...mobile, view: undefined };
  const { adapter } = fakeAdapter();
  const sizes: [string, CanvasFrameSize][] = [];
  const frame = mountFrame(adapter, missing, sizes);
  const note = () =>
    [...document.querySelectorAll(".mbk-canvas-frame-note")].map(
      (element) => element.textContent,
    );
  try {
    await act(flush);
    assertSameElement(document.querySelector("iframe"), null);
    assert.deepEqual(note(), [UNAVAILABLE]);

    frame.rerender(mobile);
    await act(flush);
    assert.deepEqual(note(), []);
    frame.rerender(missing);
    await act(flush);
    assertSameElement(document.querySelector("iframe"), null);
    assert.deepEqual(note(), [UNAVAILABLE]);
  } finally {
    frame.unmount();
  }
});
