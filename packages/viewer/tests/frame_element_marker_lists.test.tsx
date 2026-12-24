/**
 * An element marker under the layer reads: a list that the frame gives after a
 * `layers` event can add the marked element, and the marker then measures it
 * without a `geometry` event. A list that fails makes the marker unavailable
 * without one too.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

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

test("a list that fails makes an element marker unavailable without a geometry event, and the next list measures it once", async (t) => {
  const measured: number[][] = [];
  const relisted = deferred<ElementLayers>();
  const lists = [
    async () => fixtureLayers,
    async () => {
      throw new FrameError("invalid-message");
    },
    () => relisted.promise,
  ];
  let list = 0;
  const mounted = elementMount(() => lists[list++]!());
  mounted.listElementBoundaries = async (elements) => {
    measured.push([...elements]);
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  host.update([
    { id: "pin", element: host.element, content: <span>pin</span> },
  ]);
  await settleGeometry();
  const visible = [{ id: "pin", status: "visible", match: "exact" }];
  assert.deepEqual(host.markerStates.at(-1), visible);
  measured.length = 0;

  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pin", status: "unavailable", cause: "unknown" },
  ]);
  assert.equal(host.rendered.queryByText("pin"), null);

  // The list runs for some frames, so a read at its start would show here.
  host.emit({ type: "layers" });
  await settleGeometry();
  relisted.resolve(fixtureLayers);
  await settleGeometry();
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), visible);
  assert.deepEqual(measured, [[1]]);
  assert.deepEqual(host.errors, []);
});

test("a list that fails while a read runs makes an element marker unavailable before the read answers, and a list queued behind it measures the marker once", async (t) => {
  const measured: number[][] = [];
  let answer = Promise.resolve();
  const failing = deferred<ElementLayers>();
  const queued = deferred<ElementLayers>();
  const lists = [
    async () => fixtureLayers,
    () => failing.promise,
    () => queued.promise,
  ];
  let list = 0;
  const mounted = elementMount(() => lists[list++]!());
  mounted.listElementBoundaries = async (elements) => {
    measured.push([...elements]);
    await answer;
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  host.update([
    { id: "pin", element: host.element, content: <span>pin</span> },
  ]);
  await settleGeometry();
  const held = deferred<void>();
  answer = held.promise;
  host.emit({ type: "geometry" });
  await settleGeometry();
  host.emit({ type: "layers" });
  // The page changes again while the list runs.
  host.emit({ type: "layers" });
  measured.length = 0;

  failing.reject(new FrameError("invalid-message"));
  await settleGeometry();
  await settleGeometry();
  const failed = host.markerStates.at(-1);
  held.resolve();
  queued.resolve(fixtureLayers);
  await settleGeometry();
  await settleGeometry();
  assert.deepEqual(failed, [
    { id: "pin", status: "unavailable", cause: "pending" },
  ]);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pin", status: "visible", match: "exact" },
  ]);
  assert.equal(list, 3);
  assert.deepEqual(measured, [[1]]);
  assert.deepEqual(host.errors, []);
});

test("a read that starts while a list runs waits for it, and measures the marked element once", async (t) => {
  const measured: number[][] = [];
  const relisted = deferred<ElementLayers>();
  const lists = [async () => fixtureLayers, () => relisted.promise];
  let list = 0;
  const mounted = elementMount(() => lists[list++]!());
  mounted.listElementBoundaries = async (elements) => {
    measured.push([...elements]);
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  host.update([
    { id: "pin", element: host.element, content: <span>pin</span> },
  ]);
  await settleGeometry();
  host.emit({ type: "layers" });
  host.emit({ type: "geometry" });
  await settleGeometry();
  measured.length = 0;
  relisted.resolve(grown);
  await settleGeometry();
  await settleGeometry();
  assert.deepEqual(measured, [[1]]);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pin", status: "visible", match: "exact" },
  ]);
});
