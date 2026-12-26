import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

const elementFixture = (t: TestContext) =>
  runtimeFixture(t, undefined, undefined, undefined, true);

/** The session ids of the fixture's section and buttons, from a layer list. */
const listedIds = (fixture: ReturnType<typeof elementFixture>) =>
  fixture.runtime.__listLayers().layers.map(([element]) => element);

test("element measurements reject lists outside the box bounds", (t) => {
  const fixture = elementFixture(t);
  const { doc, runtime, win } = fixture;
  const [, innerId] = listedIds(fixture);
  assert.throws(
    () => runtime.__listElements(Array.from({ length: 1025 }, () => innerId!)),
    (error) => error === "limit",
  );

  const button = doc.querySelector('[data-box="inner"]')!;
  const fragments = Array.from(
    { length: 65 },
    (_, index) => new win.DOMRect(index * 2, 55, 1, 1),
  );
  button.getClientRects = () =>
    Object.assign(fragments, {
      item: (index: number) => fragments[index] ?? null,
    });
  assert.throws(
    () => runtime.__listElements([innerId!]),
    (error) => error === "limit",
  );
});

test("element hover and click use the browser hit test with cached instance boxes", (t) => {
  const fixture = elementFixture(t);
  const { doc, runtime, events, win } = fixture;
  const button = doc.querySelector('[data-box="inner"]')!;
  const outside = doc.createElement("p");
  doc.body.append(outside);
  let target: Element = button;
  withMembers(doc, { elementFromPoint: () => target });
  runtime.__subscribe(["hover", "click"]);
  runtime.__list();
  const measured = t.mock.method(button, "getClientRects");

  // The frame gives each element its id when it first reports it, from 1.
  fixture.point("pointermove");
  fixture.flush();
  fixture.point("click");
  assert.deepEqual(events, [
    { type: "hover", key: inner, boxes: [innerBox, repeatedBox], element: 1 },
    { type: "click", key: inner, boxes: [innerBox, repeatedBox], element: 1 },
  ]);
  assert.equal(measured.mock.callCount(), 0);

  events.length = 0;
  target = outside;
  fixture.point("click", 150);
  runtime.__highlight([], "highlight");
  fixture.point("click", 150);
  fixture.point("pointermove", 150);
  fixture.flush();
  doc.dispatchEvent(new win.Event("pointerleave"));
  fixture.flush();
  assert.deepEqual(events, [
    { type: "click", key: null, boxes: [], element: 2 },
    { type: "hover", key: null, boxes: [], element: 2 },
    { type: "hover", key: null, boxes: [] },
  ]);
});

test("element bounds and scroll offsets stop at the root's client area", (t) => {
  const fixture = elementFixture(t);
  const { doc, runtime, win } = fixture;
  const root = doc.scrollingElement!;
  Object.defineProperties(win, {
    innerWidth: { value: 115 },
    innerHeight: { value: 115 },
  });
  withMembers(root, { clientWidth: 100, clientHeight: 100 });
  Object.defineProperties(root, {
    clientWidth: { value: doc.createElement("input") },
    clientHeight: { value: doc.createElement("input") },
  });
  const scroll = t.mock.method(root, "scrollBy", () => {});
  const behindHorizontal = new win.DOMRect(20, 107, 20, 8);
  const behindVertical = new win.DOMRect(107, 20, 8, 20);
  doc.querySelector('[data-box="inner"]')!.getClientRects = () =>
    Object.assign([behindHorizontal], { item: () => behindHorizontal });
  doc.querySelector('[data-box="repeated"]')!.getClientRects = () =>
    Object.assign([behindVertical], { item: () => behindVertical });

  const [, innerId, repeatedId] = listedIds(fixture) as [
    number,
    number,
    number,
  ];
  const listed = runtime.__listElements([innerId, repeatedId]);
  runtime.__scrollToElement(innerId);
  runtime.__scrollToElement(repeatedId);

  assert.deepEqual(
    {
      boxes: listed.map(({ boxes }) => boxes),
      scrolls: scroll.mock.calls.map(({ arguments: args }) => args),
    },
    {
      boxes: [[], []],
      scrolls: [
        [0, 15],
        [15, 0],
      ],
    },
  );
});

test("an element list accepts 1,024 session ids with 8,192 boxes and rejects the next box", (t) => {
  const { doc, runtime, win } = runtimeFixture(
    t,
    undefined,
    { links: [], ranges: [] },
    undefined,
    true,
  );
  const rows = Array.from({ length: 1024 }, (_, row) => row);
  const rects = (row: number, count: number) => {
    const boxes = Array.from(
      { length: count },
      (_, column) => new win.DOMRect(column * 8, row * 4, 1, 1),
    );
    return Object.assign(boxes, {
      item: (index: number) => boxes[index] ?? null,
    });
  };
  const elements = rows.map((row) => {
    const element = doc.createElement("i");
    const boxes = rects(row, row < 128 ? 64 : 0);
    element.getClientRects = () => boxes;
    return element;
  });
  doc.body.replaceChildren(...elements);
  // The first list gives the ids from 1 in tree order.
  runtime.__listLayers();
  const ids = rows.map((row) => row + 1);

  const listed = runtime.__listElements(ids);
  assert.deepEqual(
    listed.map(({ element }) => element),
    ids,
  );
  assert.equal(listed[0]!.boxes.length, 64);
  assert.equal(
    listed.reduce((total, { boxes }) => total + boxes.length, 0),
    8192,
  );

  elements[128]!.getClientRects = () => rects(128, 1);
  assert.throws(
    () => runtime.__listElements(ids),
    (error) => error === "limit",
  );
});
