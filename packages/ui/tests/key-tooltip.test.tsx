import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import { CanvasZoomPill } from "../src/canvas-zoom-pill/canvas-zoom-pill.js";
import type { KeyHints } from "../src/key-tooltip/key-tooltip.js";
import { PanelTabs } from "../src/panel-tabs/panel-tabs.js";

const ZOOM_KEYS: KeyHints<"actualSize" | "fit" | "zoomIn" | "zoomOut"> = {
  keys: {
    actualSize: ["Shift+0"],
    fit: ["Shift+1"],
    zoomIn: ["+", "="],
    zoomOut: ["-"],
  },
  platform: "other",
  singleKeys: true,
};

function pill(keyHints = ZOOM_KEYS) {
  const pressed: string[] = [];
  render(
    <CanvasZoomPill
      keyHints={keyHints}
      onActualSize={() => pressed.push("100%")}
      onFit={() => {}}
      onZoomIn={() => {}}
      onZoomOut={() => {}}
      zoom={0.38}
    />,
  );
  return pressed;
}

/** The text of each shown tooltip, its name and its caps. */
function tooltips(): string[] {
  return [...document.querySelectorAll(".mbk-key-tip")].map((tip) =>
    [...tip.childNodes].map((node) => node.textContent).join("|"),
  );
}

test("a mouse or pen hover shows the control's name and its first key, and leaving hides it", () => {
  pill();
  const zoomIn = screen.getByRole("button", { name: "Zoom in" });
  fireEvent.pointerEnter(zoomIn, { pointerType: "mouse" });
  assert.deepEqual(tooltips(), ["Zoom in|+"]);
  const tip = document.querySelector(".mbk-key-tip");
  assert.equal(tip?.getAttribute("aria-hidden"), "true");
  fireEvent.pointerLeave(zoomIn);
  assert.deepEqual(tooltips(), []);
  // A touch has no hover.
  fireEvent.pointerEnter(zoomIn, { pointerType: "touch" });
  assert.deepEqual(tooltips(), []);
  // A pen is a fine pointer that hovers too.
  fireEvent.pointerEnter(zoomIn, { pointerType: "pen" });
  assert.deepEqual(tooltips(), ["Zoom in|+"]);
});

test("keyboard focus shows the tooltip, and blur, Escape and a press hide it", () => {
  pill();
  const fit = screen.getByRole("button", { name: "Fit" });
  act(() => fit.focus());
  assert.deepEqual(tooltips(), ["Fit|Shift1"]);
  act(() => fit.blur());
  assert.deepEqual(tooltips(), []);
  act(() => fit.focus());
  fireEvent.keyDown(fit, { key: "Escape" });
  assert.deepEqual(tooltips(), []);
  fireEvent.pointerEnter(fit, { pointerType: "mouse" });
  fireEvent.pointerDown(fit);
  assert.deepEqual(tooltips(), []);
});

test("each zoom control names all its keys in aria-keyshortcuts", () => {
  pill();
  const shortcut = (name: string) =>
    screen.getByRole("button", { name }).getAttribute("aria-keyshortcuts");
  assert.equal(shortcut("Zoom out"), "-");
  assert.equal(shortcut("Zoom to 100%, now 38%"), "Shift+0");
  assert.equal(shortcut("Zoom in"), "Plus =");
  assert.equal(shortcut("Fit"), "Shift+1");
});

test("the zoom level is the Zoom to 100% button, which names the zoom", () => {
  const pressed = pill();
  const level = screen.getByRole("button", { name: "Zoom to 100%, now 38%" });
  assert.equal(level.textContent, "38%");
  fireEvent.click(level);
  assert.deepEqual(pressed, ["100%"]);
  fireEvent.pointerEnter(level, { pointerType: "mouse" });
  assert.deepEqual(tooltips(), ["Zoom to 100%|Shift0"]);
});

test("without keys an icon button still names itself, and a named control shows no tooltip", () => {
  render(
    <CanvasZoomPill
      onFit={() => {}}
      onZoomIn={() => {}}
      onZoomOut={() => {}}
      zoom={1}
    />,
  );
  const zoomOut = screen.getByRole("button", { name: "Zoom out" });
  assert.equal(zoomOut.hasAttribute("title"), false);
  assert.equal(zoomOut.hasAttribute("aria-keyshortcuts"), false);
  fireEvent.pointerEnter(zoomOut, { pointerType: "mouse" });
  assert.deepEqual(tooltips(), ["Zoom out"]);
  fireEvent.pointerLeave(zoomOut);
  fireEvent.pointerEnter(screen.getByRole("button", { name: "Fit" }), {
    pointerType: "mouse",
  });
  assert.deepEqual(tooltips(), []);
});

test("a tab names its key below itself, on an Apple platform with its letter", () => {
  render(
    <PanelTabs
      keyHints={{
        keys: { browse: ["b"], inspect: ["i"] },
        platform: "apple",
        singleKeys: true,
      }}
      onSelect={() => {}}
      panelId={(tab) => `panel-${tab}`}
      selected="browse"
      tabId={(tab) => `tab-${tab}`}
      tabs={[
        { id: "browse", label: "Browse" },
        { id: "inspect", label: "Inspect" },
      ]}
    />,
  );
  const inspect = screen.getByRole("tab", { name: "Inspect" });
  assert.equal(inspect.getAttribute("aria-keyshortcuts"), "i");
  fireEvent.pointerEnter(inspect, { pointerType: "mouse" });
  assert.deepEqual(tooltips(), ["Inspect|I"]);
  // The tooltip stands beside the tab, so the tab's own text stays its name.
  assert.equal(inspect.textContent, "Inspect");
  assert.equal(
    document.querySelector(".mbk-key-tip")?.getAttribute("data-side"),
    "below",
  );
});
