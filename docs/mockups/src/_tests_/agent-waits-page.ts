/**
 * The readers of the drawn waits and failed reads of the agents panel for
 * `agent-waits.test.ts`: a situation's path, the alerts of a part, the
 * Agent tab's body, the New branch dialog's message field and its Create.
 */

import assert from "node:assert/strict";

import { newBranchCopy } from "../fixtures/agent-copy";
import { turn } from "../fixtures/agent-session";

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

/** The dialog's message field, with the text that it holds and its state. */
export function messageField(page: DrawnPage, where: string): Element {
  const [field, ...more] = elements(
    page.main,
    (element) =>
      attribute(element, "aria-labelledby") === "mkc-new-branch-message-label",
  );
  assert.ok(field, where);
  assert.equal(more.length, 0, where);
  assert.equal(textContent(field), turn.prompt, where);
  assert.notEqual(attribute(field, "aria-disabled"), "true", where);
  return field;
}

/** Create, by its name, and whether it is disabled. */
export function create(page: DrawnPage): [string, boolean][] {
  return controlStates(only(page.main, "fo-new-branch-body")).filter(
    ([name]) => name === newBranchCopy.create,
  );
}
