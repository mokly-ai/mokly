import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { unavailableMetadata } from "../src/probe/metadata.js";

import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

const original = { count: 3, tagChecksum: 1615485600 };
const elementFixture = (t: TestContext) =>
  runtimeFixture(t, undefined, undefined, undefined, true);

test("element requests verify the map and leave instance inspection available", (t) => {
  const { doc, runtime } = elementFixture(t);
  const boxModel = () => runtime.__elementBoxModel(1);
  const invalid = (error: unknown) => error === "invalid-boundary";
  assert.throws(boxModel, invalid);

  // This tag takes two UTF-8 bytes for its final letter.
  doc.body.append(doc.createElement("x-é"));
  assert.throws(() => runtime.__checkElements(original), invalid);
  assert.throws(
    () => runtime.__checkElements({ ...original, count: 4 }),
    invalid,
  );
  assert.throws(boxModel, invalid);
  assert.equal(runtime.__list().length, 3);

  runtime.__checkElements({ count: 4, tagChecksum: 3988834595 });
  assert.throws(
    () => runtime.__scrollToElement(4),
    (error) => error === "missing-instance",
  );
});

test("element measurements reject unavailable usage and lists outside the box bounds", (t) => {
  const pending = runtimeFixture(
    t,
    undefined,
    unavailableMetadata("unavailable"),
    undefined,
    true,
  );
  assert.throws(
    () => pending.runtime.__checkElements(original),
    (error) => error === "unavailable",
  );

  const { doc, runtime, win } = elementFixture(t);
  runtime.__checkElements(original);
  assert.throws(
    () => runtime.__listElements(Array.from({ length: 1025 }, () => 1)),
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
    () => runtime.__listElements([1]),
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
  doc.elementFromPoint = () => target;
  runtime.__subscribe(["hover", "click"]);
  runtime.__checkElements({ count: 4, tagChecksum: 3371100373 });
  runtime.__list();
  const measured = t.mock.method(button, "getClientRects");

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
    { type: "click", key: null, boxes: [], element: 3 },
    { type: "hover", key: null, boxes: [], element: 3 },
    { type: "hover", key: null, boxes: [] },
  ]);
});

test("element bounds and scroll offsets stop at the root's client area", (t) => {
  const { doc, runtime, win } = elementFixture(t);
  const root = doc.scrollingElement!;
  Object.defineProperties(win, {
    innerWidth: { value: 115 },
    innerHeight: { value: 115 },
  });
  Object.defineProperties(root, {
    clientWidth: { value: 100, configurable: true },
    clientHeight: { value: 100, configurable: true },
  });
  const scroll = t.mock.method(root, "scrollBy", () => {});
  const behindHorizontal = new win.DOMRect(20, 107, 20, 8);
  const behindVertical = new win.DOMRect(107, 20, 8, 20);
  doc.querySelector('[data-box="inner"]')!.getClientRects = () =>
    Object.assign([behindHorizontal], { item: () => behindHorizontal });
  doc.querySelector('[data-box="repeated"]')!.getClientRects = () =>
    Object.assign([behindVertical], { item: () => behindVertical });

  runtime.__checkElements(original);
  const listed = runtime.__listElements([1, 2]);
  runtime.__scrollToElement(1);
  runtime.__scrollToElement(2);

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

test("an element list accepts 1,024 numbers with 8,192 boxes and rejects the next box", (t) => {
  const { doc, runtime, win } = runtimeFixture(
    t,
    undefined,
    { links: [], ranges: [] },
    undefined,
    true,
  );
  const numbers = Array.from({ length: 1024 }, (_, number) => number);
  const rects = (row: number, count: number) => {
    const boxes = Array.from(
      { length: count },
      (_, column) => new win.DOMRect(column * 8, row * 4, 1, 1),
    );
    return Object.assign(boxes, {
      item: (index: number) => boxes[index] ?? null,
    });
  };
  const elements = numbers.map((row) => {
    const element = doc.createElement("i");
    const boxes = rects(row, row < 128 ? 64 : 0);
    element.getClientRects = () => boxes;
    return element;
  });
  doc.body.replaceChildren(...elements);
  runtime.__checkElements({ count: 1024, tagChecksum: 4137508293 });

  const listed = runtime.__listElements(numbers);
  assert.deepEqual(
    listed.map(({ element }) => element),
    numbers,
  );
  assert.equal(listed[0]!.boxes.length, 64);
  assert.equal(
    listed.reduce((total, { boxes }) => total + boxes.length, 0),
    8192,
  );

  elements[128]!.getClientRects = () => rects(128, 1);
  assert.throws(
    () => runtime.__listElements(numbers),
    (error) => error === "limit",
  );
});
