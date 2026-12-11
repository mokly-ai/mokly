import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { inner, runtimeFixture } from "./probe_runtime_fixture.js";

const check = { count: 2, tagChecksum: 3117696568 };
const buttonBox = { x: 10, y: 20, width: 40, height: 20 };

function elementEvents(t: TestContext) {
  const fixture = runtimeFixture(
    t,
    undefined,
    { ranges: [[inner, null]], links: [] },
    undefined,
    true,
  );
  const { doc, win, runtime, environment } = fixture;
  doc.body.innerHTML = `<!--mokly-instance:start id="r-0" instance="${inner}"-->
    <button data-box="button">Button</button>
    <!--mokly-instance:end id="r-0"--><a data-box="link">Link</a>`;
  const button = doc.querySelector("button")!;
  const link = doc.querySelector("a")!;
  for (const [node, x] of [
    [button, 10],
    [link, 100],
  ] as const) {
    node.setAttribute("style", "border: 0 solid; padding: 0");
    const rect = new win.DOMRect(x, 20, 40, 20);
    node.getClientRects = () => Object.assign([rect], { item: () => rect });
    node.getBoundingClientRect = () => rect;
  }
  doc.elementFromPoint = () => button;
  const pending: MutationRecord[] = [];
  t.mock.method(environment.MutationObserver.prototype, "takeRecords", () =>
    pending.splice(0),
  );
  const changed = () =>
    pending.push({
      type: "childList",
      target: doc.body,
      addedNodes: doc.body.childNodes,
      removedNodes: doc.createDocumentFragment().childNodes,
      previousSibling: null,
      nextSibling: null,
      attributeName: null,
      attributeNamespace: null,
      oldValue: null,
    });
  runtime.__subscribe(["hover", "click"]);
  return {
    ...fixture,
    button,
    link,
    changed,
    pointBoth() {
      fixture.events.length = 0;
      fixture.point("pointermove", 25, button);
      fixture.flush();
      fixture.point("click", 25, button);
      return fixture.events.filter(
        ({ type }) => type === "hover" || type === "click",
      );
    },
  };
}

const instanceEvents = [
  { type: "hover", key: inner, boxes: [buttonBox] },
  { type: "click", key: inner, boxes: [buttonBox] },
];
const numberedEvents = instanceEvents.map((event) => ({
  ...event,
  element: 0,
}));

test("element hover and click omit numbers until a runtime check passes", (t) => {
  const fixture = elementEvents(t);
  assert.deepEqual(fixture.pointBoth(), instanceEvents);
  fixture.runtime.__checkElements(check);
  assert.deepEqual(fixture.pointBoth(), numberedEvents);
});

test("a layer list makes hover and click name session ids until the next map check", (t) => {
  const fixture = elementEvents(t);
  const { runtime } = fixture;
  const button = runtime.__listLayers().layers[0]![0];
  const sessionEvents = instanceEvents.map((event) => ({
    ...event,
    element: button,
  }));
  const listed = fixture.pointBoth();
  runtime.__checkElements(check);
  const checked = fixture.pointBoth();
  runtime.__listLayers();
  assert.deepEqual(
    { listed, checked, relisted: fixture.pointBoth() },
    { listed: sessionEvents, checked: numberedEvents, relisted: sessionEvents },
  );
});

test("a failed runtime check removes element numbers from hover and click", (t) => {
  const fixture = elementEvents(t);
  fixture.runtime.__checkElements(check);
  assert.deepEqual(fixture.pointBoth(), numberedEvents);
  assert.throws(
    () => fixture.runtime.__checkElements({ ...check, tagChecksum: 0 }),
    (error) => error === "invalid-boundary",
  );
  assert.deepEqual(fixture.pointBoth(), instanceEvents);
  fixture.runtime.__checkElements(check);
  assert.deepEqual(fixture.pointBoth(), numberedEvents);
});

test("a runtime check rejected by markers clears the accepted element check", (t) => {
  const fixture = elementEvents(t);
  const { doc, runtime, changed } = fixture;
  runtime.__checkElements(check);
  const marker = doc.body.firstChild!;
  doc.body.removeChild(marker);
  changed();
  assert.throws(
    () => runtime.__checkElements(check),
    (error) => error === "invalid-boundary",
  );
  doc.body.prepend(marker);
  changed();
  assert.deepEqual(fixture.pointBoth(), instanceEvents);
});

test("element events follow the last passed count and tag checksum as the page changes", (t) => {
  const fixture = elementEvents(t);
  const { doc, runtime, link, changed } = fixture;
  runtime.__checkElements(check);
  const banner = doc.createElement("aside");
  doc.body.prepend(banner);
  changed();
  assert.deepEqual(fixture.pointBoth(), instanceEvents);
  banner.remove();
  changed();
  assert.deepEqual(fixture.pointBoth(), numberedEvents);

  const paragraph = doc.createElement("p");
  link.replaceWith(paragraph);
  changed();
  assert.deepEqual(fixture.pointBoth(), instanceEvents);
  paragraph.replaceWith(link);
  changed();
  assert.deepEqual(fixture.pointBoth(), numberedEvents);
});

test("a click that removes an inserted banner reports no element number", (t) => {
  const fixture = elementEvents(t);
  const { doc, runtime, button, changed, events } = fixture;
  runtime.__checkElements(check);
  const banner = doc.createElement("aside");
  button.before(banner);
  changed();
  button.addEventListener("click", () => {
    banner.remove();
    changed();
  });

  fixture.point("click", 25, button);
  assert.deepEqual(events, [{ type: "click", key: inner, boxes: [buttonBox] }]);
  assert.equal(banner.isConnected, false);
  runtime.__checkElements(check);
  assert.deepEqual(runtime.__elementBoxModel(0)!.box, buttonBox);
});

test("an element pick stops an unverified numbered click without emitting a click", (t) => {
  const fixture = elementEvents(t);
  const { doc, runtime, link, changed, events } = fixture;
  const clicked = t.mock.fn();
  link.addEventListener("click", clicked);
  runtime.__checkElements(check);
  runtime.__pickElements(true);
  doc.body.prepend(doc.createElement("aside"));
  changed();
  doc.elementFromPoint = () => link;

  assert.equal(fixture.point("click", 150, link), true);
  assert.equal(clicked.mock.callCount(), 0);
  assert.deepEqual(events, []);
});
