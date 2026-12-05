/**
 * Who gets which way on from a notice of the agents panel. At a spent
 * overage limit, an owner also gets Open billing, and a member who is not an
 * owner gets Connect Claude alone. After a turn that skipped a refused login,
 * the line over the composer names that login, and only the line of the
 * starter's own login offers Replace.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentPanes } from "../screens/product/settings/agents-pane";

import {
  attribute,
  childElements,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { actions, buttonsIn, destination, drawnPage, only } from "./drawn-page";
import { agentLimitSituations } from "./situations/agent-limits";
import { agentLoginSituations } from "./situations/agent-logins";
import { agentPanelSituations } from "./situations/agent-panel";

test("at a spent overage limit, an owner also gets Open billing", () => {
  const limit = agentLimitSituations.find(
    (situation) => situation.name === "limit",
  )?.path;
  const reader = agentLimitSituations.find(
    (situation) => "parent" in situation && situation.parent === limit,
  )?.path;
  assert.ok(limit !== undefined && reader !== undefined);
  const notice = (path: string) =>
    actions(drawnPage(path)).filter(
      ([, name]) => name === "Connect Claude" || name === "Open billing",
    );
  assert.deepEqual(notice(limit), [
    ["primary", "Connect Claude"],
    ["secondary", "Open billing"],
  ]);
  assert.deepEqual(notice(reader), [["primary", "Connect Claude"]]);
});

/** The turn that skipped the starter's own refused login. */
const skippedOwn = agentPanelSituations.find(
  (situation) => situation.name === "refused",
)?.path;

/** Its variant, whose turn skipped the workspace's refused login. */
const skippedWorkspace = agentPanelSituations.find(
  (situation) => "parent" in situation && situation.parent === skippedOwn,
)?.path;

/** The starter's refused login in his own Agents pane. */
const refusedPane = agentLoginSituations.find(
  (situation) =>
    situation.screen === agentPanes.personal.id && situation.name === "refused",
)?.path;

/** Whether an element carries one class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** The words of a skipped login's line, which name the login. */
function named(line: Element): string {
  const [words, ...more] = childElements(line).filter(
    (element) => element.tagName === "span",
  );
  assert.ok(words);
  assert.equal(more.length, 0);
  return label(words);
}

test("the line of a turn that skipped the starter's own login names it, with Replace to his refused pane", () => {
  assert.ok(skippedOwn !== undefined && refusedPane !== undefined);
  const line = only(drawnPage(skippedOwn).main, "fo-agent-skipped");
  assert.equal(named(line), agentCopy.skipped.login.personal);
  assert.deepEqual(
    buttonsIn(line).map((control) => [label(control), destination(control)]),
    [[agentCopy.skipped.action, refusedPane]],
  );
});

test("the line of a turn that skipped the workspace's login names it, with no Replace, over the credit line", () => {
  assert.ok(skippedWorkspace !== undefined);
  const page = drawnPage(skippedWorkspace);
  const line = only(page.main, "fo-agent-skipped");
  assert.equal(named(line), agentCopy.skipped.login.workspace);
  assert.deepEqual(buttonsIn(line).map(label), []);
  assert.deepEqual(
    elements(
      page.main,
      (element) =>
        hasClass(element, "fo-agent-skipped") ||
        hasClass(element, "fo-agent-credits"),
    ).map((element) =>
      hasClass(element, "fo-agent-skipped") ? "skipped login" : "credits",
    ),
    ["skipped login", "credits"],
  );
});
