/**
 * The box of a selected element on its frame, under the element selection's
 * "Selected Element": its border box and box model from the frame's
 * `elementBoxModel`, else the smallest rectangle of its boxes, measured again
 * after each `geometry` event and fenced to the session revision that asked.
 * The elements of `listedPage` are `main` (1), `div.toolbar` (2), `p` (3),
 * and `button.action` (4), by session id.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act } from "@testing-library/react";

import type { ElementBoundary, InstanceBoxModel } from "@mokly/frame";

import { ElementBoxModelReader } from "../src/shell/element_box_model.js";

import { flush } from "./data_fakes.js";
import { ACTION, renderElementCanvas } from "./element_canvas_fixture.js";
import {
  addFrame,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { model } from "./instance_box_model_fixture.js";
import { listedPage } from "./layers_fixture.js";

/**
 * A reader of a frame of `listedPage`, whose mount lists the page's layers
 * and holds each request for the box model of an element and each request
 * for an element's boxes until the test answers it.
 */
function elementReaderFixture(t: TestContext) {
  const page = listedPage();
  const models: {
    element: number;
    result: ReturnType<typeof deferred<InstanceBoxModel | null>>;
  }[] = [];
  const lists: {
    elements: readonly number[];
    result: ReturnType<typeof deferred<readonly ElementBoundary[]>>;
  }[] = [];
  const mounted = elementMount(async () => page.list);
  mounted.elementBoxModel = (element) => {
    const result = deferred<InstanceBoxModel | null>();
    models.push({ element, result });
    return result.promise;
  };
  mounted.listElementBoundaries = (elements) => {
    const result = deferred<readonly ElementBoundary[]>();
    lists.push({ elements, result });
    return result.promise;
  };
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted, usage: page.usage });
  const reader = new ElementBoxModelReader(registry);
  t.after(reader.connect());
  return { lists, models, page, reader, registry, session };
}

const SIZES = {
  width: 160,
  height: 41,
  padding: { top: 6, right: 12, bottom: 8, left: 14 },
  contentWidth: 130,
  contentHeight: 22,
};

test("a selected element takes the border box and the box model of its frame's elementBoxModel, again after each geometry event of its frame", async (t) => {
  const { models, reader, registry, session } = elementReaderFixture(t);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  reader.select(session, 4);
  assert.deepEqual(
    models.map(({ element }) => element),
    [4],
  );
  models[0]!.result.resolve(model);
  await setImmediate();
  assert.deepEqual(reader.read(session, 4), {
    box: model.box,
    model,
    sizes: SIZES,
  });
  const sibling = addFrame(registry).session;
  registry.emit(sibling, { type: "geometry" });
  assert.equal(models.length, 1);
  registry.emit(session, { type: "geometry" });
  assert.equal(models.length, 2);
  const moved = { ...model, box: { ...model.box, y: 80 } };
  models[1]!.result.resolve(moved);
  await setImmediate();
  assert.deepEqual(reader.read(session, 4)?.box, moved.box);
});

test("an element without a box model takes the smallest rectangle that holds its boxes", async (t) => {
  const { lists, models, reader, registry, session } = elementReaderFixture(t);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  reader.select(session, 3);
  assert.deepEqual(
    models.map(({ element }) => element),
    [3],
  );
  models[0]!.result.resolve(null);
  await setImmediate();
  assert.deepEqual(
    lists.map(({ elements }) => elements),
    [[3]],
  );
  lists[0]!.result.resolve([
    {
      element: 3,
      boxes: [
        { x: 10, y: 30, width: 40, height: 10 },
        { x: 20, y: 20, width: 50, height: 5 },
      ],
    },
  ]);
  await setImmediate();
  assert.deepEqual(reader.read(session, 3), {
    box: { x: 10, y: 20, width: 60, height: 20 },
  });
});

test("the selection's box follows its kind: a click that selects an element reads that element's box, and the instance before it read the instance's", async (t) => {
  // The button stands elsewhere than the Action's box, with the same sizes.
  const elementModel = { ...model, box: { ...model.box, x: 1, y: 2 } };
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.boxModel = async () => model;
      mounted.elementBoxModel = async (element) =>
        element === 4 ? elementModel : null;
    },
  });
  const { emit, registry, seen, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit({ type: "click", key: ACTION, boxes: [], element: 4 });
  await act(flush);
  assert.deepEqual(seen.reading?.box, model.box);
  emit({ type: "click", key: ACTION, boxes: [], element: 4 });
  await act(flush);
  assert.deepEqual(seen.reading, {
    box: elementModel.box,
    model: elementModel,
    sizes: SIZES,
  });
});

test("an element measures once its frame's first list settles with layers, and a late result after a usage revision or another selection changes nothing", async (t) => {
  const { models, reader, registry, session } = elementReaderFixture(t);
  // Before the frame lists its layers, no element request goes out.
  reader.select(session, 4);
  assert.equal(models.length, 0);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  assert.deepEqual(
    models.map(({ element }) => element),
    [4],
  );
  reader.select(session, 2);
  models[0]!.result.resolve(model);
  await setImmediate();
  assert.equal(reader.read(session, 2), undefined);
  assert.equal(reader.read(session, 4), undefined);
  session.usageRevision += 1;
  registry.changed();
  models[1]!.result.resolve(model);
  await setImmediate();
  assert.equal(reader.read(session, 2), undefined);
});

test("a selected element measures once more after the lists of its layers change during its box model", async (t) => {
  const { models, reader, registry, session } = elementReaderFixture(t);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  reader.select(session, 4);
  for (let change = 0; change < 3; change++) {
    registry.emit(session, { type: "layers" });
    await setImmediate();
  }
  assert.equal(models.length, 1);
  models[0]!.result.resolve(model);
  await setImmediate();
  assert.equal(models.length, 2);
  assert.equal(reader.read(session, 4), undefined);
  models[1]!.result.resolve(model);
  await setImmediate();
  assert.deepEqual(reader.read(session, 4)?.box, model.box);
});

test("another selected element and an element of another frame show their boxes while earlier box models still wait", async (t) => {
  const { models, page, reader, registry, session } = elementReaderFixture(t);
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const other = addFrame(registry, {
    mounted: session.mounted!,
    usage: page.usage,
  }).session;
  assert.equal((await registry.elements.prepare(other)).kind, "ready");
  const selections = [
    [session, 4],
    [session, 2],
    [other, 4],
  ] as const;
  for (const [index, [frame, element]] of selections.entries()) {
    reader.select(frame, element);
    assert.deepEqual(
      models.map((request) => request.element),
      [4, 2, 4].slice(0, index + 1),
    );
  }
  models[2]!.result.resolve(model);
  await setImmediate();
  assert.deepEqual(reader.read(other, 4)?.box, model.box);
  models[0]!.result.resolve(null);
  models[1]!.result.resolve(null);
  await setImmediate();
  assert.deepEqual(reader.read(other, 4)?.box, model.box);
});
