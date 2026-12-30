/**
 * The readers of the drawings of the agents panel for `agent-tab.test.ts`:
 * one whole drawn document, the package's slots included, its right panel
 * with the tabs of its strip, the + of the Threads panel and a session's composer.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import { agentCopy } from "../fixtures/agent-copy";
import { members } from "../fixtures/product";

import { screenFile } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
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

/** The drawn controls named New thread at the top of the Threads panel. */
export function newThreadControls(page: Node): Element[] {
  return byClass(page, "fo-threads-head").flatMap((head) =>
    elements(
      head,
      (element) =>
        attribute(element, "data-testid")?.startsWith("firna-button-") ===
          true && attribute(element, "aria-label") === "New thread",
    ),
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

/** A predicate for the elements that carry one class. */
export function classed(name: string): (element: Element) => boolean {
  return (element) =>
    (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** Each registered button inside a part. */
function buttons(node: Node): Element[] {
  return elements(node, (element) =>
    /^firna-button-[a-z]+$/.test(attribute(element, "data-testid") ?? ""),
  );
}

/** The names of the members, as the bar's account control names its reader. */
const readerNames: readonly string[] = members.map((member) => member.name);

/**
 * What one drawing's Agent tab row shows: its tabs, each with its title and
 * whether it is the current one; how many close controls stand beside them;
 * the names of the registered controls at the row's end; the drawing that
 * the closed clock leads to; what the open history says of each session;
 * and the reader whom the bar's account control names.
 */
export function tabRow(page: Node, at: string) {
  const row = only(page, classed("mbk-agent-tabs"), at);
  const list = only(row, classed("mbk-agent-tab-list"), at);
  const end = buttons(only(row, classed("mbk-agent-tabs-end"), at));
  const clock = end.find(
    (button) => attribute(button, "aria-label") === agentCopy.history,
  );
  return {
    tabs: elements(list, classed("mbk-agent-tab-item")).map((item) => [
      label(only(item, classed("mbk-agent-tab-title"), at)),
      attribute(item, "data-current") !== undefined,
    ]),
    closes: buttons(list).length,
    end: end.map((button) => attribute(button, "aria-label")),
    clock:
      clock === undefined ? undefined : attribute(clock, "data-mokly-link"),
    history: elements(
      row,
      (element) => attribute(element, "role") === "menuitem",
    ).map((entry) => byClass(entry, "firna-text").map(label).at(-1)),
    account: buttons(page)
      .map((button) => attribute(button, "aria-label") ?? "")
      .filter((name) => readerNames.includes(name)),
  };
}
