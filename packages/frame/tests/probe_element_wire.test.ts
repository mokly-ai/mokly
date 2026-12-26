import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";

import { withMembers } from "./document_members.js";
import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";

function probe(
  t: TestContext,
  shown = '<a href="#details" style="border:2px solid;padding:6px 12px">Details</a>',
) {
  const { doc, win } = probeDocument(t);
  doc.body.innerHTML = `${shown}<a hidden>Hidden</a>`;
  const root = doc.scrollingElement!;
  Object.defineProperties(root, {
    clientWidth: { value: 100 },
    clientHeight: { value: 100 },
  });
  const scroll = t.mock.method(root, "scrollBy", () => {});
  const target = doc.body.firstElementChild!;
  doc.querySelector("[hidden]")!.getClientRects = () =>
    Object.assign([], { item: () => null });
  let y = 20;
  target.getBoundingClientRect = () => new win.DOMRect(10, y, 60, 30);
  target.getClientRects = () => {
    const rect = target.getBoundingClientRect();
    return Object.assign([rect], { item: () => rect });
  };
  withMembers(doc, { elementFromPoint: () => target });
  withMembers(doc, { elementsFromPoint: () => [target] });

  return {
    ...probeWire(t, win),
    doc,
    win,
    scroll,
    setY: (next: number) => {
      y = next;
    },
    pointer(type: "pointermove" | "click") {
      const event = new win.MouseEvent(type, {
        detail: 1,
        clientX: 15,
        clientY: 25,
        cancelable: true,
        bubbles: true,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    },
  };
}

test("the probe measures and scrolls elements by session id", (t) => {
  const fixture = probe(t);
  const { assertReply, reports, send } = fixture;
  const box = { x: 10, y: 20, width: 60, height: 30 };
  reports.length = 0;
  send({ type: "list-layers", requestId: 1 });
  const listed = reports[0]?.data;
  if (!validFrameMessage(listed) || listed.type !== "element-layers")
    throw new Error("Expected a layer list");
  // The first list gives the ids from 1 in tree order.
  assert.deepEqual(
    listed.layers.map(([element]) => element),
    [1, 2],
  );
  assertReply(
    { type: "list-elements", requestId: 2, elements: [2, 1] },
    {
      type: "element-boundaries",
      requestId: 2,
      boundaries: [
        { element: 1, boxes: [box] },
        { element: 2, boxes: [] },
      ],
    },
  );
  assertReply(
    { type: "measure-element", requestId: 3, element: 1 },
    {
      type: "box-model",
      requestId: 3,
      boxModel: {
        box,
        border: { top: 2, right: 2, bottom: 2, left: 2 },
        padding: { top: 6, right: 12, bottom: 6, left: 12 },
      },
    },
  );
  assertReply(
    { type: "measure-element", requestId: 4, element: 2 },
    { type: "box-model", requestId: 4, boxModel: null },
  );
  assertReply(
    { type: "scroll-to-element", requestId: 5, element: 3 },
    { type: "error", requestId: 5, code: "missing-instance" },
  );
  fixture.setY(105);
  assertReply(
    { type: "scroll-to-element", requestId: 6, element: 1 },
    { type: "ack", requestId: 6 },
  );
  assert.deepEqual(
    fixture.scroll.mock.calls.map(({ arguments: [x, y] }) => [x, y]),
    [[0, 35]],
  );
});

test("the probe sends element hover and click and stops a picked link", (t) => {
  const fixture = probe(t);
  const { assertReply, doc, win, report, reports } = fixture;
  assertReply(
    {
      type: "subscribe",
      requestId: 1,
      events: ["hover", "click", "pick-end", "canvas-key"],
    },
    { type: "ack", requestId: 1 },
  );
  reports.length = 0;
  fixture.pointer("pointermove");
  fixture.flush();
  // Hover names the element from the start, by the id that it gives first.
  assert.deepEqual(reports, [
    report({ type: "hover", key: null, boxes: [], element: 1 }),
  ]);

  assertReply(
    { type: "pick-elements", requestId: 2, active: true },
    { type: "ack", requestId: 2 },
  );
  reports.length = 0;
  assert.equal(fixture.pointer("click"), true);
  doc.dispatchEvent(
    new win.KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
      bubbles: true,
    }),
  );
  doc.dispatchEvent(new win.Event("pointerleave"));
  fixture.flush();
  assert.deepEqual(reports, [
    report({ type: "click", key: null, boxes: [], element: 1 }),
    report({ type: "pick-end", reason: "escape" }),
    report({ type: "hover", key: null, boxes: [] }),
  ]);
  assertReply(
    { type: "pick-elements", requestId: 3, active: true },
    { type: "ack", requestId: 3 },
  );
  assertReply(
    { type: "pick-elements", requestId: 4, active: false },
    { type: "ack", requestId: 4 },
  );
  assert.equal(fixture.pointer("click"), false);
});

test("the built probe sends the click on a form whose control hides its closest method", (t) => {
  const fixture = probe(t, '<form><input name="closest"></form>');
  const { assertReply, doc, report, reports } = fixture;
  // Happy DOM gives a form no property for the name of its control.
  Object.defineProperty(doc.querySelector("form"), "closest", {
    value: doc.querySelector("input"),
  });
  assertReply(
    { type: "subscribe", requestId: 1, events: ["click"] },
    { type: "ack", requestId: 1 },
  );
  reports.length = 0;
  fixture.pointer("click");
  assert.deepEqual(reports, [
    report({ type: "click", key: null, boxes: [], element: 1 }),
  ]);
});

test("the built probe applies and acknowledges Inspect even with no usable map", (t) => {
  for (const [name, map] of [
    ["missing", ""],
    [
      "error",
      '<template data-mokly-frame-probe>{"ranges":[],"links":[],"error":"limit"}</template>',
    ],
  ] as const) {
    const { doc, win } = probeDocument(t);
    doc.head.innerHTML = map;
    const { assertReply } = probeWire(t, win);
    const click = () =>
      doc.body.dispatchEvent(
        new win.MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    assertReply(
      { type: "inspect", requestId: 1, on: true },
      { type: "ack", requestId: 1 },
    );
    assert.equal(click(), false, name);
    assertReply(
      { type: "inspect", requestId: 2, on: false },
      { type: "ack", requestId: 2 },
    );
    assert.equal(click(), true, name);
  }
});
