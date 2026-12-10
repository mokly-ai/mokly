/**
 * The readers of the drawings of the agents panel for `agent-tab.test.ts`:
 * one whole drawn document, the package's slots included, its right panel
 * with the tabs of its strip, New branch's + and a session's composer.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import { attribute, elements, label } from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";

export type Node = DefaultTreeAdapterMap["node"];

/** The drawn documents that the tests have parsed, by path and viewport. */
const parsed = new Map<string, Node>();

/** One whole drawn document, the package's slots included. */
export function drawn(id: string, viewport: Viewport): Node {
  const key = id + " " + viewport;
  const known = parsed.get(key);
  if (known !== undefined) return known;
  const page = parse(readFileSync(screenFile(id, viewport), "utf8"));
  parsed.set(key, page);
  return page;
}

/** The drawn controls named New branch: one in each bar composition. */
export function newBranchControls(page: Node): Element[] {
  return elements(
    page,
    (element) =>
      attribute(element, "data-testid")?.startsWith("firna-button-") === true &&
      attribute(element, "aria-label") === "New branch",
  );
}

/** The drawn message fields of a session's composer. */
export function composers(page: Node): Element[] {
  return elements(
    page,
    (element) =>
      attribute(element, "aria-labelledby") === "mkc-agent-message-label",
  );
}

/** The one element that matches, or a failure that names the drawing. */
export function only(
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
export function rightPanel(page: Node, at: string): Element {
  return only(
    page,
    (element) => attribute(element, "data-floating-panel") === "right",
    at,
  );
}

/** The tabs of the panel's strip, in order. */
export function stripTabs(panel: Element) {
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
export function currentTabs(panel: Element): string[] {
  return stripTabs(panel)
    .filter((tab) => tab.current)
    .map((tab) => tab.label);
}
