/**
 * The attach clip of the agents panel, which attaches nothing. A press on
 * the clip of a composer or of the New branch dialog opens a small popover
 * that says "Coming soon", and a press on the clip of that popover's drawing
 * closes it again. The press changes nothing else, so the message in the
 * field stays the same across the clip's link.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination, drawnPage } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { situationStatePaths } from "./product-situations";
import {
  agentBarSituations,
  agentPanelSituations,
} from "./situations/agent-panel";

const copy = agentCopy.composer;

/** Every drawing of the agents panel and of the bar's way into it. */
const agentPages = [...agentPanelSituations, ...agentBarSituations].flatMap(
  (situation) => situationStatePaths(situation),
);

/** The drawings whose clip's popover is open. */
const popoverPages = [
  "product/viewer/standalone/agent/draft/attach",
  "product/viewer/standalone/agent/new-branch/attach",
];

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** Whether an element sits inside the wrapper that holds the clip. */
function atClip(element: Element): boolean {
  let node: Element | undefined = element;
  while (node) {
    const classes = (attribute(node, "class") ?? "").split(/\s+/);
    if (classes.includes("fo-agent-attach")) return true;
    const parent: Element["parentNode"] = node.parentNode;
    node = parent && "tagName" in parent ? parent : undefined;
  }
  return false;
}

/** The clips of a drawing that lead to another drawing. */
function clipLinks(page: DrawnPage): Element[] {
  return elements(
    page.main,
    (element) =>
      element.tagName === "a" &&
      attribute(element, "aria-label") === copy.attach &&
      destination(element) !== undefined,
  );
}

/** Each popover notice: its words, its role, and whether it is at the clip. */
function notices(page: DrawnPage): [string, string | undefined, boolean][] {
  return byClass(page.main, "fo-agent-soon").map((notice) => [
    label(notice),
    attribute(notice, "role"),
    atClip(notice),
  ]);
}

/** The text that each message field of a drawing holds. */
function messages(page: DrawnPage): string[] {
  return elements(page.main, (element) => element.tagName === "textarea").map(
    textContent,
  );
}

test("a press on the attach clip opens or closes its Coming soon popover and keeps the message", () => {
  const notice = [[copy.attachSoon, "status", true]];
  for (const viewport of viewports) {
    const reached = new Set<string>();
    for (const from of agentPages) {
      const page = drawnPage(from, viewport);
      for (const clip of clipLinks(page)) {
        const to = destination(clip) ?? "";
        const where = viewport + " " + from + " -> " + to;
        const target = drawnPage(to, viewport);
        const open = popoverPages.includes(to);
        assert.equal(open, !popoverPages.includes(from), where);
        assert.deepEqual(notices(open ? target : page), notice, where);
        assert.deepEqual(notices(open ? page : target), [], where);
        assert.deepEqual(messages(target), messages(page), where);
        reached.add(to);
      }
    }
    for (const path of popoverPages)
      assert.ok(reached.has(path), viewport + ": no clip leads to " + path);
  }
});
