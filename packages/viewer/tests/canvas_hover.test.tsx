/**
 * The hover outline of a canvas from its frame's `hover` events: what a
 * click at that point would select in Inspect, with the box of the copy that
 * the click gives, an element's box and name, a new target when the
 * selection or the frame's element details change under the resting
 * pointer, and the element under the pointer during a host's element pick.
 * The elements of `element_canvas_fixture.tsx` are `main` (1), `div.toolbar`
 * (2), `p` (3), and `button.action` (4), by session id.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type {
  Box,
  ElementBoundary,
  ElementLayers,
  InstanceBoundary,
} from "@mokly/frame";

import {
  elementBox,
  elementBoxes,
  hover,
  WHOLE,
} from "./canvas_hover_fixture.js";
import {
  BADGE,
  CARD,
  FRAME,
  listedCopiesPage,
  PANEL,
} from "./copies_fixture.js";
import { flush } from "./data_fakes.js";
import {
  ACTION,
  PAGE,
  renderElementCanvas,
  TOOLBAR,
} from "./element_canvas_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

const FIRST: Box = { x: 10, y: 20, width: 30, height: 10 };
const LATER: Box = { x: 40, y: 120, width: 50, height: 20 };

test("the outline of an instance with copies takes the box of the copy that a click there gives, from the frame's boundary list", async (t) => {
  const page = listedCopiesPage();
  const boundaries: InstanceBoundary[] = [
    { key: CARD, ranges: [{ id: "r-0", boxes: [WHOLE] }] },
    { key: PANEL, ranges: [{ id: "r-1", boxes: [WHOLE] }] },
    { key: FRAME, ranges: [{ id: "r-4", boxes: [WHOLE] }] },
    {
      key: BADGE,
      ranges: [
        { id: "r-3", boxes: [FIRST] },
        { id: "r-6", boxes: [LATER] },
      ],
    },
  ];
  const canvas = await renderElementCanvas(t, {
    page,
    shape: (mounted) => {
      mounted.listInstanceBoundaries = async () => boundaries;
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  // The frame's event carries the boxes of every copy of the Badge. The `b`
  // of the later copy, 5, stands in the Frame's own `div`.
  emit(hover(BADGE, 5, [FIRST, LATER]));
  await act(flush);
  const badge = { frame: plan.key, kind: "instance", name: "Badge" };
  assert.deepEqual(hovered(), { ...badge, box: LATER });
  emit(hover(BADGE, 3, [FIRST, LATER]));
  await act(flush);
  assert.deepEqual(hovered(), { ...badge, box: FIRST });
});

test("an element's outline takes the smallest rectangle of its boxes and its tag and first class, and a hover exit ends it", async (t) => {
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.listElementBoundaries = async (elements) =>
        elementBoxes(elements);
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit({ type: "click", key: TOOLBAR, boxes: [], element: 2 });
  emit(hover(TOOLBAR, 2));
  await act(flush);
  assert.deepEqual(hovered(), {
    frame: plan.key,
    kind: "element",
    name: "div.toolbar",
    box: elementBox(2),
  });
  emit(hover(null));
  assert.equal(hovered(), undefined);
});

test("while the pointer rests, a click moves the outline to what the next click selects, and over what is selected it shows none", async (t) => {
  const action: Box = { x: 5, y: 6, width: 70, height: 20 };
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.listElementBoundaries = async (elements) =>
        elementBoxes(elements);
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  // The Action has one copy, so its outline takes the event's boxes.
  emit(hover(ACTION, 4, [action]));
  await act(flush);
  const frame = plan.key;
  assert.deepEqual(hovered(), {
    frame,
    kind: "instance",
    name: "Action",
    box: action,
  });
  emit({ type: "click", key: ACTION, boxes: [], element: 4 });
  await act(flush);
  assert.deepEqual(hovered(), {
    frame,
    kind: "element",
    name: "button.action",
    box: elementBox(4),
  });
  emit({ type: "click", key: ACTION, boxes: [], element: 4 });
  await act(flush);
  assert.equal(hovered(), undefined);
});

test("over an element outside every component the outline waits for the frame's first list, and shows once it settles with layers", async (t) => {
  const list = deferred<ElementLayers>();
  const canvas = await renderElementCanvas(t, {
    list: () => list.promise,
    shape: (mounted) => {
      mounted.listElementBoundaries = async (elements) =>
        elementBoxes(elements);
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  const prepared = registry.elements.prepare(session);
  emit(hover(null, 1));
  await act(flush);
  assert.equal(hovered(), undefined);
  list.resolve(PAGE.list);
  await act(() => prepared);
  await act(flush);
  assert.deepEqual(hovered(), {
    frame: plan.key,
    kind: "element",
    name: "main",
    box: elementBox(1),
  });
});

test("a late box of an earlier hover changes nothing, and a geometry event of the frame ends the outline until the next hover", async (t) => {
  const lists: ReturnType<typeof deferred<readonly ElementBoundary[]>>[] = [];
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.listElementBoundaries = () => {
        const list = deferred<readonly ElementBoundary[]>();
        lists.push(list);
        return list.promise;
      };
    },
  });
  const { emit, hovered, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit({ type: "click", key: TOOLBAR, boxes: [], element: 2 });
  emit(hover(TOOLBAR, 2));
  emit(hover(TOOLBAR, 3));
  assert.equal(lists.length, 1);
  await act(async () => lists[0]!.resolve(elementBoxes([2])));
  await act(flush);
  assert.equal(hovered(), undefined);
  assert.equal(lists.length, 2);
  await act(async () => lists[1]!.resolve(elementBoxes([3])));
  await act(flush);
  assert.deepEqual(hovered()?.box, elementBox(3));
  emit({ type: "geometry" });
  assert.equal(hovered(), undefined);
  emit(hover(TOOLBAR, 3));
  await act(async () => lists[2]!.resolve(elementBoxes([3])));
  await act(flush);
  assert.deepEqual(hovered()?.box, elementBox(3));
});

test("during a host's element pick the outline shows the element under the pointer in the Browse tab, and an instance pick shows none", async (t) => {
  const canvas = await renderElementCanvas(t, {
    mode: "browse",
    shape: (mounted) => {
      mounted.listElementBoundaries = async (elements) =>
        elementBoxes(elements);
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(hover(TOOLBAR, 2));
  await act(flush);
  assert.equal(hovered(), undefined);
  act(() => void registry.inspection.claim("pick"));
  const unwatch = registry.elements.watchPick([session], () => undefined);
  emit(hover(TOOLBAR, 2));
  await act(flush);
  assert.deepEqual(hovered(), {
    frame: plan.key,
    kind: "element",
    name: "div.toolbar",
    box: elementBox(2),
  });
  unwatch();
  emit(hover(TOOLBAR, 3));
  await act(flush);
  assert.equal(hovered(), undefined);
});
