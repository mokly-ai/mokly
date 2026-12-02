import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { type TestContext } from "node:test";
import vm from "node:vm";

import { Window as BrowserWindow } from "happy-dom";

import { encodeMessage, type MessageBody } from "../dist/probe/schema.js";

const bundle = readFileSync(
  new URL("../dist/browser/frame-probe.js", import.meta.url),
  "utf8",
);
const host = "https://app.test";
const nonce = "1".repeat(32);
const check = { count: 2, tagChecksum: 1536491821 };

function probe(t: TestContext) {
  const dom = new BrowserWindow({
    url: `https://frames.test/page?mokly-host=${encodeURIComponent(host)}`,
  });
  t.after(() => dom.happyDOM.close());
  const win = dom as unknown as Window & typeof globalThis;
  const doc = win.document;
  doc.head.innerHTML = `<template data-mokly-frame-probe>{"ranges":[],"links":[]}</template>
    <style>* { visibility: visible; opacity: 1; }</style>`;
  doc.body.style.display = "contents";
  doc.body.innerHTML =
    '<a href="#details" style="border:2px solid;padding:6px 12px">Details</a><a hidden>Hidden</a>';
  Object.defineProperty(doc, "fonts", { value: new win.EventTarget() });
  const root = doc.scrollingElement!;
  Object.defineProperties(root, {
    clientWidth: { value: 100 },
    clientHeight: { value: 100 },
  });
  const scroll = t.mock.method(root, "scrollBy", () => {});
  const target = doc.querySelector("a")!;
  doc.querySelector("[hidden]")!.getClientRects = () =>
    Object.assign([], { item: () => null });
  let y = 20;
  target.getBoundingClientRect = () => new win.DOMRect(10, y, 60, 30);
  target.getClientRects = () => {
    const rect = target.getBoundingClientRect();
    return Object.assign([rect], { item: () => rect });
  };
  doc.elementFromPoint = () => target;
  doc.elementsFromPoint = () => [target];

  const reports: { origin: string; data: unknown }[] = [];
  const parent = {
    postMessage(data: string, origin: string) {
      reports.push({ origin, data: JSON.parse(data) });
    },
  };
  Object.defineProperty(win, "parent", { value: parent });
  let tick: FrameRequestCallback | undefined;
  let time = 0;
  win.requestAnimationFrame = (callback) => {
    tick = callback;
    return 1;
  };
  win.cancelAnimationFrame = () => {
    tick = undefined;
  };
  vm.runInNewContext(bundle, {
    window: win,
    document: doc,
    URL,
    TextEncoder,
    HTMLAnchorElement: win.HTMLAnchorElement,
    HTMLAreaElement: win.HTMLAreaElement,
    SVGAElement: win.SVGAElement,
  });
  const send = (body: MessageBody) =>
    win.dispatchEvent(
      Object.assign(new win.Event("message"), {
        data: encodeMessage(nonce, body),
        origin: host,
        source: parent,
        ports: [],
      }),
    );
  const report = (body: MessageBody) => ({
    origin: host,
    data: { channel: "mokly-frame-probe", version: 5, nonce, ...body },
  });
  const assertReply = (request: MessageBody, reply: MessageBody) => {
    reports.length = 0;
    send(request);
    assert.deepEqual(reports, [report(reply)], request.type);
  };
  assertReply({ type: "hello" }, { type: "ready" });
  t.after(() => {
    send({ type: "dispose" });
  });
  return {
    assertReply,
    reports,
    report,
    doc,
    win,
    scroll,
    setY: (next: number) => {
      y = next;
    },
    flush() {
      const next = tick;
      tick = undefined;
      next?.((time += 17));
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

test("the probe checks the map and measures and scrolls numbered elements", (t) => {
  const fixture = probe(t);
  const { assertReply } = fixture;
  const box = { x: 10, y: 20, width: 60, height: 30 };
  assertReply(
    { type: "list-elements", requestId: 1, elements: [0] },
    { type: "error", requestId: 1, code: "invalid-boundary" },
  );
  assertReply(
    { type: "check-elements", requestId: 2, ...check, tagChecksum: 0 },
    { type: "error", requestId: 2, code: "invalid-boundary" },
  );
  assertReply(
    { type: "check-elements", requestId: 3, ...check },
    { type: "ack", requestId: 3 },
  );
  assertReply(
    { type: "list-elements", requestId: 4, elements: [1, 0] },
    {
      type: "element-boundaries",
      requestId: 4,
      boundaries: [
        { element: 0, boxes: [box] },
        { element: 1, boxes: [] },
      ],
    },
  );
  assertReply(
    { type: "measure-element", requestId: 5, element: 0 },
    {
      type: "box-model",
      requestId: 5,
      boxModel: {
        box,
        border: { top: 2, right: 2, bottom: 2, left: 2 },
        padding: { top: 6, right: 12, bottom: 6, left: 12 },
      },
    },
  );
  assertReply(
    { type: "measure-element", requestId: 6, element: 1 },
    { type: "box-model", requestId: 6, boxModel: null },
  );
  assertReply(
    { type: "scroll-to-element", requestId: 7, element: 2 },
    { type: "error", requestId: 7, code: "missing-instance" },
  );
  fixture.setY(105);
  assertReply(
    { type: "scroll-to-element", requestId: 8, element: 0 },
    { type: "ack", requestId: 8 },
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
  assert.deepEqual(reports, [
    report({ type: "hover", key: null, boxes: [], element: 0 }),
  ]);

  assertReply(
    { type: "check-elements", requestId: 2, ...check },
    { type: "ack", requestId: 2 },
  );
  assertReply(
    { type: "pick-elements", requestId: 3, active: true },
    { type: "ack", requestId: 3 },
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
    report({ type: "click", key: null, boxes: [], element: 0 }),
    report({ type: "pick-end", reason: "escape" }),
    report({ type: "hover", key: null, boxes: [] }),
  ]);
  assertReply(
    { type: "pick-elements", requestId: 4, active: true },
    { type: "ack", requestId: 4 },
  );
  assertReply(
    { type: "pick-elements", requestId: 5, active: false },
    { type: "ack", requestId: 5 },
  );
  assert.equal(fixture.pointer("click"), false);
});
