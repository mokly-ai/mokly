/**
 * The drawn pages of the Agents panes, as the login tests read them: each
 * situation's path by its name, and each login row as its agent, the kind of
 * its login and the words of its badges.
 */

import assert from "node:assert/strict";

import { connectedLogins, kindLabels } from "../fixtures/agent-logins";
import type { LoginScope } from "../fixtures/agent-logins";
import { agentName } from "../fixtures/agent-session";

import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";
import { agentLoginSituations } from "./situations/agent-logins";

export const viewports = ["desktop", "mobile"] as const;
export const scopes = [
  "personal",
  "workspace",
] as const satisfies readonly LoginScope[];

/** The path of a situation of one pane, by its name and its parent. */
export function situation(pane: string, name: string, parent?: string): string {
  const found = agentLoginSituations.find(
    (candidate) =>
      candidate.screen === pane &&
      candidate.name === name &&
      ("parent" in candidate ? candidate.parent : undefined) === parent,
  );
  assert.ok(found, pane + " " + name);
  return found.path;
}

/** Whether an element is a registered badge. */
function isBadge(element: Element): boolean {
  return (attribute(element, "data-testid") ?? "").startsWith("firna-badge-");
}

/** Each login row: the agent, the kind of its login and its badges' words. */
export function rows(page: DrawnPage): [string, string, string[]][] {
  return byClass(page.main, "fo-note").map((row) => [
    label(only(row, "fo-note-title")),
    label(only(row, "fo-note-detail")),
    elements(only(row, "fo-note-head"), isBadge).map(label),
  ]);
}

/** The row that a pane draws for its connected login, with these badges. */
export function loginRow(
  scope: LoginScope,
  badges: string[],
): [string, string, string[]] {
  const kind = connectedLogins[scope][agentName];
  assert.ok(kind, scope);
  return [agentName, kindLabels[kind], badges];
}
