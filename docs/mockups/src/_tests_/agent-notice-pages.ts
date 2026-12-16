/**
 * The lines over the composer of the Agent tab, as the notice tests read
 * them: the words of a line, and the one line that names a skipped login of
 * either agent.
 */

import assert from "node:assert/strict";

import { agentCopy } from "../fixtures/agent-copy";

import { agents, scopes } from "./agent-login-pages";
import { byClass, label } from "./design-site-test-helpers";
import type { Element } from "./design-site-test-helpers";
import { only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

/** The words of a line over the composer, such as those that name a login. */
export function named(line: Element): string {
  return label(only(line, "mbk-agent-line-text"));
}

/** The one line over the composer that names a skipped login. */
export function skippedLine(page: DrawnPage): Element {
  const skipped = agents.flatMap((agent) =>
    scopes.map((scope) => agentCopy.skipped.login(agent, scope)),
  );
  const [line, ...more] = byClass(page.main, "mbk-agent-line").filter((line) =>
    skipped.includes(named(line)),
  );
  assert.ok(line, "no line of a skipped login");
  assert.equal(more.length, 0, "more than one line of a skipped login");
  return line;
}
