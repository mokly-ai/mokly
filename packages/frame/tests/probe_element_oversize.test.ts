import assert from "node:assert/strict";
import test from "node:test";

import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";

test("the built probe rejects an oversized element reply and answers the next request", (t) => {
  const { doc, win } = probeDocument(t);
  Object.defineProperties(doc.scrollingElement!, {
    clientWidth: { value: 512 },
    clientHeight: { value: 512 },
  });
  doc.elementsFromPoint = () => [];

  const count = 1024;
  const elements = Array.from({ length: count }, (_, number) => number);
  doc.body.replaceChildren(
    ...elements.map((row) => {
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

  const { assertReply, report, reports, send } = probeWire(t, win);
  assertReply(
    { type: "check-elements", requestId: 1, count, tagChecksum: 977497541 },
    { type: "ack", requestId: 1 },
  );

  reports.length = 0;
  send({ type: "list-elements", requestId: 2, elements });
  const bytes = Buffer.byteLength(JSON.stringify(reports[0]?.data ?? null));
  assert.ok(bytes <= 262_144, `request 2 sent a ${bytes}-byte reply`);
  assert.deepEqual(reports, [
    report({ type: "error", requestId: 2, code: "limit" }),
  ]);

  assertReply(
    { type: "list-elements", requestId: 3, elements: [] },
    { type: "element-boundaries", requestId: 3, boundaries: [] },
  );
});
