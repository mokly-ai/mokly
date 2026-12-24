import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { frameInspectionMask } from "../src/shell/frame_inspection_mask.js";

import { registerDom } from "./canvas_frame_fixture.js";
import {
  ELEMENT_HIGHLIGHT,
  INSTANCE_HIGHLIGHT,
  renderHostHighlight,
  SECOND,
  type HostHighlight,
} from "./host_highlight_fixture.js";
import {
  drawnFrame,
  frameSession,
  pageBoundaries,
  PRIMARY,
} from "./label_places_fixture.js";

/**
 * The first Action's name tag on the phone frame at x 100 of the viewport,
 * at 100%: 26px to 6px above the Action's box at x 132, y 180.
 */
const NAME_TAG = { left: 131, top: 154, right: 201, bottom: 174 };

test("a highlight's mask leaves the selection's marks clear of its scrim, in its own pixels, and only the marks over its frame", (t) => {
  registerDom(t);
  const session = frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 }));
  const elsewhere = { left: 600, top: 154, right: 650, bottom: 174 };
  const keys = [PRIMARY];
  const shell = frameInspectionMask(
    session,
    pageBoundaries(),
    keys,
    undefined,
    [NAME_TAG, elsewhere],
  );
  // The mask covers the frame's shown part from x 100, y 0.
  assert.deepEqual(shell?.clear, [{ x: 31, y: 154, width: 70, height: 20 }]);
  // A host's layer at x 10, y 20 places the mask, which keeps its own pixels.
  const host = frameInspectionMask(
    session,
    pageBoundaries(),
    keys,
    new DOMRect(10, 20),
    [NAME_TAG],
  );
  assert.deepEqual(
    [host?.placement.left, host?.placement.top, host?.clear],
    [90, -20, [{ x: 31, y: 154, width: 70, height: 20 }]],
  );
});

/**
 * The cutouts of the host's mask, in the mask's pixels, which are the
 * document's, because the frame stands at x 100, y 0 at 100%: the first
 * Action that the host highlights, then the ring of the selection's outline
 * and its name tag, at the first Action and moved to the second.
 */
const HIGHLIGHTED = ["32", "180", "107", "26"];
const AT_FIRST = [
  ["30", "178", "111", "2"],
  ["30", "206", "111", "2"],
  ["30", "180", "2", "26"],
  ["139", "180", "2", "26"],
  ["31", "154", "70", "20"],
];
const AT_SECOND = [
  ["30", "210", "111", "2"],
  ["30", "238", "111", "2"],
  ["30", "212", "2", "26"],
  ["139", "212", "2", "26"],
  ["31", "186", "70", "20"],
];

/**
 * Render a host's layer beside the canvas selection at the first Action,
 * move the selection to the second Action in a render of the selection
 * alone, and expect the mask's cutouts at the new place after one
 * animation frame.
 */
async function expectHostScrimFollows(
  t: TestContext,
  highlight: HostHighlight,
) {
  const host = await renderHostHighlight(t, highlight);
  assert.deepEqual(cutouts(host.container), [HIGHLIGHTED, ...AT_FIRST]);
  await host.moveSelection(SECOND);
  assert.deepEqual(cutouts(host.container), [HIGHLIGHTED, ...AT_SECOND]);
}

/** The place of each cutout of the drawn mask. */
function cutouts(container: HTMLElement) {
  return [...container.querySelectorAll(".mbk-highlight-cutout")].map((rect) =>
    ["x", "y", "width", "height"].map((name) => rect.getAttribute(name)),
  );
}

test("a host's instance highlight follows a move of the canvas selection that renders apart from it, and keeps its marks clear of the scrim", async (t) => {
  await expectHostScrimFollows(t, INSTANCE_HIGHLIGHT);
});

test("a host's element highlight follows a move of the canvas selection that renders apart from it, and keeps its marks clear of the scrim", async (t) => {
  await expectHostScrimFollows(t, ELEMENT_HIGHLIGHT);
});

test("a host's highlight keeps the ring and the name tag of the hover outline clear of the scrim while the outline shows", async (t) => {
  const host = await renderHostHighlight(t, INSTANCE_HIGHLIGHT);
  await host.hover(SECOND);
  assert.deepEqual(cutouts(host.container), [
    HIGHLIGHTED,
    ...AT_FIRST,
    ["30.5", "210.5", "110", "1.5"],
    ["30.5", "238", "110", "1.5"],
    ["30.5", "212", "1.5", "26"],
    ["139", "212", "1.5", "26"],
    ["31", "186", "70", "20"],
  ]);
  await host.hover(undefined);
  assert.deepEqual(cutouts(host.container), [HIGHLIGHTED, ...AT_FIRST]);
});
