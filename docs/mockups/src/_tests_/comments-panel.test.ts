/**
 * The comments panel beside the viewer. Each comments drawing fills the
 * embedded layout's side panel with the panel, a landmark named Comments,
 * and the Comments control in the bar says that the panel shows. On a
 * desktop, the pins of the shown threads lie in the `markers` slot, each a
 * button named for its starter and its part, the open thread's pressed. A
 * phone's panel covers the stage, so it draws no pin, and it steps aside
 * while a pick runs. Every other ready viewer drawing draws the Comments
 * control with the panel closed, an empty side panel and no pin.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { drawn } from "./agent-tab-page";
import type { Node } from "./agent-tab-page";
import type { Viewport } from "./catalogue-paths";
import { toggleStates } from "./comments-toggle-states";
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

/** Every drawing of the comments panel. */
const commentsPages = [
  ...viewerCommentsSituations,
  ...pullRequestCommentsSituations,
].flatMap((situation) => situationStatePaths(situation));

/** The phone's drawing of the pick, where the panel steps aside. */
const phonePick = "product/viewer/standalone/comments/new/pick";

/** The one host slot of a name in a drawn document. */
function slot(page: Node, name: string, at: string): Element {
  const [found, ...more] = elements(
    page,
    (element) => attribute(element, "data-mokly-slot") === name,
  );
  assert.ok(found, at + ": no " + name + " slot");
  assert.equal(more.length, 0, at + ": more than one " + name + " slot");
  return found;
}

/** Each pin's button in the `markers` slot: its name and whether pressed. */
function pins(page: Node, at: string): [string, string | undefined][] {
  return byClass(slot(page, "markers", at), "fo-comment-pin").map((pin) => {
    const [button, ...more] = elements(
      pin,
      (element) => element.tagName === "button",
    );
    assert.ok(button, at + ": a pin without a button");
    assert.equal(more.length, 0, at);
    return [
      attribute(button, "aria-label") ?? label(button),
      attribute(button, "aria-pressed"),
    ];
  });
}

test("each comments drawing fills the side panel with the open panel", () => {
  assert.equal(commentsPages.length, 25);
  for (const path of commentsPages)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      const side = childElements(slot(page, "sidePanel", at));
      const aside = viewport === "mobile" && path === phonePick;
      if (aside) {
        assert.deepEqual(side, [], at);
        assert.ok(
          toggleStates(page).every((state) => state === "false"),
          at,
        );
        continue;
      }
      const [panel] = side;
      assert.equal(side.length, 1, at);
      assert.equal(panel?.tagName, "aside", at);
      assert.equal(attribute(panel, "aria-label"), "Comments", at);
      assert.equal(attribute(panel, "id"), "mkc-comments-panel", at);
      const states = toggleStates(page);
      assert.ok(states.length > 0, at);
      assert.ok(
        states.every((state) => state === "true"),
        at,
      );
    }
});

test("a desktop draws the shown threads' pins as named buttons, a phone none", () => {
  const expected: Record<string, [string, string | undefined][]> = {
    "product/viewer/standalone/comments": [
      ["Maya Chen, Button · hero", "false"],
      ["Alex, Heading", "false"],
    ],
    "product/viewer/standalone/comments/resolved": [
      ["Maya Chen, Card · feature", "false"],
    ],
    "product/viewer/standalone/comments/thread": [
      ["Maya Chen, Button · hero", "true"],
      ["Alex, Heading", "false"],
    ],
    "product/viewer/standalone/comments/thread/screen": [
      ["Maya Chen, Button · hero", "false"],
      ["Alex, Heading", "false"],
    ],
    "product/viewer/standalone/comments/place/guess": [
      ["Maya Chen, Button · hero", "false"],
      ["Alex, Heading, may have moved", "true"],
    ],
    "product/viewer/standalone/comments/empty": [],
    "product/viewer/standalone/comments/loading": [],
    "product/viewer/standalone/comments/error": [],
  };
  for (const [path, named] of Object.entries(expected))
    assert.deepEqual(pins(drawn(path, "desktop"), path), named, path);
  for (const path of commentsPages)
    assert.deepEqual(pins(drawn(path, "mobile"), path), [], path + " mobile");
});

test("a ready viewer with the comments panel closed draws the control and no panel", () => {
  const closed = inventoryPages()
    .map(({ path }) => path)
    .filter(
      (path) =>
        path.startsWith("product/viewer/") && !commentsPages.includes(path),
    );
  let ready = 0;
  for (const path of closed)
    for (const viewport of viewports) {
      const at = path + " " + viewport;
      const page = drawn(path, viewport);
      if (byClass(page, "fo-published-viewer").length === 0) continue;
      ready += 1;
      const states = toggleStates(page);
      assert.ok(states.length > 0, at);
      assert.ok(
        states.every((state) => state === "false"),
        at,
      );
      assert.deepEqual(childElements(slot(page, "sidePanel", at)), [], at);
      assert.deepEqual(byClass(page, "fo-comment-mark"), [], at);
    }
  assert.ok(ready > 100, "ready viewer drawings: " + String(ready));
});
