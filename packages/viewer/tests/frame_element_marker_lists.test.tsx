/**
 * An element marker under the layer reads: a list that the frame gives after a
 * `layers` event can add the marked element, and the marker then measures it
 * without a `geometry` event.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";

/**
 * The fixture's page after a script added an `aside` with id 2 after the
 * `main` of the Action's region.
 */
const grown: ElementLayers = {
  layers: [
    ...fixtureLayers.layers,
    { ...fixtureLayers.layers[0]!, element: 2, tag: "aside", className: null },
  ],
  places: [],
};

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}

test("a later list that adds a marked element measures it without a geometry event", async (t) => {
  let list = fixtureLayers;
  const measured: number[][] = [];
  const mounted = elementMount(async () => list);
  mounted.listElementBoundaries = async (elements) => {
    measured.push([...elements]);
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  host.update([
    {
      id: "added",
      element: { ...host.element, path: [1], tag: "aside", className: null },
      content: <span>added</span>,
    },
  ]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "added", status: "unavailable", cause: "absent" },
  ]);
  assert.deepEqual(measured, []);

  list = grown;
  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(measured, [[2]]);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "added", status: "visible", match: "exact" },
  ]);
  assert.ok(host.rendered.getByText("added"));
  assert.deepEqual(host.errors, []);
});
