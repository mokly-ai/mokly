/**
 * The titles of the comparison panes on the canvas: each pane's frame names
 * its own canvas frame, so a Dark frame that shows its row's Light view, as
 * the row has no Dark view, does not repeat the Light frame's titles.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { render, waitFor } from "@testing-library/react";

import {
  ComparedHome,
  homeFrames,
  stubDocumentFonts,
} from "./comparison_canvas_fixture.js";
import { unregisterDom } from "./dom_teardown.js";

test("a Dark frame that shows its Light view names its own frame in its panes' titles", async (t) => {
  GlobalRegistrator.register();
  t.after(unregisterDom);
  stubDocumentFonts();
  // Home has no Dark view of its desktop viewport, so its Dark frame
  // compares the Light view.
  const view = render(<ComparedHome frames={homeFrames(["light"])} />);
  try {
    const titles = () =>
      [...view.container.querySelectorAll("iframe")].map(
        (frame) => frame.title,
      );
    await waitFor(() => assert.equal(titles().length, 4));
    assert.deepEqual(titles(), [
      "Before — desktop — light",
      "Current — desktop — light",
      "Before — desktop — dark · Light only",
      "Current — desktop — dark · Light only",
    ]);
  } finally {
    view.unmount();
  }
});
