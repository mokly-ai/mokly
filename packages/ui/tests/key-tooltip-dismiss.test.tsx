/**
 * The dismissal of a key tooltip: the pointer can move onto it, Escape hides
 * it wherever focus is without taking the key, and at most one shows in a
 * document.
 */
import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { CanvasZoomPill } from "../src/canvas-zoom-pill/canvas-zoom-pill.js";
import { hideKeyTooltips } from "../src/key-tooltip/key-tooltip.js";

function pill() {
  render(
    <CanvasZoomPill
      keyHints={{
        keys: { fit: ["Shift+1"], zoomIn: ["+", "="] },
        platform: "other",
        singleKeys: true,
      }}
      onFit={() => {}}
      onZoomIn={() => {}}
      onZoomOut={() => {}}
      zoom={1}
    />,
  );
  return {
    fit: screen.getByRole("button", { name: "Fit" }),
    zoomIn: screen.getByRole("button", { name: "Zoom in" }),
  };
}

/** The text of each shown tooltip, its name and its caps. */
function tooltips(): string[] {
  return [...document.querySelectorAll(".mbk-key-tip")].map((tip) =>
    [...tip.childNodes].map((node) => node.textContent).join("|"),
  );
}

test("a hovered tooltip stays while the pointer moves onto it, and hides when the pointer leaves it", () => {
  const { zoomIn } = pill();
  fireEvent.pointerEnter(zoomIn, { pointerType: "mouse" });
  const tip = document.querySelector(".mbk-key-tip");
  assert.ok(tip);
  fireEvent.pointerLeave(zoomIn, { relatedTarget: tip });
  assert.deepEqual(tooltips(), ["Zoom in|+"]);
  fireEvent.pointerLeave(tip, { relatedTarget: document.body });
  assert.deepEqual(tooltips(), []);
});

test("Escape hides a hovered tooltip wherever focus is, and leaves the key to the page", () => {
  const { zoomIn } = pill();
  const elsewhere = document.createElement("button");
  document.body.append(elsewhere);
  const heard: boolean[] = [];
  const listener = (event: KeyboardEvent) => heard.push(event.defaultPrevented);
  document.addEventListener("keydown", listener);
  try {
    act(() => elsewhere.focus());
    fireEvent.pointerEnter(zoomIn, { pointerType: "mouse" });
    assert.deepEqual(tooltips(), ["Zoom in|+"]);
    fireEvent.keyDown(elsewhere, { key: "Escape" });
    assert.deepEqual(tooltips(), []);
    assert.deepEqual(heard, [false]);
  } finally {
    document.removeEventListener("keydown", listener);
    elsewhere.remove();
  }
});

test("at most one key tooltip shows in a document, and hideKeyTooltips hides it", () => {
  const { fit, zoomIn } = pill();
  act(() => fit.focus());
  assert.deepEqual(tooltips(), ["Fit|Shift1"]);
  fireEvent.pointerEnter(zoomIn, { pointerType: "mouse" });
  assert.deepEqual(tooltips(), ["Zoom in|+"]);
  act(() => hideKeyTooltips(document));
  assert.deepEqual(tooltips(), []);
});
