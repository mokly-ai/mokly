import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, within } from "@testing-library/react";

import type { Box } from "@mokly/frame";
import type { CanvasSelectionBox } from "@mokly/ui/canvas-selection";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import type { Area } from "../src/shell/highlight_label_places.js";
import { inspectionLabels } from "../src/viewer/inspection_labels.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { adapter } from "./frame_inspection_fixture.js";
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
  SECONDARY,
} from "./label_places_fixture.js";

const MODEL = { components: [{ path: "components/action", title: "Action" }] };

/**
 * The labels of the nested depth of Welcome's Toolbar in a host's layer
 * whose top-left corner stands at x 10, y 20, with the phone frame at x 100
 * of the viewport at 100%.
 */
function hostLabels(t: TestContext, nameTag?: Area) {
  registerDom(t);
  const registry = new ShellFrameRegistry(adapter);
  const session = frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 }));
  t.mock.method(registry.geometry, "snapshot", () => ({
    pending: false,
    cycle: 1,
    result: { kind: "ready", boundaries: pageBoundaries() },
  }));
  const layer = document.createElement("div");
  document.body.append(layer);
  t.mock.method(layer, "getBoundingClientRect", () => new DOMRect(10, 20));
  return inspectionLabels(
    MODEL,
    layer,
    [{ keys: [PRIMARY, SECONDARY], session }],
    registry,
    { nameTag, size: () => ({ width: 90, height: 19 }) },
  ).map(({ key, left, text, top }) => ({ key, left, text, top }));
}

const PRIMARY_ABOVE = {
  key: PRIMARY,
  left: 122,
  text: "Action · primary",
  top: 138,
};
const SECONDARY_BELOW = {
  key: SECONDARY,
  left: 122,
  text: "Action · secondary",
  top: 221,
};

test("a host's labels move below a stacked neighbour as the highlight's do, and a host keeps the selected instance's moved label", (t) => {
  // The name tag of the selected second Action stands above its box, at
  // y 166 to 186 of the layer, so it covers neither label.
  assert.deepEqual(
    hostLabels(t, { left: 121, top: 166, right: 191, bottom: 186 }),
    [PRIMARY_ABOVE, SECONDARY_BELOW],
  );
});

test("a host's label draws no chip where the selection's name tag covers it", (t) => {
  assert.deepEqual(
    hostLabels(t, { left: 121, top: 134, right: 191, bottom: 154 }),
    [SECONDARY_BELOW],
  );
});

/** Each label that a host's layer draws, with its text and its place. */
function drawnLabels(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(".mbk-highlight-label"),
    (label) => ({
      text: label.textContent,
      left: label.style.left,
      top: label.style.top,
    }),
  );
}

/**
 * Render a host's highlight of the first Action, whose label draws at x 122
 * to 212 and y 138 to 157 of the layer. The name tag of the selection at the
 * first Action stands at x 121 to 191, y 134 to 154 of the layer, so it
 * covers the label. Moved to the second Action, it stands at y 166 to 186.
 */
async function expectLabelGivesWay(
  t: TestContext,
  highlight: HostHighlight,
  text: string,
) {
  const host = await renderHostHighlight(t, highlight);
  assert.deepEqual(drawnLabels(host.container), []);
  await host.moveSelection(SECOND);
  assert.deepEqual(drawnLabels(host.container), [
    { text, left: "122px", top: "138px" },
  ]);
}

test("a host's instance label draws no chip while the selection's name tag covers it, and draws again once the selection moves away", async (t) => {
  await expectLabelGivesWay(t, INSTANCE_HIGHLIGHT, "Action · primary");
});

test("a host's element label draws no chip while the selection's name tag covers it, and draws again once the selection moves away", async (t) => {
  await expectLabelGivesWay(t, ELEMENT_HIGHLIGHT, "span.label");
});

/**
 * A selection at document x 60, y 180. Its name tag stands at x 149 to 219
 * and y 134 to 154 of the layer: over the first Action's label, drawn 90px
 * wide, but clear of the label's first 14px, the width of a label that has
 * not drawn.
 */
const PAST_GUESS: CanvasSelectionBox = {
  x: 60,
  y: 180,
  width: 107,
  height: 26,
};

/**
 * Render a host's highlight of the first Action with the selection at the
 * second Action, so that the label draws, then move the selection to
 * `PAST_GUESS`, whose name tag covers only the label's drawn width.
 */
async function expectDrawnLabelGivesWay(
  t: TestContext,
  highlight: HostHighlight,
  text: string,
) {
  const host = await renderHostHighlight(t, highlight, SECOND);
  assert.deepEqual(drawnLabels(host.container), [
    { text, left: "122px", top: "138px" },
  ]);
  await host.moveSelection(PAST_GUESS);
  assert.deepEqual(drawnLabels(host.container), []);
}

test("a host's instance label gives way at its drawn width, where the name tag covers it only past the width of a label that has not drawn", async (t) => {
  await expectDrawnLabelGivesWay(t, INSTANCE_HIGHLIGHT, "Action · primary");
});

test("a host's element label gives way at its drawn width, where the name tag covers it only past the width of a label that has not drawn", async (t) => {
  await expectDrawnLabelGivesWay(t, ELEMENT_HIGHLIGHT, "span.label");
});

const NEAR_TOP: Box = { x: 20, y: 10, width: 40, height: 20 };

test("no clamp holds a label of the viewer's layer at its top edge: an instance's and an element's label stand 22px above a box that starts 10px below it", async (t) => {
  const mounted = elementMount();
  mounted.listInstanceBoundaries = async () => [
    { key: host.instance.key, ranges: [{ id: "r-0", boxes: [NEAR_TOP] }] },
  ];
  mounted.listElementBoundaries = async (numbers) =>
    numbers.map((element) => ({ element, boxes: [NEAR_TOP] }));
  const host = await elementHost(t, { mounted });
  const label = (text: string) => {
    const layer = host.rendered.container.querySelector<HTMLElement>(
      "[data-mokly-label-layer]",
    );
    assert.ok(layer);
    const found = within(layer).getByText(text);
    return { left: found.style.left, top: found.style.top };
  };
  const handle = host.handle();
  await act(() => handle.highlightInstances([host.instance]));
  await settleGeometry();
  assert.deepEqual(label("Action · action"), { left: "20px", top: "-12px" });
  await act(() => handle.highlightElements([host.element]));
  await settleGeometry();
  assert.deepEqual(label("main.action"), { left: "20px", top: "-12px" });
});

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}
