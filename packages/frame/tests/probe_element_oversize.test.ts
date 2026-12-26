import assert from "node:assert/strict";
import test from "node:test";

import { validFrameMessage } from "../dist/probe/frame_messages.js";
import type { Message } from "../dist/probe/schema.js";

import { withMembers } from "./document_members.js";
import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";

function listParts(
  reports: readonly { data: unknown }[],
  type: "boundaries" | "element-boundaries",
  requestId: number,
) {
  const replies: Extract<
    Message,
    { type: "boundaries" | "element-boundaries" }
  >[] = [];
  for (const [index, { data }] of reports.entries()) {
    assert.ok(validFrameMessage(data));
    assert.equal(data.type, type);
    if (data.type !== "boundaries" && data.type !== "element-boundaries")
      throw new Error("Expected a list reply");
    const bytes = Buffer.byteLength(JSON.stringify(data));
    assert.ok(
      bytes <= 262_144,
      `request ${requestId} sent a ${bytes}-byte part`,
    );
    assert.equal(data.requestId, requestId);
    assert.equal(Object.hasOwn(data, "more"), index < reports.length - 1);
    assert.equal(
      Reflect.get(data, "more"),
      index < reports.length - 1 ? true : undefined,
    );
    assert.ok(data.boundaries.length > 0);
    replies.push(data);
  }
  assert.ok(replies.length > 1);
  return replies;
}

test("the built probe sends 1,024 elements and 8,192 boxes in bounded parts and answers the next request", (t) => {
  const { doc, win } = probeDocument(t);
  Object.defineProperties(doc.scrollingElement!, {
    clientWidth: { value: 512 },
    clientHeight: { value: 512 },
  });
  withMembers(doc, { elementsFromPoint: () => [] });

  const rows = Array.from({ length: 1024 }, (_, row) => row);
  doc.body.replaceChildren(
    ...rows.map((row) => {
      const element = doc.createElement("i");
      const boxes = Array.from(
        { length: row < 128 ? 64 : 0 },
        (_, column) => new win.DOMRect(column * 8, row * 4, 1, 1),
      );
      element.getClientRects = () =>
        Object.assign(boxes, {
          item: (index: number) => boxes[index] ?? null,
        });
      return element;
    }),
  );

  const { assertReply, reports, send } = probeWire(t, win);
  // The first list gives the ids from 1 in tree order.
  send({ type: "list-layers", requestId: 1 });
  const elements = rows.map((row) => row + 1);

  reports.length = 0;
  send({ type: "list-elements", requestId: 2, elements });
  const joined = listParts(reports, "element-boundaries", 2).flatMap((reply) =>
    reply.type === "element-boundaries" ? reply.boundaries : [],
  );
  assert.deepEqual(
    joined,
    rows.map((row) => ({
      element: row + 1,
      boxes: Array.from({ length: row < 128 ? 64 : 0 }, (_, column) => ({
        x: column * 8,
        y: row * 4,
        width: 1,
        height: 1,
      })),
    })),
  );

  assertReply(
    { type: "list-elements", requestId: 3, elements: [] },
    { type: "element-boundaries", requestId: 3, boundaries: [] },
  );
});

test("the built probe splits one instance key across bounded list parts from one measurement", (t) => {
  const { doc, win } = probeDocument(t);
  const key = "a".repeat(64);
  Object.defineProperties(doc.scrollingElement!, {
    clientWidth: { value: 512 },
    clientHeight: { value: 512 },
  });
  withMembers(doc, { elementsFromPoint: () => [] });
  doc.querySelector<HTMLTemplateElement>("template")!.content.textContent =
    JSON.stringify({
      ranges: Array.from({ length: 128 }, () => [key, null]),
      links: [],
    });
  doc.body.innerHTML = Array.from(
    { length: 128 },
    (_, row) =>
      `<!--mokly-instance:start id="r-${row}" instance="${key}"--><i></i><!--mokly-instance:end id="r-${row}"-->`,
  ).join("");
  const nodes = [...doc.querySelectorAll("i")];
  nodes.forEach((node, row) => {
    const boxes = Array.from(
      { length: 64 },
      (_, column) => new win.DOMRect(column * 8, row * 4, 1, 1),
    );
    node.getClientRects = () =>
      Object.assign(boxes, { item: (index: number) => boxes[index] ?? null });
  });
  win.Range.prototype.getClientRects = function () {
    const boxes = nodes
      .filter((node) => this.comparePoint(node, 0) === 0)
      .flatMap((node) => [...node.getClientRects()]);
    return Object.assign(boxes, {
      item: (index: number) => boxes[index] ?? null,
    });
  };
  const measured = t.mock.method(nodes[0]!, "getClientRects");
  const { assertReply, reports, send } = probeWire(t, win);
  reports.length = 0;
  send({ type: "list", requestId: 1 });
  const joined = listParts(reports, "boundaries", 1).flatMap((reply) =>
    reply.type === "boundaries" ? reply.boundaries : [],
  );
  assert.deepEqual(
    joined.map(({ key }) => key),
    Array.from({ length: joined.length }, () => key),
  );
  const ranges = joined.flatMap(({ ranges }) => ranges);
  assert.deepEqual(
    ranges,
    Array.from({ length: 128 }, (_, row) => ({
      id: `r-${row}`,
      boxes: Array.from({ length: 64 }, (_, column) => ({
        x: column * 8,
        y: row * 4,
        width: 1,
        height: 1,
      })),
    })),
  );
  assert.equal(measured.mock.callCount(), 1);
  assertReply(
    { type: "subscribe", requestId: 2, events: [] },
    { type: "ack", requestId: 2 },
  );
});
