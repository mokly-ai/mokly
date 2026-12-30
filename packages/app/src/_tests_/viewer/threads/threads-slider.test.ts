import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanup, fireEvent, screen } from "@testing-library/react";

import { drawn } from "./threads-panel-fixtures";

/*
 * The slider between the Threads panel and the package's catalogue.
 */

test("the slider stands only over the package's catalogue, moves by key, keeps its height on this device, and a double-click gives it back", async (t) => {
  await drawn(t);
  assert.equal(screen.queryByRole("separator"), null);
  cleanup();
  t.mock.getter(HTMLElement.prototype, "offsetHeight", () => 300);
  await drawn(t, { source: "package" });
  const slider = screen.getByRole("separator", { name: "Resize threads" });
  const panel = screen.getByTestId("threads-panel");
  assert.equal(panel.style.maxHeight, "");
  fireEvent.keyDown(slider, { key: "ArrowDown" });
  const whole = 900 - 64;
  const share = Number(localStorage.getItem("mokly.threads-share"));
  assert.equal(Math.round(share * whole), 316);
  assert.equal(panel.style.maxHeight, "none");
  assert.equal(
    slider.getAttribute("aria-valuenow"),
    String(Math.round((316 / whole) * 100)),
  );
  fireEvent.doubleClick(slider);
  assert.equal(localStorage.getItem("mokly.threads-share"), null);
  assert.equal(panel.style.maxHeight, "");
});

test("a panel with fewer than three rows says its drawn height, moves by the step, and keeps no height at its bound", async (t) => {
  // The head and the default branch alone, as the stylesheet draws them.
  const [head, rows] = [44, 43];
  let panel = head + rows;
  t.mock.getter(
    HTMLElement.prototype,
    "offsetHeight",
    function (this: HTMLElement) {
      return this.tagName === "UL" ? rows : panel;
    },
  );
  t.mock.getter(Element.prototype, "scrollHeight", () => rows);
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      return new DOMRect(0, this.tagName === "UL" ? head : 0);
    },
  );
  await drawn(t, { source: "package", state: { status: "ready", value: [] } });
  const slider = screen.getByRole("separator", { name: "Resize threads" });
  const whole = 900 - 64;
  const share = String(Math.round(((head + rows) / whole) * 100));
  assert.equal(slider.getAttribute("aria-valuemin"), share);
  assert.equal(slider.getAttribute("aria-valuenow"), share);
  for (const key of ["ArrowUp", "Home"]) {
    fireEvent.keyDown(slider, { key });
    assert.equal(localStorage.getItem("mokly.threads-share"), null, key);
  }
  for (const [key, height] of [
    ["ArrowDown", head + rows + 16],
    ["ArrowDown", head + rows + 32],
    ["Home", head + rows],
  ] as const) {
    fireEvent.keyDown(slider, { key });
    panel = height;
    const kept = Number(localStorage.getItem("mokly.threads-share"));
    assert.equal(Math.round(kept * whole), height, key);
    assert.equal(slider.getAttribute("aria-valuemin"), share, key);
  }
});

test("a move starts at the height that the page draws, also after the bound under a kept share moved", async (t) => {
  let panel = 300;
  t.mock.getter(HTMLElement.prototype, "offsetHeight", () => panel);
  await drawn(t, { source: "package" });
  const slider = screen.getByRole("separator", { name: "Resize threads" });
  const whole = 900 - 64;
  const kept = () =>
    Math.round(Number(localStorage.getItem("mokly.threads-share")) * whole);
  panel = 200;
  fireEvent.keyDown(slider, { key: "ArrowDown" });
  assert.equal(kept(), 216);
  Object.assign(HTMLElement.prototype, {
    setPointerCapture: () => undefined,
    hasPointerCapture: () => false,
  });
  panel = 250;
  const press = { pointerId: 1, isPrimary: true, button: 0 };
  fireEvent.pointerDown(slider, { ...press, clientY: 100 });
  fireEvent.pointerMove(slider, { ...press, clientY: 130 });
  fireEvent.pointerUp(slider, { ...press, clientY: 130 });
  assert.equal(kept(), 280);
});
