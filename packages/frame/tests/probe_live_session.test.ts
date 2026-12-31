import assert from "node:assert/strict";
import test from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";

import { probeDocument, probeWire } from "./probe_element_wire_fixture.js";
import { liveProbe, liveStart, putLiveMap } from "./probe_live_fixture.js";

const key = "a".repeat(64);

test("a live session stops inspection without stopping canvas input or geometry", (t) => {
  const { doc, win } = probeDocument(t);
  doc.querySelector<HTMLTemplateElement>("template")!.content.textContent =
    JSON.stringify({ ranges: [[key, null]], links: [] });
  doc.body.innerHTML = `<!--mokly-instance:start id="r-0" instance="${key}"-->
    <button>Static view</button><!--mokly-instance:end id="r-0"-->`;
  putLiveMap(doc, {
    version: 1,
    module: "/static/mokly-generated/mokly.live/fixture.mjs",
    data: {},
  });
  const scroll: ScrollToOptions[] = [];
  t.mock.method(win, "scrollBy", (options: ScrollToOptions) =>
    scroll.push({ ...options }),
  );
  withMembers(doc, { hasFocus: () => false });
  const frame = probeWire(t, win, 11);
  frame.assertReply(
    { type: "highlight", requestId: 1, mode: "pick", keys: [key] },
    { type: "ack", requestId: 1 },
  );
  frame.assertReply(
    { type: "pick-elements", requestId: 2, active: true },
    { type: "ack", requestId: 2 },
  );
  frame.assertReply(
    { ...liveStart, requestId: 3 },
    { type: "ack", requestId: 3 },
  );
  doc.body.innerHTML = "<button>Live view</button>";
  const button = doc.querySelector("button")!;
  withMembers(doc, { elementFromPoint: () => button });
  let requestId = 3;
  for (const request of [
    { type: "list" },
    { type: "scroll-to", key },
    { type: "measure", key },
    { type: "highlight", keys: [key], mode: "highlight" },
    { type: "highlight", keys: [key], mode: "pick" },
    { type: "list-layers" },
    { type: "list-elements", elements: [1] },
    { type: "measure-element", element: 1 },
    { type: "scroll-to-element", element: 1 },
    { type: "pick-elements", active: true },
  ] as const) {
    requestId++;
    frame.assertReply(
      { ...request, requestId },
      { type: "error", requestId, code: "unavailable" },
    );
  }
  for (const request of [
    { type: "highlight", mode: "off", keys: [] },
    { type: "pick-elements", active: false },
    { type: "canvas-keys", keys: ["Escape"] },
    {
      type: "subscribe",
      events: [
        "hover",
        "click",
        "pick-end",
        "layers",
        "geometry",
        "canvas-pointer",
        "canvas-press",
        "canvas-key",
        "canvas-focus",
        "canvas-blur",
      ],
    },
  ] as const) {
    requestId++;
    frame.assertReply({ ...request, requestId }, { type: "ack", requestId });
  }
  requestId++;
  frame.assertReply(
    { type: "measure-content", requestId },
    { type: "content-box", requestId, contentBox: null },
  );
  frame.reports.length = 0;
  frame.send({ type: "scroll-by", deltaY: 52 });
  assert.deepEqual(scroll, [{ top: 52, behavior: "instant" }]);
  assert.deepEqual(frame.reports, []);

  for (const x of [4, 9]) {
    button.dispatchEvent(
      new win.PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: x,
        clientY: 5,
      }),
    );
    win.dispatchEvent(new win.Event("resize"));
    frame.flush();
  }
  assert.deepEqual(frame.reports, [
    frame.report({
      type: "canvas-pointer",
      x: 4,
      y: 5,
      scrollX: 0,
      scrollY: 0,
    }),
    frame.report({ type: "canvas-blur" }),
    frame.report({ type: "geometry" }),
    frame.report({
      type: "canvas-pointer",
      x: 9,
      y: 5,
      scrollX: 0,
      scrollY: 0,
    }),
    frame.report({ type: "geometry" }),
  ]);
  requestId++;
  frame.assertReply(
    { type: "inspect", requestId, on: true },
    { type: "ack", requestId },
  );
  frame.reports.length = 0;
  const press = new win.PointerEvent("pointerdown", {
    bubbles: true,
    cancelable: true,
    pointerType: "mouse",
    button: 0,
  });
  const click = new win.MouseEvent("click", {
    bubbles: true,
    cancelable: true,
  });
  button.dispatchEvent(press);
  button.dispatchEvent(click);
  assert.equal(press.defaultPrevented, true);
  assert.equal(click.defaultPrevented, true);
  button.dispatchEvent(
    new win.KeyboardEvent("keydown", {
      bubbles: true,
      key: "Escape",
      code: "Escape",
    }),
  );
  assert.deepEqual(frame.reports, [
    frame.report({ type: "canvas-press" }),
    frame.report({
      type: "canvas-key",
      key: "Escape",
      code: "Escape",
      shift: false,
      mod: null,
      repeat: false,
    }),
  ]);
});

test("live links use runtime markers instead of the static index and keep invalid identities native", async (t) => {
  const frame = liveProbe(t, "export async function start() {}");
  putLiveMap(frame.doc);
  frame.assertReply(liveStart, { type: "ack", requestId: 1 });
  assert.deepEqual(
    await frame.outcome,
    frame.report({ type: "live-state", state: "ready" }).data,
  );
  frame.assertReply(
    {
      type: "subscribe",
      requestId: 2,
      events: ["navigation", "external-link"],
    },
    { type: "ack", requestId: 2 },
  );
  frame.doc.body.innerHTML = `
    <a id="runtime" href="#portable" data-mokly-frame-probe-link="99" data-mokly-link="team/details#Section" data-mokly-target="Report.1">Details</a>
    <a id="index" href="#portable" data-mokly-frame-probe-link="0">Only index</a>
    <a id="path" href="#portable" data-mokly-link="../details">Relative path</a>
    <a id="fragment" href="#portable" data-mokly-link="details#123">Bad fragment</a>
    <a id="target" href="#portable" data-mokly-link="details" data-mokly-target="_bad">Bad target</a>
    <a id="external" href="https://example.test/docs">External</a>`;
  const activate = (id: string) => {
    const event = new frame.win.MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "isTrusted", { value: true });
    frame.doc.getElementById(id)!.dispatchEvent(event);
    return event.defaultPrevented;
  };
  frame.reports.length = 0;
  assert.equal(activate("runtime"), true);
  for (const invalid of ["index", "path", "fragment", "target"])
    assert.equal(activate(invalid), false, invalid);
  assert.equal(activate("external"), true);
  assert.deepEqual(frame.reports, [
    frame.report({
      type: "navigation",
      navigation: {
        screenPath: "team/details",
        fragment: "Section",
        target: { kind: "named", name: "Report.1" },
        activation: "primary",
      },
    }),
    frame.report({ type: "external-link", url: "https://example.test/docs" }),
  ]);
});
