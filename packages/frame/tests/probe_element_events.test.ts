import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import v8 from "node:v8";
import vm from "node:vm";

import { withMembers } from "../../../tests/helpers/document_members.js";

import { inner, runtimeFixture } from "./probe_runtime_fixture.js";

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
  withMembers(doc, { elementFromPoint: () => button });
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

test("hover and click name the element's session id before a layer list, and the list keeps it", (t) => {
  const fixture = elementEvents(t);
  const { runtime } = fixture;
  // The frame gives an element its id when it first reports it, from 1.
  const sessionEvents = instanceEvents.map((event) => ({
    ...event,
    element: 1,
  }));
  const before = fixture.pointBoth();
  const listed = runtime
    .__listLayers()
    .layers.map(([element, tag]) => [element, tag]);
  assert.deepEqual(
    { before, listed, after: fixture.pointBoth() },
    {
      before: sessionEvents,
      listed: [
        [1, "button"],
        [2, "a"],
      ],
      after: sessionEvents,
    },
  );
});

test("a click names the clicked element by its session id after the page changes", (t) => {
  const fixture = elementEvents(t);
  const { doc, runtime, button, changed, events } = fixture;
  const id = runtime.__listLayers().layers[0]![0];
  const banner = doc.createElement("aside");
  button.before(banner);
  changed();
  button.addEventListener("click", () => {
    banner.remove();
    changed();
  });

  fixture.point("click", 25, button);
  assert.deepEqual(events, [
    { type: "click", key: inner, boxes: [buttonBox], element: id },
  ]);
  assert.equal(banner.isConnected, false);
  assert.deepEqual(runtime.__elementBoxModel(id)!.box, buttonBox);
});

test("a failed measurement still reports the page change of its frame", (t) => {
  const fixture = elementEvents(t);
  const { runtime, events, doc, win, button } = fixture;
  const many = Array.from(
    { length: 65 },
    (_, index) => new win.DOMRect(20 + index * 2, 20, 1, 20),
  );
  button.getClientRects = () =>
    Object.assign(many, { item: (index: number) => many[index] ?? null });
  const limit = { type: "error", code: "limit" };
  runtime.__subscribe(["hover", "geometry", "layers"]);

  fixture.changed();
  fixture.point("pointermove", 25, button);
  fixture.flush();
  assert.deepEqual(events, [limit, { type: "geometry" }, { type: "layers" }]);

  // The change goes out once, and the kept error comes with each hover.
  events.length = 0;
  fixture.point("pointermove", 25, button);
  fixture.flush();
  assert.deepEqual(events, [limit]);

  // A highlight measures in a frame without a pointer.
  const one = new win.DOMRect(10, 20, 40, 20);
  button.getClientRects = () => Object.assign([one], { item: () => one });
  runtime.__highlight([inner], "highlight");
  button.getClientRects = () =>
    Object.assign(many, { item: (index: number) => many[index] ?? null });
  events.length = 0;
  doc.dispatchEvent(new win.Event("scroll"));
  fixture.flush();
  assert.deepEqual(events, [limit, { type: "geometry" }]);
});

/**
 * Hover an element, let a script remove it, and hover the button: a weak
 * reference to the removed element. No layer list runs, as in Browse. The
 * hit test of the button comes from the fixture, because a closure made here
 * would share this scope and keep the element alive.
 */
function hoverRemovedElement(
  fixture: ReturnType<typeof elementEvents>,
): WeakRef<Element> {
  const { doc } = fixture;
  const hitButton = doc.elementFromPoint;
  const banner = doc.createElement("aside");
  doc.body.append(banner);
  fixture.changed();
  withMembers(doc, { elementFromPoint: () => banner });
  fixture.point("pointermove");
  fixture.flush();
  banner.remove();
  fixture.changed();
  withMembers(doc, { elementFromPoint: hitButton });
  fixture.point("pointermove");
  fixture.flush();
  return new WeakRef(banner);
}

test("a hovered element that leaves the page stays unreachable through its session id", async (t) => {
  const fixture = elementEvents(t);
  const removed = hoverRemovedElement(fixture);
  const hovered = fixture.events.flatMap((event) =>
    event.type === "hover" ? [event.element] : [],
  );
  await new Promise((resolve) => setImmediate(resolve));
  v8.setFlagsFromString("--expose-gc");
  (vm.runInNewContext("gc") as () => void)();
  assert.deepEqual(
    { hovered, collected: removed.deref() === undefined },
    { hovered: [1, 2], collected: true },
  );
});
