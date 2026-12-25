/** The least scroll that brings an element into view in its own scroller. */

import assert from "node:assert/strict";
import test from "node:test";

import { scrollToNearestWithin } from "../src/shell/scroll_within.js";

import { registerDom } from "./canvas_frame_fixture.js";

/** The scroller stands at 1000px of the page, and its view is 100px long. */
const PLACE = 1000;
const VIEW = 100;

interface Case {
  name: string;
  /** The element's place in the content, and its length. */
  at: number;
  length: number;
  /** The scroller's offset before and after the scroll. */
  from: number;
  to: number;
  margin?: string;
  /** The scale at which a host draws the scroller. */
  scale?: number;
  padding?: string;
}

const CASES: readonly Case[] = [
  { name: "in view", at: 220, length: 20, from: 200, to: 200 },
  { name: "before the view", at: 150, length: 20, from: 200, to: 150 },
  { name: "partly before the view", at: 190, length: 20, from: 200, to: 190 },
  { name: "after the view", at: 400, length: 20, from: 200, to: 320 },
  { name: "partly after the view", at: 290, length: 20, from: 200, to: 210 },
  { name: "fills the view", at: 150, length: 300, from: 200, to: 200 },
  { name: "larger, before the view", at: 0, length: 150, from: 200, to: 50 },
  { name: "larger, after the view", at: 350, length: 150, from: 200, to: 350 },
  {
    name: "before the view, with a margin and a padding",
    at: 150,
    length: 20,
    from: 200,
    to: 130,
    margin: "5px",
    padding: "15px",
  },
  {
    name: "after the view, with a margin and a padding",
    at: 400,
    length: 20,
    from: 200,
    to: 340,
    margin: "5px",
    padding: "15px",
  },
  {
    name: "after the view, drawn at half its size",
    at: 400,
    length: 20,
    from: 200,
    to: 340,
    margin: "5px",
    padding: "15px",
    scale: 0.5,
  },
];

for (const axis of ["vertical", "sideways"] as const)
  test(`an element scrolls ${axis} the least distance into its scroller's view`, (t) => {
    registerDom(t);
    const vertical = axis === "vertical";
    const [start, end] = vertical ? ["top", "bottom"] : ["left", "right"];
    /** A box that stands and measures so along the axis. */
    const box = (at: number, length: number) =>
      vertical ? new DOMRect(0, at, 0, length) : new DOMRect(at, 0, length, 0);
    for (const item of CASES) {
      const scroller = document.createElement("div");
      const element = document.createElement("div");
      scroller.append(element);
      document.body.append(scroller);
      const offset = vertical ? "scrollTop" : "scrollLeft";
      scroller[offset] = item.from;
      t.mock.getter(
        scroller,
        vertical ? "clientHeight" : "clientWidth",
        () => VIEW,
      );
      t.mock.getter(
        scroller,
        vertical ? "offsetHeight" : "offsetWidth",
        () => VIEW,
      );
      const { scale = 1 } = item;
      scroller.getBoundingClientRect = () => box(PLACE, VIEW * scale);
      element.getBoundingClientRect = () =>
        box(PLACE + (item.at - scroller[offset]) * scale, item.length * scale);
      for (const side of [start, end]) {
        if (item.margin)
          element.style.setProperty(`scroll-margin-${side}`, item.margin);
        if (item.padding)
          scroller.style.setProperty(`scroll-padding-${side}`, item.padding);
      }
      scrollToNearestWithin(scroller, element);
      assert.equal(scroller[offset], item.to, item.name);
    }
  });

test("an element out of view in both directions scrolls in one call, and one without a box does not scroll", (t) => {
  registerDom(t);
  const scroller = document.createElement("div");
  const element = document.createElement("div");
  scroller.append(element);
  const scrolls = t.mock.method(scroller, "scrollBy", () => {});
  scroller.getBoundingClientRect = () => new DOMRect(100, 100, 0, 0);
  // As in a browser, an element without a box measures an empty rectangle.
  let boxes = [new DOMRect(70, 60, 10, 10)];
  t.mock.method(element, "getClientRects", () => boxes);
  t.mock.method(
    element,
    "getBoundingClientRect",
    () => boxes[0] ?? new DOMRect(),
  );
  scrollToNearestWithin(scroller, element);
  boxes = [];
  scrollToNearestWithin(scroller, element);
  assert.deepEqual(
    scrolls.mock.calls.map((call) => call.arguments),
    [[{ left: -20, top: -30 }]],
  );
});
