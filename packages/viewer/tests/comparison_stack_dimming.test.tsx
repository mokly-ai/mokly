/**
 * The dimmed frames of an Overlay comparison: a press in one version of a
 * compared frame makes that frame active, so its stack stays clear and the
 * stack of every other compared frame dims.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, render, waitFor } from "@testing-library/react";

import { ActiveCanvas, dims } from "./canvas_active_frame_fixture.js";
import {
  ComparedHome,
  homeFrames,
  stubDocumentFonts,
} from "./comparison_canvas_fixture.js";
import { unregisterDom } from "./dom_teardown.js";

test("a press in one Overlay stack dims the other stack only", async (t) => {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  stubDocumentFonts();
  const view = render(
    <ComparedHome
      frames={homeFrames(["light", "dark"])}
      wrap={(children) => <ActiveCanvas>{children}</ActiveCanvas>}
    />,
  );
  try {
    const panes = () => [...view.container.querySelectorAll("iframe")];
    await waitFor(() => assert.equal(panes().length, 4));
    assert.deepEqual(dims(view.container), [false, false]);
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
    assert.deepEqual(dims(view.container), [true, false]);
  } finally {
    view.unmount();
  }
});
