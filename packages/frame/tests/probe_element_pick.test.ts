import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { inner, runtimeFixture } from "./probe_runtime_fixture.js";

function elementPick(
  t: TestContext,
  rangeBoxes: readonly number[],
  tagChecksum: number,
) {
  const navigate = t.mock.fn(() => undefined);
  const fixture = runtimeFixture(
    t,
    navigate,
    {
      ranges: rangeBoxes.map(() => [inner, null]),
      links: [],
    },
    undefined,
    true,
  );
  const { doc, runtime, win } = fixture;
  doc.body.innerHTML =
    "<a>Outside</a>" +
    rangeBoxes
      .map(
        (_, index) =>
          `<!--mokly-instance:start id="r-${index}" instance="${inner}"--><a>Inside</a><!--mokly-instance:end id="r-${index}"-->`,
      )
      .join("");
  const [outside, ...links] = doc.querySelectorAll("a");
  const inside = links[0]!;
  const setRangeBoxes = (row: number, count: number) => {
    const boxes = Array.from(
      { length: count },
      (_, column) => new win.DOMRect(25 + column * 4, 25 + row * 4, 1, 1),
    );
    links[row]!.getClientRects = () =>
      Object.assign(boxes, { item: (index: number) => boxes[index] ?? null });
  };
  rangeBoxes.forEach((count, row) => setRangeBoxes(row, count));
  doc.elementFromPoint = (x) => (x === 10 ? outside! : inside);
  runtime.__subscribe(["hover", "click", "navigation"]);
  runtime.__checkElements({ count: 1 + links.length, tagChecksum });
  runtime.__pickElements(true);
  return { ...fixture, outside: outside!, inside, navigate, setRangeBoxes };
}

function assertElementOnlyPicks(fixture: ReturnType<typeof elementPick>) {
  const prevented = [];
  for (const [x, target] of [
    [10, fixture.outside],
    [25, fixture.inside],
  ] as const) {
    fixture.point("pointermove", x, target);
    fixture.flush();
    prevented.push(fixture.point("click", x, target));
  }
  assert.deepEqual(
    {
      events: fixture.events,
      prevented,
      navigationCalls: fixture.navigate.mock.callCount(),
    },
    {
      events: [
        { type: "hover", key: null, boxes: [], element: 0 },
        { type: "click", key: null, boxes: [], element: 0 },
        { type: "hover", key: null, boxes: [], element: 1 },
        { type: "click", key: null, boxes: [], element: 1 },
      ],
      prevented: [true, true],
      navigationCalls: 0,
    },
  );
}

test("element picking continues when one instance range exceeds 64 boxes", (t) => {
  const fixture = elementPick(t, [65], 1536491821);
  assert.throws(fixture.runtime.__list, (error) => error === "limit");
  assertElementOnlyPicks(fixture);
});

test("element picking continues when the instance list exceeds 8,192 boxes", (t) => {
  const fixture = elementPick(
    t,
    [...Array.from({ length: 128 }, () => 64), 1],
    2604596013,
  );
  assert.throws(fixture.runtime.__list, (error) => error === "limit");
  assertElementOnlyPicks(fixture);
});

test("element picking continues when an instance exceeds 64 boxes across ranges", (t) => {
  const fixture = elementPick(t, [64, 1], 3713253420);
  assert.deepEqual(
    fixture.runtime
      .__list()
      .map(({ ranges }) => ranges.map(({ boxes }) => boxes.length)),
    [[64, 1]],
  );
  assertElementOnlyPicks(fixture);
});

test("a marker error during hover ends the element pick", (t) => {
  const fixture = elementPick(t, [1], 1536491821);
  const { doc, inside, events, navigate } = fixture;
  const marker = inside.previousSibling!;
  marker.remove();
  fixture.changed();
  fixture.point("pointermove", 25, inside);
  fixture.flush();

  doc.body.insertBefore(marker, inside);
  fixture.changed();
  const prevented = fixture.point("click", 25, inside);
  assert.deepEqual(
    { events, prevented, navigationCalls: navigate.mock.callCount() },
    {
      events: [
        { type: "error", code: "invalid-boundary" },
        {
          type: "click",
          key: inner,
          boxes: [{ x: 25, y: 25, width: 1, height: 1 }],
          element: 1,
        },
      ],
      prevented: false,
      navigationCalls: 1,
    },
  );
});

test("an idle instance box limit ends the highlight and keeps the element pick", (t) => {
  const fixture = elementPick(t, [1], 1536491821);
  const { runtime, outside, setRangeBoxes, events, navigate } = fixture;
  runtime.__highlight([inner], "highlight");
  setRangeBoxes(0, 65);
  fixture.changed();
  fixture.flush();

  // A fitting measurement at the next click tests whether the tick ended the highlight.
  setRangeBoxes(0, 1);
  fixture.changed();
  const afterRecovery = fixture.point("click", 10, outside);
  setRangeBoxes(0, 65);
  fixture.changed();
  const overLimit = fixture.point("click", 10, outside);

  assert.deepEqual(
    {
      events,
      afterRecovery,
      overLimit,
      navigationCalls: navigate.mock.callCount(),
    },
    {
      events: [
        { type: "click", key: null, boxes: [], element: 0 },
        { type: "click", key: null, boxes: [], element: 0 },
      ],
      afterRecovery: true,
      overLimit: true,
      navigationCalls: 0,
    },
  );
});
