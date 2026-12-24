/**
 * The Comments tab of the viewer's right panel, a host tab between Changes
 * and Agent. Each comments drawing shows the right panel on its Comments
 * tab, with the tab's column in the tab's host slot, and the side panel
 * stays empty. A phone draws the tab in the panel's open sheet, except in
 * the drawing of the closed sheet and while a pick runs, and its dock names
 * the Comments tab. The pins of the shown threads lie in the `markers` slot
 * on both forms, also with the sheet closed, each named for its thread's
 * author and its part: on the list a link to the thread's drawing, and on
 * an open thread a toggle, the open thread's pressed. Every other
 * ready viewer drawing lists the Comments tab before Agent where it lists
 * Agent, and draws no pin.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  currentTabs,
  drawn,
  only,
  rightPanel,
  stripTabs,
} from "./agent-tab-page";
import type { Node } from "./agent-tab-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { inventoryPages } from "./product-inventory";
import { situationStatePaths } from "./product-situations";
import {
  pullRequestCommentsSituations,
  viewerCommentsSituations,
} from "./situations/viewer-comments";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** Every drawing of the Comments tab. */
const commentsPages = [
  ...viewerCommentsSituations,
  ...pullRequestCommentsSituations,
].flatMap((situation) => situationStatePaths(situation));

/** The drawings whose phone view closes the panel's sheet. */
const closedSheets = [
  "app/viewer/branch/comments/closed",
  "app/viewer/branch/comments/new/pick",
];

/** The one host slot of a name in a drawn document. */
function slot(page: Node, name: string, at: string): Element {
  return only(
    page,
    (element) => attribute(element, "data-mokly-slot") === name,
    at + ": " + name + " slot",
  );
}

/**
 * Each pin's control in the `markers` slot: its name, and whether pressed,
 * or "link" for a pin that leads to its thread's drawing.
 */
function pins(page: Node, at: string): [string, string | undefined][] {
  return byClass(slot(page, "markers", at), "fo-comment-pin").map((pin) => {
    const control = only(
      pin,
      (element) => element.tagName === "button" || element.tagName === "a",
      at,
    );
    return [
      attribute(control, "aria-label") ?? label(control),
      control.tagName === "a" ? "link" : attribute(control, "aria-pressed"),
    ];
  });
}

test("each comments drawing shows the right panel on its Comments tab", () => {
  assert.equal(commentsPages.length, 30);
  for (const path of commentsPages)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      const panel = rightPanel(page, at);
      const tabs = stripTabs(panel);
      assert.deepEqual(
        tabs.map((tab) => tab.label),
        ["Browse", "Inspect", "Changes", "Comments", "Agent"],
        at,
      );
      assert.deepEqual(currentTabs(panel), ["Comments"], at);
      const body = only(
        panel,
        (element) => attribute(element, "role") === "tabpanel",
        at,
      );
      assert.equal(attribute(body, "aria-labelledby"), tabs[3]?.id, at);
      const slots = childElements(body);
      assert.deepEqual(
        slots.map((each) => attribute(each, "data-mokly-slot")),
        ["hostTab"],
        at,
      );
      assert.equal(byClass(body, "fo-comments-tab").length, 1, at);
      assert.deepEqual(childElements(slot(page, "sidePanel", at)), [], at);
    }
});

test("a phone draws the Comments tab in the panel's sheet, and its dock names the tab", () => {
  for (const path of closedSheets) assert.ok(commentsPages.includes(path));
  for (const path of commentsPages) {
    const page = drawn(path, "mobile");
    assert.equal(
      attribute(rightPanel(page, path), "data-sheet-open") !== undefined,
      !closedSheets.includes(path),
      path,
    );
    const dock = only(
      page,
      (element) => attribute(element, "data-canvas-dock") !== undefined,
      path,
    );
    const host = only(
      dock,
      (element) => attribute(element, "data-dock-control") === "host",
      path,
    );
    assert.equal(label(host), "Comments", path);
  }
});

