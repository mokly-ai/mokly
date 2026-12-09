import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { classifyLocalActivation } from "../src/adapters/same_origin_navigation.js";

import {
  inner,
  innerBox,
  repeatedBox,
  runtimeFixture,
} from "./probe_runtime_fixture.js";

function inspectFixture(t: TestContext, inspectElements = false) {
  const heard: string[] = [];
  const fixture = runtimeFixture(
    t,
    classifyLocalActivation,
    undefined,
    undefined,
    inspectElements,
    (doc) => {
      for (const type of ["pointerdown", "click", "auxclick"])
        doc.addEventListener(type, (event) => heard.push(event.type), true);
    },
  );
  const { doc, win } = fixture;
  const target = doc.querySelector('[data-box="inner"]')!;
  const dispatch = (node: Element, event: Event) => {
    node.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return {
    ...fixture,
    target,
    heard,
    press(node: Element, init: PointerEventInit) {
      return dispatch(
        node,
        new win.PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          ...init,
        }),
      );
    },
    click(node: Element, init: MouseEventInit = {}, type = "click") {
      return dispatch(
        node,
        new win.MouseEvent(type, { bubbles: true, cancelable: true, ...init }),
      );
    },
  };
}

test("Inspect stops unmodified primary presses and marked clicks before page capture and still reports them", (t) => {
  const { doc, win, runtime, target, heard, events, press, click } =
    inspectFixture(t);
  const laterWindowCapture = t.mock.fn();
  win.addEventListener("pointerdown", laterWindowCapture, true);
  win.addEventListener("click", laterWindowCapture, true);
  const link = doc.createElement("a");
  link.setAttribute("data-mokly-link", "details");
  target.before(link);
  runtime.__subscribe(["canvas-press", "click", "navigation"]);
  runtime.__inspect(true);

  for (const [name, init] of [
    ["mouse", { button: 0 }],
    ["touch", { pointerType: "touch" }],
    ["pen", { pointerType: "pen", button: 2 }],
    ["Alt", { altKey: true }],
  ] as const) {
    assert.equal(press(link, init), true, name);
    assert.deepEqual(events.splice(0), [{ type: "canvas-press" }], name);
  }
  for (const [name, init] of [
    ["pointer", { detail: 1, clientX: 25, clientY: 25 }],
    ["keyboard", {}],
    ["Alt", { altKey: true }],
  ] as const) {
    assert.equal(click(link, init), true, name);
    assert.deepEqual(
      events.splice(0),
      [{ type: "click", key: inner, boxes: [innerBox, repeatedBox] }],
      name,
    );
  }
  assert.deepEqual(heard, []);
  assert.equal(laterWindowCapture.mock.callCount(), 0);
});

test("Inspect leaves modified and middle input to the page and forwards marked activations", (t) => {
  const { doc, runtime, heard, events, press, click } = inspectFixture(t);
  const link = doc.createElement("a");
  doc.body.append(link);
  runtime.__subscribe(["navigation"]);
  runtime.__inspect(true);

  for (const [name, type, init, activation] of [
    ["Meta", "click", { metaKey: true }, "modified"],
    ["Ctrl", "click", { ctrlKey: true }, "modified"],
    ["Shift", "click", { shiftKey: true }, "modified"],
    ["middle", "auxclick", { button: 1 }, "middle"],
  ] as const) {
    assert.equal(press(link, init), false, name);
    assert.equal(click(link, init, type), false, name);
    assert.deepEqual(heard.splice(0), ["pointerdown", type], name);

    link.setAttribute("data-mokly-link", "details");
    assert.equal(click(link, init, type), true, name);
    assert.deepEqual(heard.splice(0), [type], name);
    assert.deepEqual(
      events.splice(0),
      [
        {
          type: "navigation",
          navigation: {
            screenPath: "details",
            target: { kind: "self" },
            activation,
          },
        },
      ],
      name,
    );
    link.removeAttribute("data-mokly-link");
  }
});

test("Inspect stops empty unsubscribed input across highlight, pick, and Escape changes", (t) => {
  const { doc, win, runtime, target, heard, events, press, click } =
    inspectFixture(t, true);
  const emptyPress = () => press(doc.body, {});
  const emptyClick = () => click(doc.body);
  assert.equal(emptyPress(), false);
  assert.equal(emptyClick(), false);
  assert.deepEqual(heard.splice(0), ["pointerdown", "click"]);

  runtime.__highlight([inner], "highlight");
  assert.equal(click(target), true);
  assert.deepEqual(heard, []);

  runtime.__inspect(true);
  assert.equal(
    click(target, { ctrlKey: true }),
    true,
    "highlight still active",
  );
  const assertStopped = (state: string) => {
    assert.equal(emptyPress(), true, state);
    assert.equal(emptyClick(), true, state);
  };
  assertStopped("highlight active");
  runtime.__highlight([], "off");
  assertStopped("highlight cleared");

  runtime.__checkElements({ count: 3, tagChecksum: 1615485600 });
  runtime.__pickElements(true);
  runtime.__inspect(false);
  assert.equal(click(target, { ctrlKey: true }), true, "pick still active");
  runtime.__inspect(true);
  assertStopped("pick active");
  runtime.__pickElements(false);
  assertStopped("pick cleared");
  runtime.__pickElements(true);
  doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape" }));
  assertStopped("pick ended by Escape");

  runtime.__subscribe(["canvas-key", "pick-end"]);
  doc.body.dispatchEvent(
    new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  assert.deepEqual(events, [{ type: "canvas-key", key: "escape" }]);
  assertStopped("Escape forwarded");
  assert.deepEqual(heard, []);
  runtime.__inspect(false);
  assert.equal(emptyPress(), false);
  assert.equal(emptyClick(), false);
});

test("Inspect leaves the other events of a gesture to the page", (t) => {
  const { win, runtime, target } = inspectFixture(t);
  runtime.__inspect(true);
  for (const type of [
    "pointerup",
    "dblclick",
    "keydown",
    "wheel",
    "gesturestart",
    "touchmove",
  ]) {
    const listener = t.mock.fn();
    target.addEventListener(type, listener);
    const event = new win.Event(type, { bubbles: true, cancelable: true });
    assert.equal(target.dispatchEvent(event), true, type);
    assert.equal(listener.mock.callCount(), 1, type);
  }
});
