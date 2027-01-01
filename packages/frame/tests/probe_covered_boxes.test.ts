import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import { outer, runtimeFixture } from "./probe_runtime_fixture.js";

type Rect = readonly [x: number, y: number, width: number, height: number];

const box = (name: string, [x, y, width, height]: Rect, content = "") =>
  `<i id="${name}" data-rect="${x} ${y} ${width} ${height}">${content}</i>`;

const component = (content: string) =>
  `<!--mokly-instance:start id="r-0" instance="${outer}"-->${content}<!--mokly-instance:end id="r-0"-->`;

/**
 * The listed boxes of the one component of a page and of its element with the
 * id `raised`, and how many hit stacks the component's list read. A later
 * element of the page lies over an earlier one, and `raised` over all of them.
 */
function listComponent(t: TestContext, body: string) {
  const { doc, runtime, win } = runtimeFixture(
    t,
    undefined,
    { links: [], ranges: [[outer, null]] },
    undefined,
    true,
  );
  doc.body.innerHTML = body;
  const drawn = [...doc.querySelectorAll<HTMLElement>("[data-rect]")].map(
    (element) => {
      const [x, y, width, height] = element.dataset
        .rect!.split(" ")
        .map(Number);
      const rect = new win.DOMRect(x, y, width, height);
      // Two fragments of one element can share a place.
      const rects = element.id === "raised" ? [rect, rect] : [rect];
      element.getClientRects = () =>
        Object.assign(rects, { item: (index: number) => rects[index] ?? null });
      return { element, rect };
    },
  );
  drawn.sort(
    (a, b) =>
      Number(a.element.id === "raised") - Number(b.element.id === "raised"),
  );
  let reads = 0;
  withMembers(doc, {
    elementsFromPoint(x: number, y: number) {
      reads++;
      return drawn
        .filter(
          ({ rect }) =>
            x >= rect.left &&
            x < rect.right &&
            y >= rect.top &&
            y < rect.bottom,
        )
        .map(({ element }) => element)
        .reverse();
    },
  });
  const [boundary] = runtime.__list();
  const componentReads = reads;
  const raised = runtime
    .__listLayers()
    .layers.filter(([, , , , , id]) => id === "raised")
    .map(([element]) => element);
  return {
    boxes: boundary!.ranges[0]!.boxes,
    raised: runtime.__listElements(raised).flatMap(({ boxes }) => boxes),
    reads: componentReads,
  };
}

test("a list reads no more hit stacks when a visible part holds more boxes or a cover holds more elements", (t) => {
  const listed = (count: number) => {
    const rows = (x: number) =>
      Array.from({ length: count }, (_, row) =>
        box(`row-${x}-${row}`, [x, row * 8, 40, 4]),
      ).join("");
    return listComponent(
      t,
      box("behind", [0, 0, 80, 400]) +
        component(box("section", [0, 0, 200, 400], rows(10))) +
        box("cover", [100, 0, 100, 400], rows(110)),
    );
  };

  const small = listed(10);
  const large = listed(40);

  const visible = [{ x: 0, y: 0, width: 100, height: 400 }];
  assert.deepEqual([small.boxes, large.boxes], [visible, visible]);
  assert.ok(small.reads > 0);
  assert.equal(large.reads, small.reads);
});

test("a child keeps each visible part that the visible part of its parent does not hold", (t) => {
  const { boxes, raised } = listComponent(
    t,
    component(
      box(
        "parent",
        [0, 0, 200, 100],
        box("inside", [10, 10, 20, 20]) +
          box("larger", [0, 0, 100, 140]) +
          box("beside", [60, 120, 80, 40]) +
          box("under-cover", [120, 10, 20, 20]) +
          box("below-cover", [150, 50, 20, 100]) +
          box("split", [0, 200, 200, 20]) +
          box("raised", [160, 70, 20, 20]),
      ),
    ) +
      box("cover", [100, 0, 100, 100]) +
      box("middle-cover", [90, 200, 20, 20]) +
      box("end-cover", [180, 200, 20, 20]),
  );

  assert.deepEqual(boxes, [
    { x: 0, y: 0, width: 100, height: 140 },
    { x: 60, y: 120, width: 80, height: 40 },
    { x: 150, y: 100, width: 20, height: 50 },
    { x: 0, y: 200, width: 90, height: 20 },
    { x: 110, y: 200, width: 70, height: 20 },
    { x: 160, y: 70, width: 20, height: 20 },
  ]);
  // The element's own list keeps both of its fragments.
  assert.deepEqual(raised, [
    { x: 160, y: 70, width: 20, height: 20 },
    { x: 160, y: 70, width: 20, height: 20 },
  ]);
});

test("a list reads each rectangle once for a box that fills the viewport", (t) => {
  const add = t.mock.method(Set.prototype, "add");
  // Each wrapper fills the 1,024 by 768 pixels of the viewport, and a cover
  // over the right half cuts them all.
  const nested = Array.from({ length: 20 }).reduce<string>(
    (content, _, index) => box(`wrapper-${index}`, [0, 0, 1024, 768], content),
    "",
  );
  const { boxes } = listComponent(
    t,
    component(nested) + box("cover", [512, 0, 512, 768]),
  );

  assert.deepEqual(boxes, [{ x: 0, y: 0, width: 512, height: 768 }]);
  const indices = add.mock.calls.filter(
    ({ arguments: [value] }) => typeof value === "number",
  );
  assert.equal(indices.length, 0);
});