/** The pins of each drawing on each form, by name and pressed state. */
const expectedPins: Record<
  string,
  Record<Viewport, [string, string | undefined][]>
> = {
  "app/viewer/branch/comments": {
    desktop: [
      ["Maya Chen, Button · hero", "link"],
      ["Alex, Heading", "link"],
    ],
    mobile: [["Maya Chen, Button · hero", "link"]],
  },
  "app/viewer/branch/comments/closed": {
    desktop: [
      ["Maya Chen, Button · hero", "link"],
      ["Alex, Heading", "link"],
    ],
    mobile: [["Maya Chen, Button · hero", "link"]],
  },
  "app/viewer/branch/comments/hidden": {
    desktop: [["Maya Chen, Button · hero", "link"]],
    mobile: [["Maya Chen, Button · hero", "link"]],
  },
  "app/viewer/branch/comments/hidden/thread": {
    desktop: [["Maya Chen, Button · hero", "false"]],
    mobile: [["Maya Chen, Button · hero", "false"]],
  },
  "app/viewer/branch/comments/resolved": {
    desktop: [["Maya Chen, Card · feature", "link"]],
    mobile: [],
  },
  "app/viewer/branch/comments/thread": {
    desktop: [
      ["Maya Chen, Button · hero", "true"],
      ["Alex, Heading", "false"],
    ],
    mobile: [["Maya Chen, Button · hero", "true"]],
  },
  "app/viewer/branch/comments/thread/screen": {
    desktop: [
      ["Maya Chen, Button · hero", "false"],
      ["Alex, Heading", "false"],
    ],
    mobile: [["Maya Chen, Button · hero", "false"]],
  },
  "app/viewer/branch/comments/place/guess": {
    desktop: [
      ["Maya Chen, Button · hero", "false"],
      ["Alex, Heading, may have moved", "true"],
    ],
    mobile: [["Maya Chen, Button · hero", "false"]],
  },
  "app/viewer/branch/comments/empty": { desktop: [], mobile: [] },
  "app/viewer/branch/comments/loading": { desktop: [], mobile: [] },
  "app/viewer/branch/comments/error": { desktop: [], mobile: [] },
};

test("both forms draw the pins of the threads on the shown views as named buttons", () => {
  for (const [path, forms] of Object.entries(expectedPins))
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      assert.ok(commentsPages.includes(path), at);
      assert.deepEqual(pins(drawn(path, viewport), at), forms[viewport], at);
    }
});

test("every other ready viewer drawing lists the Comments tab before Agent and draws no pin", () => {
  const others = inventoryPages()
    .map(({ path }) => path)
    .filter(
      (path) => path.startsWith("app/viewer/") && !commentsPages.includes(path),
    );
  let ready = 0;
  const without = new Set<string>();
  for (const path of others)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      if (byClass(page, "fo-published-viewer").length === 0) continue;
      ready += 1;
      const panels = elements(
        page,
        (element) => attribute(element, "data-floating-panel") === "right",
      );
      for (const panel of panels) {
        const labels = stripTabs(panel).map((tab) => tab.label);
        const agent = labels.indexOf("Agent");
        if (agent >= 0) assert.equal(labels[agent - 1], "Comments", at);
        if (!labels.includes("Comments")) without.add(path);
        assert.ok(!currentTabs(panel).includes("Comments"), at);
      }
      assert.deepEqual(childElements(slot(page, "sidePanel", at)), [], at);
      assert.deepEqual(byClass(page, "fo-comment-mark"), [], at);
    }
  assert.ok(ready > 100, "ready viewer drawings: " + String(ready));
  // The live view sandbox's reader and a signed-out reader have no member access.
  assert.deepEqual(
    [...without].sort(),
    ["app/viewer/branch/live/reader", "app/viewer/branch/signed-out"],
    "drawings without the tab",
  );
});
