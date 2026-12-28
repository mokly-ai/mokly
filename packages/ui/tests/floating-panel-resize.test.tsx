import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import {
  FloatingPanel,
  type FloatingPanelResize,
  type FloatingPanelSheet,
} from "../src/floating-panel/floating-panel.js";

import { assertSameElement } from "./dom-assertions.js";

const SHEET: FloatingPanelSheet = {
  expanded: false,
  onClose() {},
  onExpandedChange() {},
  open: false,
};

const PRIMARY = { button: 0, isPrimary: true, pointerId: 3 };

/** A right panel, 312px wide by default, whose separator records each report into `calls`. */
function rightPanel(
  calls: unknown[][],
  interactive = true,
  width = 312,
  maximum = 480,
) {
  const resize: FloatingPanelResize = {
    maximum,
    minimum: 240,
    onResizing: (resizing) => calls.push(["resizing", resizing]),
    onWidth: (width) => calls.push(["width", width]),
    onWidthCommit: (width) => calls.push(["commit", width]),
    onWidthReset: () => calls.push(["reset"]),
    startingWidth: 312,
    width,
  };
  return (
    <FloatingPanel
      interactive={interactive}
      label="Panel"
      noun="panel"
      resize={resize}
      sheet={SHEET}
      side="right"
    />
  );
}

function separator(): HTMLElement {
  return screen.getByRole("separator", { name: "Resize panel" });
}

test("the right panel's separator names its range, and a move to the left widens the panel", () => {
  const calls: unknown[][] = [];
  render(rightPanel(calls));
  const handle = separator();
  assert.equal(
    screen
      .getByRole("region", { name: "Panel" })
      .getAttribute("data-resize-ready"),
    "",
  );
  assert.deepEqual(
    ["aria-valuemin", "aria-valuemax", "aria-valuenow", "class"].map((name) =>
      handle.getAttribute(name),
    ),
    ["240", "480", "312", "mbk-panel-resize mbk-reset"],
  );
  // The separator names the panel that it resizes.
  assert.equal(
    handle.getAttribute("aria-controls"),
    screen.getByRole("region", { name: "Panel" }).id,
  );
  assert.notEqual(handle.getAttribute("aria-controls"), "");
  for (const key of ["ArrowLeft", "ArrowRight", "Home", "End"])
    fireEvent.keyDown(handle, { key });
  Object.assign(handle, {
    hasPointerCapture: () => true,
    releasePointerCapture() {},
    setPointerCapture() {},
  });
  fireEvent.pointerDown(handle, { ...PRIMARY, clientX: 900 });
  fireEvent.pointerMove(handle, { ...PRIMARY, clientX: 860 });
  fireEvent.pointerMove(handle, { ...PRIMARY, clientX: 1000 });
  fireEvent.pointerUp(handle, PRIMARY);
  fireEvent.doubleClick(handle);
  assert.deepEqual(calls, [
    ["width", 328],
    ["commit", 328],
    ["width", 296],
    ["commit", 296],
    ["width", 240],
    ["commit", 240],
    ["width", 480],
    ["commit", 480],
    ["resizing", true],
    ["width", 352],
    ["width", 212],
    ["resizing", false],
    ["commit", 240],
    ["reset"],
  ]);
});

test("a static right panel, or one whose bounds leave no range, draws the picture of its grip, and a panel without resize draws none", () => {
  const { container, rerender } = render(rightPanel([], false));
  assertSameElement(screen.queryByRole("separator"), null);
  // A shell too narrow for the panel's range: the minimum is the maximum.
  rerender(rightPanel([], true, 240, 240));
  assertSameElement(screen.queryByRole("separator"), null);
  assert.equal(
    container
      .querySelector("[data-mokly-panel-resize]")
      ?.getAttribute("aria-hidden"),
    "true",
  );
  rerender(<FloatingPanel noun="panel" sheet={SHEET} side="right" />);
  assertSameElement(container.querySelector("[data-mokly-panel-resize]"), null);
  assert.equal(
    container
      .querySelector("[data-floating-panel]")
      ?.getAttribute("data-resize-ready"),
    null,
  );
});

test("a press without a move keeps no width, and a separator that leaves during a drag ends it", () => {
  const calls: unknown[][] = [];
  const { rerender } = render(rightPanel(calls));
  const capture = {
    hasPointerCapture: () => true,
    releasePointerCapture() {},
    setPointerCapture() {},
  };
  Object.assign(separator(), capture);
  fireEvent.pointerDown(separator(), { ...PRIMARY, clientX: 900 });
  fireEvent.pointerMove(separator(), { ...PRIMARY, clientX: 900.4 });
  fireEvent.pointerUp(separator(), PRIMARY);
  assert.deepEqual(calls.splice(0), [
    ["resizing", true],
    ["resizing", false],
  ]);
  Object.assign(separator(), capture);
  fireEvent.pointerDown(separator(), { ...PRIMARY, clientX: 900 });
  fireEvent.pointerMove(separator(), { ...PRIMARY, clientX: 880 });
  // The host shows the dragged width, then the panel turns static.
  rerender(rightPanel(calls, true, 332));
  rerender(rightPanel(calls, false, 332));
  assert.deepEqual(calls, [
    ["resizing", true],
    ["width", 332],
    ["resizing", false],
    ["commit", 332],
  ]);
});
