/**
 * The shell's Escape hides the shown key tooltip, also an Escape that a
 * canvas frame forwards, which the shell's document never hears.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render } from "@testing-library/react";

import { CanvasZoomPill } from "@mokly/ui/canvas-zoom-pill";

import { ShellElements } from "../src/shell/root_context.js";
import { routeCanvasFrameKey } from "../src/shell/shell_key_bindings.js";

import { registerDom } from "./canvas_frame_fixture.js";

test("an Escape that a canvas frame forwards hides the shown key tooltip", (t) => {
  let unmount: () => void = () => {};
  t.after(() => unmount());
  registerDom(t);
  const view = render(
    <CanvasZoomPill
      keyHints={{
        keys: { zoomIn: ["+", "="] },
        platform: "apple",
        singleKeys: true,
      }}
      onFit={() => {}}
      onZoomIn={() => {}}
      onZoomOut={() => {}}
      zoom={1}
    />,
  );
  unmount = view.unmount;
  const elements = new ShellElements();
  // The shell hides the tooltips of its root's document.
  elements.root.current = document.createElement("div");
  fireEvent.pointerEnter(view.getByRole("button", { name: "Zoom in" }), {
    pointerType: "mouse",
  });
  assert.equal(document.querySelectorAll(".mbk-key-tip").length, 1);
  act(() =>
    routeCanvasFrameKey(
      { type: "canvas-key", key: "escape" },
      elements,
      null,
      null,
    ),
  );
  assert.equal(document.querySelectorAll(".mbk-key-tip").length, 0);
});
