/**
 * The agents panel on the cloud's Agent tab of the viewer's right panel, in
 * place of the embedded layout's side panel. Every drawing of the panel
 * shows the right panel on its Agent tab, after Browse, Inspect and Changes, with
 * the cloud's content in the tab's host slot, so that content keeps the
 * cloud's own focus marks, and the side panel stays empty. A phone draws
 * the tab in the panel's open sheet, except in the drawing of the closed
 * sheet, and its dock names the Agent tab. The sheet opens at its expanded
 * height only while a notice or a refusal takes the place of the reader's
 * own composer or stands around it. A ready viewer lists the Agent
 * tab while Browse shows. New branch's + and the Agent tab show only to a
 * reader who has them, and a session's composer only to its starter.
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

/** The drawn controls named New branch: one in each bar composition. */
function newBranchControls(page: Node): Element[] {
  return elements(
    page,
    (element) =>
      attribute(element, "data-testid")?.startsWith("firna-button-") === true &&
      attribute(element, "aria-label") === "New branch",
  );
}

/** The drawn message fields of a session's composer. */
function composers(page: Node): Element[] {
  return elements(
    page,
    (element) =>
      attribute(element, "aria-labelledby") === "mkc-agent-message-label",
  );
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
      assert.equal(byClass(body, "mbk-agent-tab").length, 1, at);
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
      ["catalogue", "host", "fit"],
      path,
    );
    const tab = (element: Element) =>
      attribute(element, "data-dock-control") === "host";
    assert.equal(label(only(dock, tab, path)), "Agent", path);
  }
});

/**
 * Whether a notice or a refusal takes the place of the reader's own
 * composer under the log, or stands around it: the tab's foot holds a
 * notice or a refusal's cause, and no line in the composer's place that
 * names another member as the session's starter.
 */
function stopsReader(panel: Element): boolean {
  const [foot] = byClass(panel, "mbk-agent-tab-foot");
  if (foot === undefined) return false;
  const stop =
    byClass(foot, "mbk-agent-notice").length > 0 ||
    elements(foot, (element) => attribute(element, "role") === "alert").length >
      0;
  const runsLine = byClass(foot, "mbk-agent-aside").some(
    (aside) => attribute(aside, "data-place") === "composer",
  );
  return stop && !runsLine;
}

/** Drawings whose phone sheet keeps its compact height under a line. */
const compactUnderLine = [
  "product/viewer/standalone/agent/reader",
  "product/viewer/standalone/agent/reviewer",
  "product/viewer/standalone/agent/sign-in/reader",
];

test("a phone opens the Agent tab's sheet expanded only while a notice or a refusal takes the place of the reader's composer or stands around it", () => {
  const expanded: string[] = [];
  const compact: string[] = [];
  for (const path of panelPages) {
    const panel = rightPanel(drawn(path, "mobile"), path);
    const stops = stopsReader(panel);
    assert.equal(
      attribute(panel, "data-sheet-expanded") !== undefined,
      stops,
      path,
    );
    (stops ? expanded : compact).push(path);
  }
  assert.ok(expanded.includes("product/viewer/standalone/agent/sign-in"));
  assert.ok(expanded.includes("product/viewer/standalone/agent/paused/limit"));
  for (const path of compactUnderLine) assert.ok(compact.includes(path), path);
});

test("a ready viewer lists the Agent tab after Browse, Inspect and Changes", () => {
  for (const viewport of viewports) {
    const panel = rightPanel(drawn(readyViewer, viewport), viewport);
    assert.deepEqual(
      stripTabs(panel).map((tab) => tab.label),
      ["Browse", "Inspect", "Changes", "Agent"],
      viewport,
    );
    assert.deepEqual(currentTabs(panel), ["Browse"], viewport);
  }
});

/**
 * Who sees what of the agents panel, by drawing: whether the bar draws New
 * branch's +, whether the strip lists the Agent tab, and whether the tab
 * holds a session's composer. Cal can start a branch and runs his session,
 * whose composer stays after each refusal of Open pull request; a reviewer
 * and the readers of a private project on Free read the tab without the +;
 * another member's session has no composer for Cal, also while Mokly cannot
 * use his GitHub token; and a member with no
 * connected GitHub account has neither the + nor the tab.
 */
const readers = [
  ["product/viewer/standalone", true, true, false],
  ["product/viewer/standalone/agent", true, true, true],
  ["product/viewer/standalone/agent/pull-request/sign-in", true, true, true],
  ["product/viewer/standalone/agent/pull-request/no-commits", true, true, true],
  [
    "product/viewer/standalone/agent/pull-request/start-branch-missing",
    true,
    true,
    true,
  ],
  ["product/viewer/standalone/agent/pull-request/no-access", true, true, true],
  ["product/viewer/standalone/agent/pull-request/failed", true, true, true],
  ["product/viewer/standalone/agent/reader", true, true, false],
  ["product/viewer/standalone/agent/sign-in/reader", true, true, false],
  ["product/viewer/standalone/agent/reviewer", false, true, false],
  ["product/viewer/standalone/agent/reviewer/no-sessions", false, true, false],
  ["product/viewer/standalone/agent/plan", false, true, false],
  ["product/viewer/standalone/agent/no-github", false, false, false],
] as const;

test("New branch, the Agent tab and the composer show only to a reader who has them", () => {
  for (const [path, plus, tab, composer] of readers)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      // A desktop drawing draws the full bar and the compact bar, each with
      // its own +, and a phone the compact bar alone.
      assert.equal(
        newBranchControls(page).length,
        plus ? (viewport === "desktop" ? 2 : 1) : 0,
        at,
      );
      assert.equal(
        stripTabs(rightPanel(page, at)).some((item) => item.label === "Agent"),
        tab,
        at,
      );
      assert.equal(composers(page).length, composer ? 1 : 0, at);
    }
});
