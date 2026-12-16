/**
 * The drawn pages of the Agents panes, as the login tests read them: each
 * situation's path by its name, and each login row as its agent, the kind of
 * its login and the words of its badges.
 */

import assert from "node:assert/strict";

import { connectedLogins, kindLabels } from "../fixtures/agent-logins";
import type { LoginAgent, LoginScope } from "../fixtures/agent-logins";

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

/** The agents that the panes list, in their order. */
export const agents = [
  "Claude",
  "Codex",
] as const satisfies readonly LoginAgent[];

/**
 * The names of the situations of each agent's refused login and of Remove's
 * question over it: Claude's are the panes' own, and Codex's stand beside
 * them.
 */
export const agentSituations = {
  Claude: { refused: "refused", remove: "remove", connect: "connect" },
  Codex: {
    refused: "refused-codex",
    remove: "remove-codex",
    connect: "connect-codex",
  },
} as const satisfies Record<
  LoginAgent,
  { refused: string; remove: string; connect: string }
>;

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

/**
 * The rows that a pane draws for its connected logins, in the panes' order,
 * with the badge of a refused login on the row of the agent that `refused`
 * names.
 */
export function loginRows(
  scope: LoginScope,
  refused?: { agent: LoginAgent; badge: string },
): [string, string, string[]][] {
  return agents.map((agent) => {
    const kind = connectedLogins[scope][agent];
    assert.ok(kind, scope + " " + agent);
    return [
      agent,
      kindLabels[kind],
      refused?.agent === agent ? [refused.badge] : [],
    ];
  });
}
