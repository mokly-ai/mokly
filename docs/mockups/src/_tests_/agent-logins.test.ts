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

import { loginCopy } from "../fixtures/agent-logins";
import { agentName } from "../fixtures/agent-session";
import { agentPanes } from "../screens/product/settings/agents-pane";
import { paneScreenPath } from "../screens/product/settings/panes";

import {
  loginRow,
  rows,
  scopes,
  situation,
  viewports,
} from "./agent-login-pages";
import { attribute, elements, label } from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { destination, drawnPage, links, only } from "./drawn-page";

/** Whether an element carries one class. */
function hasClass(element: Element, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/).includes(name);
}

/** Whether an element is the trigger of a row's menu. */
function isMenu(element: Element): boolean {
  return attribute(element, "data-testid") === "firna-responsive-menu-trigger";
}

/** Whether an element is a link named Replace. */
function isReplace(element: Element): boolean {
  return element.tagName === "a" && label(element) === loginCopy.replace;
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
