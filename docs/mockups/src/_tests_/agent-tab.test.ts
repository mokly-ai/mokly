/**
 * The agents panel on the cloud's Agent tab of the viewer's right panel, in
 * place of the embedded layout's side panel. Every drawing of the panel
 * shows the right panel on its Agent tab, after Inspect and Changes, with
 * the cloud's content in the tab's host slot, so that content keeps the
 * cloud's own focus marks, and the side panel stays empty. A phone draws
 * the tab in the panel's open sheet, except in the drawing of the closed
 * sheet, and its dock names the Agent tab. A ready viewer lists the Agent
 * tab while Inspect shows. The bar's Agent control only opens the tab, so it
 * reports itself pressed exactly while the tab shows.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { situationStatePaths } from "./product-situations";
import { agentPanelSituations } from "./situations/agent-panel";

type Node = DefaultTreeAdapterMap["node"];

/** Every drawing of the agents panel, in the inventory's order. */
const panelPages = agentPanelSituations.flatMap((situation) =>
  situationStatePaths(situation),
);

/** The drawing whose phone view closes the Agent tab's sheet. */
const closedSheet = agentPanelSituations.find(
  (situation) => situation.name === "closed",
)?.path;

/** The ready viewer that the agents panel's drawings open over. */
const readyViewer = "product/viewer/standalone";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** The drawn documents that this file has parsed, by path and viewport. */
const parsed = new Map<string, Node>();

/** One whole drawn document, the package's slots included. */
function drawn(id: string, viewport: Viewport): Node {
  const key = id + " " + viewport;
  const known = parsed.get(key);
  if (known !== undefined) return known;
  const page = parse(readFileSync(screenFile(id, viewport), "utf8"));
  parsed.set(key, page);
  return page;
}

/**
 * Each drawn control that reports a pressed state, by its name: a desktop
 * drawing draws the full bar's two forms of Agent and the compact bar's.
 */
function pressedControls(page: Node) {
  return elements(
    page,
    (element) => attribute(element, "aria-pressed") !== undefined,
  ).map((control) => ({
    name: attribute(control, "aria-label") ?? label(control),
    pressed: attribute(control, "aria-pressed"),
  }));
}

/** The one element that matches, or a failure that names the drawing. */
function only(
  node: Node,
  matches: (element: Element) => boolean,
  at: string,
): Element {
  const [found, ...more] = elements(node, matches);
  assert.ok(found, "none in " + at);
  assert.equal(more.length, 0, "more than one in " + at);
  return found;
}

/** The right panel at the canvas's right edge, or its sheet on a phone. */
function rightPanel(page: Node, at: string): Element {
  return only(
    page,
    (element) => attribute(element, "data-floating-panel") === "right",
    at,
  );
}

/** The tabs of the panel's strip, in order. */
function stripTabs(panel: Element) {
  return elements(
    panel,
    (element) => attribute(element, "data-panel-tab") !== undefined,
  ).map((tab) => ({
    current: attribute(tab, "aria-current") === "true",
    id: attribute(tab, "id"),
    label: label(tab),
  }));
}

/** The labels of the tabs that the strip marks current. */
function currentTabs(panel: Element): string[] {
  return stripTabs(panel)
    .filter((tab) => tab.current)
    .map((tab) => tab.label);
}

test("every drawing of the agents panel shows the right panel on its Agent tab", () => {
  assert.ok(panelPages.length > 0);
  for (const path of panelPages)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      const panel = rightPanel(page, at);
      const tabs = stripTabs(panel);
      assert.equal(tabs.at(-1)?.label, "Agent", at);
      assert.deepEqual(currentTabs(panel), ["Agent"], at);
      // The tab's body holds one host slot, and the slot holds the cloud's
      // content of the tab.
      const body = only(
        panel,
        (element) => attribute(element, "role") === "tabpanel",
        at,
      );
      assert.equal(attribute(body, "aria-labelledby"), tabs.at(-1)?.id, at);
      const slots = childElements(body);
      assert.deepEqual(
        slots.map((slot) => attribute(slot, "data-mokly-slot")),
        ["hostTab"],
        at,
      );
      assert.equal(byClass(body, "fo-agent-tab").length, 1, at);
      // The side panel holds nothing, so it takes no room from the canvas.
      for (const side of elements(
        page,
        (element) => attribute(element, "data-mokly-slot") === "sidePanel",
      ))
        assert.deepEqual(side.childNodes, [], at);
    }
});

test("a phone draws the Agent tab in the panel's sheet, and its dock names the tab", () => {
  assert.ok(closedSheet);
  assert.ok(panelPages.includes(closedSheet));
  for (const path of panelPages) {
    const page = drawn(path, "mobile");
    assert.equal(
      attribute(rightPanel(page, path), "data-sheet-open") !== undefined,
      path !== closedSheet,
      path,
    );
    const dock = only(
      page,
      (element) => attribute(element, "data-canvas-dock") !== undefined,
      path,
    );
    assert.deepEqual(
      elements(
        dock,
        (element) => attribute(element, "data-dock-control") !== undefined,
      ).map((control) => attribute(control, "data-dock-control")),
      ["catalogue", "agent", "fit"],
      path,
    );
  }
});

test("a ready viewer lists the Agent tab after Inspect and Changes", () => {
  for (const viewport of viewports) {
    const panel = rightPanel(drawn(readyViewer, viewport), viewport);
    assert.deepEqual(
      stripTabs(panel).map((tab) => tab.label),
      ["Inspect", "Changes", "Agent"],
      viewport,
    );
    assert.deepEqual(currentTabs(panel), ["Inspect"], viewport);
  }
});

test("the Agent control is pressed exactly while the Agent tab shows", () => {
  const cases = [
    ...panelPages.flatMap((path) =>
      viewports.map((viewport) => ({
        path,
        viewport,
        pressed:
          path === closedSheet && viewport === "mobile" ? "false" : "true",
      })),
    ),
    ...viewports.map((viewport) => ({
      path: readyViewer,
      viewport,
      pressed: "false",
    })),
  ];
  for (const { path, viewport, pressed } of cases) {
    const at = path + " " + viewport;
    const controls = pressedControls(drawn(path, viewport));
    assert.ok(controls.length > 0, at);
    assert.deepEqual(
      controls,
      controls.map(() => ({ name: "Agent", pressed })),
      at,
    );
  }
});
