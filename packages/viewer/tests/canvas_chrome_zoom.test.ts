import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";

import { wheelZoom } from "@mokly/ui/canvas-stage";

import { bindChromeZoom } from "../src/shell/canvas_chrome_zoom.js";

import { unregisterDom } from "./dom_teardown.js";

before(() => GlobalRegistrator.register());
after(unregisterDom);

/**
 * A shell root that holds a panel and the canvas, with the chrome's zoom
 * bound on the root. `factors` records each zoom.
 */
function shell(shown = true) {
  const root = document.createElement("div");
  const panel = document.createElement("nav");
  const canvas = document.createElement("div");
  root.append(panel, canvas);
  document.body.append(root);
  const factors: number[] = [];
  const release = bindChromeZoom(root, {
    canvas,
    shown: () => shown,
    zoomBy: (factor) => factors.push(factor),
  });
  return { canvas, factors, panel, release, root };
}

/**
 * Dispatch a wheel event on an element and return it. happy-dom's
 * `WheelEvent` drops the modifier keys of its init, so the event takes them
 * as its own fields.
 */
function wheel(on: Element, init: WheelEventInit): WheelEvent {
  const { ctrlKey = false, metaKey = false, ...rest } = init;
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    ...rest,
  });
  Object.defineProperties(event, {
    ctrlKey: { value: ctrlKey },
    metaKey: { value: metaKey },
  });
  on.dispatchEvent(event);
  return event;
}

/** Dispatch one of WebKit's gesture events with its scale. */
function gesture(on: Element, type: string, scale: number): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { scale });
  on.dispatchEvent(event);
  return event;
}

test("the zoom wheel over a panel zooms the canvas, and the page does not zoom", (t) => {
  const { factors, panel, release } = shell();
  t.after(release);
  const pinch = wheel(panel, { ctrlKey: true, deltaY: -20 });
  const command = wheel(panel, { metaKey: true, deltaMode: 1, deltaY: 2 });
  assert.deepEqual(factors, [wheelZoom(1, -20), wheelZoom(1, 32)]);
  assert.equal(pinch.defaultPrevented, true);
  assert.equal(command.defaultPrevented, true);
});

test("a plain wheel over a panel keeps its default and zooms nothing", (t) => {
  const { factors, panel, release } = shell();
  t.after(release);
  const event = wheel(panel, { deltaY: 20 });
  assert.deepEqual(factors, []);
  assert.equal(event.defaultPrevented, false);
});

test("the zoom wheel over the canvas is the canvas's own, and a taken wheel is left", (t) => {
  const { canvas, factors, panel, release } = shell();
  t.after(release);
  const over = wheel(canvas, { ctrlKey: true, deltaY: -20 });
  assert.equal(over.defaultPrevented, false);
  const take = (event: Event) => event.preventDefault();
  panel.addEventListener("wheel", take);
  wheel(panel, { ctrlKey: true, deltaY: -20 });
  panel.removeEventListener("wheel", take);
  assert.deepEqual(factors, []);
});

test("while the canvas does not show, the page keeps its zoom", (t) => {
  const { factors, panel, release } = shell(false);
  t.after(release);
  const event = wheel(panel, { ctrlKey: true, deltaY: -20 });
  const pinch = gesture(panel, "gesturestart", 1);
  assert.deepEqual(factors, []);
  assert.equal(event.defaultPrevented, false);
  assert.equal(pinch.defaultPrevented, false);
});

test("Safari's pinch over a panel zooms the canvas by each step of its scale", (t) => {
  const { factors, panel, release } = shell();
  t.after(release);
  const events = [
    gesture(panel, "gesturestart", 1),
    gesture(panel, "gesturechange", 2),
    gesture(panel, "gesturechange", 3),
    gesture(panel, "gestureend", 3),
  ];
  assert.deepEqual(factors, [2, 1.5]);
  assert.deepEqual(
    events.map((event) => event.defaultPrevented),
    [true, true, true, true],
  );
});

test("the release removes every listener", () => {
  const { factors, panel, release } = shell();
  release();
  const event = wheel(panel, { ctrlKey: true, deltaY: -20 });
  gesture(panel, "gesturestart", 1);
  gesture(panel, "gesturechange", 2);
  assert.deepEqual(factors, []);
  assert.equal(event.defaultPrevented, false);
});

/** Dispatch a touch event with a number of fingers on the screen. */
function touch(on: Element, type: string, fingers: number): void {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, "touches", { value: { length: fingers } });
  on.dispatchEvent(event);
}

/**
 * A two-finger touch pinch over a panel, with WebKit's touch and gesture
 * events in one of two orders: Apple's documented order, where the
 * `gesturestart` comes before the second finger's `touchstart`, or the
 * second `touchstart` first. Returns the gesture events.
 */
function touchPinch(panel: Element, gestureFirst: boolean): Event[] {
  touch(panel, "touchstart", 1);
  if (!gestureFirst) touch(panel, "touchstart", 2);
  const events = [gesture(panel, "gesturestart", 1)];
  if (gestureFirst) touch(panel, "touchstart", 2);
  events.push(gesture(panel, "gesturechange", 2));
  events.push(gesture(panel, "gestureend", 2));
  touch(panel, "touchend", 1);
  touch(panel, "touchend", 0);
  return events;
}

for (const gestureFirst of [true, false])
  test(`a touch pinch over a panel keeps the page's zoom, and a trackpad pinch after it zooms the canvas (gesture ${gestureFirst ? "before" : "after"} the second touch)`, (t) => {
    const { factors, panel, release } = shell();
    t.after(release);
    const touched = touchPinch(panel, gestureFirst);
    assert.deepEqual(factors, []);
    assert.deepEqual(
      touched.map((event) => event.defaultPrevented),
      [false, false, false],
    );
    gesture(panel, "gesturestart", 1);
    gesture(panel, "gesturechange", 2);
    gesture(panel, "gestureend", 2);
    assert.deepEqual(factors, [2]);
  });
