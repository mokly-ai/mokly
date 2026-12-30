/**
 * The readers of the drawn waits and failed reads of the agents panel for
 * `agent-waits.test.ts`: a situation's path, the alerts of a part, the
 * Agent tab's body, the New thread box's message field and its Create thread.
 */

import assert from "node:assert/strict";

import { pricingPrompt, threadCopy } from "../fixtures/threads";

import {
  attribute,
  byClass,
  elements,
  textContent,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { controlStates, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** The path of one situation, found by its parent and its name. */
export function pathOf(
  situations: readonly { path: string; name: string; parent?: string }[],
  name: string,
  parent: string,
): string {
  const path = situations.find(
    (situation) => situation.name === name && situation.parent === parent,
  )?.path;
  assert.ok(path !== undefined, parent + "/" + name);
  return path;
}

/** Every element of a part with the role of an alert. */
export function alerts(node: Element): Element[] {
  return elements(node, (element) => attribute(element, "role") === "alert");
}

/** The Agent tab's body, after a check that the tab draws no head or foot. */
export function bareBody(page: DrawnPage, where: string): Element {
  const tab = only(page.main, "mbk-agent-tab");
  assert.deepEqual(byClass(tab, "mbk-agent-tab-head"), [], where);
  assert.deepEqual(byClass(tab, "mbk-agent-tab-foot"), [], where);
  return only(tab, "mbk-agent-tab-body");
}

/** The box's message field, with the text that it holds and its state. */
export function messageField(page: DrawnPage, where: string): Element {
  const [field, ...more] = elements(
    page.main,
    (element) =>
      attribute(element, "aria-labelledby") === "mkc-new-thread-message-label",
  );
  assert.ok(field, where);
  assert.equal(more.length, 0, where);
  assert.equal(textContent(field), pricingPrompt, where);
  assert.notEqual(attribute(field, "aria-disabled"), "true", where);
  return field;
}

/** Create thread, by its name, and whether it is disabled. */
export function create(page: DrawnPage): [string, boolean][] {
  const { create, createShort } = threadCopy.box;
  return controlStates(only(page.main, "fo-message-box-body")).filter(
    ([name]) => name === create || name === createShort,
  );
}
