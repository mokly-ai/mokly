/**
 * The Agents panes' row of a login that the provider refused. An owner or an
 * admin reads the badge that says so beside the agent, the kind of its
 * login, and Replace, which opens the pane's Connect drawing: before the
 * row's menu on desktop, and under the kind on a phone. A member or a
 * reviewer reads the badge alone, and the panes' default drawings draw
 * neither the badge nor Replace.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  connectedLogins,
  kindLabels,
  loginCopy,
} from "../fixtures/agent-logins";
import type { LoginScope } from "../fixtures/agent-logins";
import { agentName } from "../fixtures/agent-session";
import { agentPanes } from "../screens/product/settings/agents-pane";
import { paneScreenPath } from "../screens/product/settings/panes";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination, drawnPage, links, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { agentLoginSituations } from "./situations/agent-logins";

const viewports = ["desktop", "mobile"] as const;
const scopes = [
  "personal",
  "workspace",
] as const satisfies readonly LoginScope[];

/** The path of a situation of one pane, by its name and its parent. */
function situation(pane: string, name: string, parent?: string): string {
  const found = agentLoginSituations.find(
    (candidate) =>
      candidate.screen === pane &&
      candidate.name === name &&
      ("parent" in candidate ? candidate.parent : undefined) === parent,
  );
  assert.ok(found, pane + " " + name);
  return found.path;
}

/** Whether an element carries one class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** Whether an element is a registered badge. */
function isBadge(element: Element): boolean {
  return (attribute(element, "data-testid") ?? "").startsWith("firna-badge-");
}

/** Whether an element is the trigger of a row's menu. */
function isMenu(element: Element): boolean {
  return attribute(element, "data-testid") === "firna-responsive-menu-trigger";
}

/** Whether an element is a link named Replace. */
function isReplace(element: Element): boolean {
  return element.tagName === "a" && label(element) === loginCopy.replace;
}

/** Each login row: the agent, the kind of its login and its badges' words. */
function rows(page: DrawnPage): [string, string, string[]][] {
  return byClass(page.main, "fo-note").map((row) => [
    label(only(row, "fo-note-title")),
    label(only(row, "fo-note-detail")),
    elements(only(row, "fo-note-head"), isBadge).map(label),
  ]);
}

/** The row that a pane draws for its connected login, with these badges. */
function loginRow(
  scope: LoginScope,
  badges: string[],
): [string, string, string[]] {
  const kind = connectedLogins[scope][agentName];
  assert.ok(kind, scope);
  return [agentName, kindLabels[kind], badges];
}

/** A part of a row whose place the tests check, and where it stands. */
type Part = "kind" | "replace" | "menu";
type Place = "under the agent" | "at the row's end";

/** Which part of a row an element is, if it is one that the tests place. */
function part(element: Element): Part | undefined {
  if (hasClass(element, "fo-note-detail")) return "kind";
  if (isReplace(element)) return "replace";
  if (isMenu(element)) return "menu";
  return undefined;
}

/**
 * The kind, Replace and the menu of one row in document order, each with
 * where it stands: among the facts under the agent, or at the row's end.
 */
function layout(row: Element): [Part, Place][] {
  const facts = new Set(elements(only(row, "fo-note-facts"), () => true));
  return elements(row, () => true).flatMap((element): [Part, Place][] => {
    const found = part(element);
    if (found === undefined) return [];
    return [
      [found, facts.has(element) ? "under the agent" : "at the row's end"],
    ];
  });
}

test("a refused login's row says so beside the agent, with Replace before its menu or under its kind", () => {
  for (const scope of scopes)
    for (const viewport of viewports) {
      const path = situation(agentPanes[scope].id, "refused");
      const at = path + " " + viewport;
      const page = drawnPage(path, viewport);
      assert.deepEqual(rows(page), [loginRow(scope, [loginCopy.refused])], at);
      assert.deepEqual(
        links(page, loginCopy.replace).map(destination),
        [agentPanes[scope].connect[agentName]],
        at,
      );
      assert.deepEqual(
        layout(only(page.main, "fo-note")),
        viewport === "desktop"
          ? [
              ["kind", "under the agent"],
              ["replace", "at the row's end"],
              ["menu", "at the row's end"],
            ]
          : [
              ["kind", "under the agent"],
              ["replace", "under the agent"],
              ["menu", "at the row's end"],
            ],
        at,
      );
    }
});

test("the panes' default drawings draw no badge and no Replace", () => {
  for (const scope of scopes)
    for (const viewport of viewports) {
      const path = paneScreenPath(agentPanes[scope].id);
      const at = path + " " + viewport;
      const page = drawnPage(path, viewport);
      assert.deepEqual(rows(page), [loginRow(scope, [])], at);
      assert.deepEqual(links(page, loginCopy.replace).map(destination), [], at);
    }
});

test("a member or a reviewer reads a refused workspace login with the badge alone", () => {
  const pane = agentPanes.workspace.id;
  const path = situation(pane, "refused", situation(pane, "member"));
  for (const viewport of viewports) {
    const at = path + " " + viewport;
    const page = drawnPage(path, viewport);
    assert.deepEqual(
      rows(page),
      [loginRow("workspace", [loginCopy.refused])],
      at,
    );
    assert.deepEqual(links(page, loginCopy.replace).map(destination), [], at);
    assert.deepEqual(
      elements(page.main, isMenu).map((menu) => attribute(menu, "aria-label")),
      [],
      at,
    );
  }
});
