import "./dom.js";

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { render } from "@testing-library/react";

import {
  CanvasCursors,
  type CanvasCursorPlace,
} from "../src/canvas-cursor/canvas-cursor.js";

/** A layer 1000px wide, whose tags are each 120px wide. */
function measured(t: TestContext) {
  t.mock.getter(
    HTMLElement.prototype,
    "clientWidth",
    function width(this: HTMLElement) {
      return this.classList.contains("mbk-canvas-cursors") ? 1000 : 0;
    },
  );
  t.mock.getter(
    HTMLElement.prototype,
    "offsetWidth",
    function width(this: HTMLElement) {
      return this.classList.contains("mbk-canvas-cursor-tag") ? 120 : 0;
    },
  );
}

const maya: CanvasCursorPlace = {
  id: "maya-tab",
  person: { color: 1, kind: "person", name: "Maya Chen" },
  x: 100,
  y: 40,
};

const claude = (x: number): CanvasCursorPlace => ({
  id: "claude-tab",
  person: { color: 2, kind: "agent", name: "Claude" },
  x,
  y: 60,
});

/** Each pointer's place, name and side, as the layer draws them. */
function drawn(layer: Element) {
  return [
    ...layer.querySelectorAll<HTMLElement>(".mbk-canvas-cursor-place"),
  ].map((place) => ({
    at: [place.style.left, place.style.top],
    flipped: place.hasAttribute("data-flip"),
    tag: place.querySelector(".mbk-canvas-cursor-tag")?.textContent,
  }));
}

test("a pointer's tag stands on its left where it would pass the stage's right edge", (t) => {
  measured(t);
  const { container, rerender } = render(
    <CanvasCursors cursors={[maya, claude(900)]} />,
  );
  const layer = container.firstElementChild;
  assert.ok(layer);
  assert.equal(layer.getAttribute("aria-hidden"), "true");
  // 900 + 15 + 120 passes the 1000px layer; 100 + 15 + 120 does not.
  assert.deepEqual(drawn(layer), [
    { at: ["100px", "40px"], flipped: false, tag: "Maya Chen" },
    { at: ["900px", "60px"], flipped: true, tag: "ClaudeAgent" },
  ]);
  rerender(<CanvasCursors cursors={[maya, claude(865)]} />);
  assert.deepEqual(drawn(layer), [
    { at: ["100px", "40px"], flipped: false, tag: "Maya Chen" },
    { at: ["865px", "60px"], flipped: false, tag: "ClaudeAgent" },
  ]);
});
