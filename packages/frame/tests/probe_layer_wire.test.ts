import assert from "node:assert/strict";
import test from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";
import { validFrameMessage } from "../dist/probe/frame_messages.js";
import type { Message } from "../dist/probe/schema.js";

import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";

/** The own-text digests of "" and "a", from FNV-1a. */
const EMPTY = 2166136261;
const A = 3826002220;

test("the built probe lists layers, names a hovered layer, and reports a layer change", (t) => {
  const { doc, win } = probeDocument(t);
  doc.body.innerHTML = '<p id="a" class="é">a</p>';
  const target = doc.querySelector("p")!;
  withMembers(doc, { elementFromPoint: () => target });
  const { assertReply, reports, report, send, flush } = probeWire(t, win);
  assertReply(
    { type: "subscribe", requestId: 1, events: ["hover", "layers"] },
    { type: "ack", requestId: 1 },
  );
  reports.length = 0;
  send({ type: "list-layers", requestId: 2 });
  const listed = reports.splice(0);
  const data = listed[0]?.data;
  if (!validFrameMessage(data) || data.type !== "element-layers")
    throw new Error("Expected a layer list");
  const id = data.layers[0]![0];
  assert.deepEqual(listed, [
    report({
      type: "element-layers",
      requestId: 2,
      layers: [[id, "p", 0, null, null, "a", "é", A]],
      places: [],
    }),
  ]);

  // The next list takes the change, and the frame then reports it once.
  target.dispatchEvent(new win.MouseEvent("pointermove", { bubbles: true }));
  doc.body.append(doc.createElement("i"));
  send({ type: "list-layers", requestId: 3 });
  reports.length = 0;
  flush();
  assert.deepEqual(reports, [
    report({ type: "layers" }),
    report({ type: "hover", key: null, boxes: [], element: id }),
  ]);
});

for (const version of [10, 9, 8] as const)
  test(`the built probe sends a layer list over the cap in UTF-8 bytes in parts of version ${version}`, (t) => {
    const { doc, win } = probeDocument(t);
    const key = "a".repeat(64);
    doc.querySelector<HTMLTemplateElement>("template")!.content.textContent =
      JSON.stringify({
        ranges: Array.from({ length: 3 }, () => [key, null]),
        links: [],
      });
    // Each class holds 60 two-byte characters, so the list has fewer
    // characters than the cap but more bytes.
    const className = "é".repeat(60);
    doc.body.innerHTML =
      `<i class="${className}"></i>`.repeat(2000) +
      [0, 1, 2]
        .map(
          (region) =>
            `<!--mokly-instance:start id="r-${region}" instance="${key}"--><!--mokly-instance:end id="r-${region}"-->`,
        )
        .join("");
    const { longestText, reports, send } = probeWire(t, win, version);
    reports.length = 0;
    send({ type: "list-layers", requestId: 1 });

    const parts = reports
      .map(({ data }) => data)
      .filter((data): data is Message =>
        validFrameMessage(data, undefined, version),
      );
    const layers = parts.flatMap((part) =>
      part.type === "element-layers" ? part.layers : [],
    );
    const bytes = parts.map((part) => Buffer.byteLength(JSON.stringify(part)));
    // The probe sizes the entries and never writes the whole list as one text.
    assert.equal(longestText(), Math.max(...bytes));
    assert.deepEqual(
      {
        parts: [parts.length, reports.length],
        fits: bytes.map((size) => size <= 262_144),
        more: parts.map((part) => Reflect.get(part, "more")),
        layers: layers.map(([, ...fields]) => fields),
        ascending: layers.every(
          ([id], index) => !index || id > layers[index - 1]![0],
        ),
        places: parts.flatMap((part) =>
          part.type === "element-layers" ? part.places : [],
        ),
      },
      {
        parts: [2, 2],
        fits: [true, true],
        more: [true, undefined],
        layers: Array.from({ length: 2000 }, () => [
          "i",
          0,
          null,
          null,
          null,
          className,
          EMPTY,
        ]),
        ascending: true,
        places: [
          ["r-0", null, 2000],
          ["r-1", null, 2000],
          ["r-2", null, 2000],
        ],
      },
    );
  });

test("the built probe sends a layer list that fits the cap only without `more` as one message", (t) => {
  const { doc, win } = probeDocument(t);
  // ASCII classes, so each character takes one byte. The first list gives
  // the ids from 1 in tree order.
  const message = (classes: readonly string[]) =>
    Buffer.byteLength(
      JSON.stringify({
        channel: "mokly-frame-probe",
        version: 10,
        nonce: "1".repeat(32),
        type: "element-layers",
        requestId: 1,
        layers: classes.map((className, index) => [
          index + 1,
          "i",
          0,
          null,
          null,
          null,
          className,
          EMPTY,
        ]),
        places: [],
      }),
    );
  const classes = Array.from({ length: 252 }, () => "a".repeat(1000));
  // The last class puts the reply 6 bytes under the cap, and `"more":true`
  // with its comma takes 12 bytes.
  classes[251] = "a".repeat(1000 + 262_138 - message(classes));
  doc.body.innerHTML = classes
    .map((className) => `<i class="${className}"></i>`)
    .join("");
  const { reports, send } = probeWire(t, win);
  reports.length = 0;
  send({ type: "list-layers", requestId: 1 });
  const replies = reports
    .map(({ data }) => data)
    .filter((data): data is Message => validFrameMessage(data));
  assert.deepEqual(
    {
      messages: reports.length,
      replies: replies.map((reply) => ({
        bytes: Buffer.byteLength(JSON.stringify(reply)),
        more: Reflect.get(reply, "more"),
        layers: reply.type === "element-layers" ? reply.layers.length : 0,
      })),
    },
    {
      messages: 1,
      replies: [{ bytes: 262_138, more: undefined, layers: 252 }],
    },
  );
});
