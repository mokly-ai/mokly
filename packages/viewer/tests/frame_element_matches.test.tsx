/**
 * A host gets a description from the layers of the frame event. A marker
 * and a highlight find their elements again after each new list of layers.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { Box, ElementLayer, ElementLayers } from "@mokly/frame";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";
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
const item = (
  element: number,
  text: number,
  className = "item",
): ElementLayer => ({
  ...main,
  element,
  tag: "li",
  parent: 1,
  className,
  text,
});
const list = (pears: number, className?: string): ElementLayers => ({
  layers: [main, item(2, 101), item(3, pears, className), item(4, 103)],
  places: [],
});

/** The `main` at 20, 30, and each item a 40-pixel row in it. */
const rows = new Map<number, Box>([
  [1, { x: 20, y: 30, width: 200, height: 120 }],
  [2, { x: 20, y: 30, width: 200, height: 40 }],
  [3, { x: 20, y: 70, width: 200, height: 40 }],
  [4, { x: 20, y: 110, width: 200, height: 40 }],
]);

/** Pears, the second item in the list. */
const pears: ElementRef = {
  ...mainElement("desktop"),
  path: [0, 1],
  tag: "li",
  className: "item",
  text: 102,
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

test("a hover and a click describe the element at the event without measuring it", async (t) => {
  let text = 102;
  const { mounted, reads } = measuring(() => list(text));
  const host = await elementHost(t, { mounted });
  host.update(undefined, true);
  await act(flush);
  const hit = { key: host.instance.key, boxes: [visibleBox] };
  host.emit({ type: "hover", ...hit, element: 3 });
  const atHover = [host.hovered.length, host.clicked.length];
  host.emit({ type: "click", ...hit, element: 3 });
  const atClick = [host.hovered.length, host.clicked.length];
  // The page changes Pears' text after the two events.
  text = 104;
  host.emit({ type: "layers" });
  await act(flush);
  assert.deepEqual(
    [atHover, atClick],
    [
      [1, 0],
      [1, 1],
    ],
  );
  assert.deepEqual(
    host.hovered.map(({ element }) => element),
    [pears],
  );
  assert.deepEqual(
    host.clicked.map(({ element }) => element),
    [pears],
  );
  assert.deepEqual(reads, []);
  assert.deepEqual(host.errors, []);
});

test("an element marker measures only its match after each list", async (t) => {
  let layers = list(102);
  const { mounted, reads } = measuring(() => layers);
  const host = await elementHost(t, { mounted });
  host.update([{ id: "pears", element: pears, content: <span>Pears</span> }]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pears", status: "visible", match: "exact" },
  ]);
  assert.deepEqual(reads.at(-1), [3]);

  // After a class change, Pears scores 9 against 5.
  const exactReads = reads.length;
  layers = list(102, "item done");
  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(reads.slice(exactReads), [[3]]);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pears", status: "visible", match: "guess" },
  ]);
  const container = host.rendered.getByText("Pears").parentElement;
  assert.deepEqual(
    [container?.style.left, container?.style.top],
    ["20px", "70px"],
  );

  // After a text change, Pears scores 6 against 5.
  const guessReads = reads.length;
  layers = list(104);
  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pears", status: "unavailable", cause: "absent" },
  ]);
  assert.deepEqual(reads.slice(guessReads), []);
  assertSameElement(host.rendered.queryByText("Pears"), null);
  assert.deepEqual(host.errors, []);
});

test("an element marker follows each new target, whatever other fields its stored description holds", async (t) => {
  let layers = list(102);
  const { mounted, reads } = measuring(() => layers);
  const host = await elementHost(t, { mounted });
  mounted.listInstanceBoundaries = async () => [
    { key: host.instance.key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  // A description that 0.30.0 stored with its `position`, and with a field
  // of the host that has the name of an instance's `key`.
  const stored = (reference: ElementRef) => ({
    ...reference,
    position: { x: 0, y: 40 },
    key: host.instance.key,
  });
  const content = <span>Note</span>;
  const place = () => {
    const container = host.rendered.getByText("Note").parentElement;
    return [container?.style.left, container?.style.top];
  };
  // The note starts on the Action, whose `key` the host's field repeats.
  host.update([{ id: "note", instance: host.instance, content }]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "note", status: "visible" },
  ]);

  // The host moves the note to Apples, and then to Pears.
  const apples = { ...pears, path: [0, 0], text: 101 };
  host.update([{ id: "note", element: stored(apples), content }]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "note", status: "visible", match: "exact" },
  ]);
  assert.deepEqual(place(), ["20px", "30px"]);
  host.update([{ id: "note", element: stored(pears), content }]);
  await settleGeometry();
  assert.deepEqual(place(), ["20px", "70px"]);
  // A field that the host keeps in the owner changes nothing.
  const changes = host.markerStates.length;
  const labelled = { ...pears.owner!, label: "Action" };
  host.update([
    { id: "note", element: { ...stored(pears), owner: labelled }, content },
  ]);
  await settleGeometry();
  assert.equal(host.markerStates.length, changes);

  // After a class change, Pears scores 9 against 5.
  layers = list(102, "item done");
  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "note", status: "visible", match: "guess" },
  ]);
  assert.deepEqual(place(), ["20px", "70px"]);

  // After a text change, Pears scores 6 against 5. The stored `position`,
  // Pears' offset in the `main`, decides nothing and measures nothing.
  const textReads = reads.length;
  layers = list(104);
  host.emit({ type: "layers" });
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "note", status: "unavailable", cause: "absent" },
  ]);
  assert.deepEqual(reads.slice(textReads), []);
  assertSameElement(host.rendered.queryByText("Note"), null);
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
  // Scripts replace the `main` twice while the first match's box read waits.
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
