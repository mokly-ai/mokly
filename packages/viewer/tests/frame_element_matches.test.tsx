/**
 * Descriptions in a viewer: the description of an event holds the element's
 * place in its owner box, and a marker and a highlight match their
 * descriptions again after each list of the frame's layers.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { Box, ElementLayer, ElementLayers } from "@mokly/frame";

import type { ElementRef } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  mainElement,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** The Action's `main`, which holds the items Apples, Pears, and Plums. */
const main = fixtureLayers.layers[0]!;
const item = (element: number, text: number): ElementLayer => ({
  ...main,
  element,
  tag: "li",
  parent: 1,
  className: "item",
  text,
});
const list = (pears: number): ElementLayers => ({
  layers: [main, item(2, 101), item(3, pears), item(4, 103)],
  places: [],
});

/** The `main` at 20, 30, and each item a 40-pixel row in it. */
const rows = new Map<number, Box>([
  [1, { x: 20, y: 30, width: 200, height: 120 }],
  [2, { x: 20, y: 30, width: 200, height: 40 }],
  [3, { x: 20, y: 70, width: 200, height: 40 }],
  [4, { x: 20, y: 110, width: 200, height: 40 }],
]);

/** Pears, the second item, 40 pixels below the top of the `main`. */
const pears: ElementRef = {
  ...mainElement("desktop"),
  path: [0, 1],
  tag: "li",
  className: "item",
  text: 102,
  position: { x: 0, y: 40 },
};

/** A mount whose lists `layers` answers, and which records each measurement. */
function measuring(layers: () => ElementLayers) {
  const reads: number[][] = [];
  const mounted = elementMount(async () => layers());
  mounted.listElementBoundaries = async (elements) => {
    reads.push([...elements].sort((left, right) => left - right));
    return elements.map((element) => ({
      element,
      boxes: [rows.get(element) ?? visibleBox],
    }));
  };
  return { mounted, reads };
}

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}

test("a hover and a click describe the element as the page was at the event, with its place in the owner box", async (t) => {
  let text = 102;
  const { mounted, reads } = measuring(() => list(text));
  const measure = mounted.listElementBoundaries;
  const answer = deferred<void>();
  mounted.listElementBoundaries = async (elements) => {
    await answer.promise;
    return measure(elements);
  };
  const host = await elementHost(t, { mounted });
  host.update(undefined, true);
  await act(flush);
  const hit = { key: host.instance.key, boxes: [visibleBox] };
  host.emit({ type: "hover", ...hit, element: 3 });
  host.emit({ type: "click", ...hit, element: 3 });
  // The page changes Pears' text before the measurements answer.
  text = 104;
  host.emit({ type: "layers" });
  await act(flush);
  answer.resolve();
  await act(flush);
  assert.deepEqual(
    host.hovered.map(({ element }) => element),
    [pears],
  );
  assert.deepEqual(
    host.clicked.map(({ element }) => element),
    [pears],
  );
  // Each event measures the element and the top elements of its owner.
  assert.deepEqual(reads, [
    [1, 3],
    [1, 3],
  ]);
  assert.deepEqual(host.errors, []);
});

test("an element marker reports a guess by place after a list changes its element's text", async (t) => {
  let text = 102;
  const { mounted, reads } = measuring(() => list(text));
  const host = await elementHost(t, { mounted });
  host.update([{ id: "pears", element: pears, content: <span>Pears</span> }]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pears", status: "visible", match: "exact" },
  ]);
  assert.deepEqual(reads.at(-1), [3]);

  text = 104;
  host.emit({ type: "layers" });
  await settleGeometry();
  // The guess measures every item and the `main` for their places.
  assert.deepEqual(reads.at(-1), [1, 2, 3, 4]);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pears", status: "visible", match: "guess" },
  ]);
  const container = host.rendered.getByText("Pears").parentElement;
  assert.deepEqual(
    [container?.style.left, container?.style.top],
    ["20px", "70px"],
  );
  assert.deepEqual(host.errors, []);
});

test("an element highlight follows its description to an equal element that a list gives a new session id", async (t) => {
  let layers = fixtureLayers;
  const { mounted, reads } = measuring(() => layers);
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().highlightElements([host.element]));
  await settleGeometry();
  const labels = () =>
    Array.from(
      host.rendered.container.querySelectorAll(
        "[data-mokly-label-layer] .mbk-highlight-label",
      ),
      (label) => label.textContent,
    );
  assert.deepEqual(labels(), ["main.action"]);

  // A script puts an equal `main` in place of the first one.
  layers = { layers: [{ ...main, element: 5 }], places: [] };
  host.emit({ type: "layers" });
  await settleGeometry();
  await settleGeometry();
  const afterList = { labels: labels(), read: reads.at(-1) };
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(afterList, { labels: ["main.action"], read: [5] });
  assert.deepEqual(host.picks, []);
  assert.deepEqual(host.errors, []);
});

test("a list that settles while an element highlight matches again starts the match again", async (t) => {
  let layers = fixtureLayers;
  const { mounted, reads } = measuring(() => layers);
  const measure = mounted.listElementBoundaries;
  let held: ReturnType<typeof deferred<void>> | undefined;
  mounted.listElementBoundaries = async (elements) => {
    await held?.promise;
    return measure(elements);
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().highlightElements([host.element]));
  await settleGeometry();
  // Scripts put an equal `main` in place twice, while the first new match
  // waits for its measurement.
  const answer = deferred<void>();
  held = answer;
  layers = { layers: [{ ...main, element: 5 }], places: [] };
  host.emit({ type: "layers" });
  await act(flush);
  layers = { layers: [{ ...main, element: 6 }], places: [] };
  host.emit({ type: "layers" });
  await act(flush);
  held = undefined;
  answer.resolve();
  await settleGeometry();
  await settleGeometry();
  const labels = Array.from(
    host.rendered.container.querySelectorAll(
      "[data-mokly-label-layer] .mbk-highlight-label",
    ),
    (label) => label.textContent,
  );
  const afterLists = { labels, read: reads.at(-1) };
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(afterLists, { labels: ["main.action"], read: [6] });
  assert.deepEqual(host.errors, []);
});
