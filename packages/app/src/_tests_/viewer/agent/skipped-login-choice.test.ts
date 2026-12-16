import assert from "node:assert/strict";
import { test } from "node:test";

import type { AgentLogin } from "../../../api/types";
import { skippedLogin } from "../../../viewer/agent/skipped-login";
import { agentLogin as login } from "../../data/agent-fixtures";

/*
 * Which login the line of a skipped login names, from the reader's own
 * logins, the workspace's and the agent of the shown session.
 */

test("the line names the reader's own refused login, or for a reader with none the workspace's refused login, and a ready own login gives none", () => {
  const cases: [string, AgentLogin[], AgentLogin[], string | undefined][] = [
    ["own refused", [login("refused")], [], "personal"],
    [
      "own refused over a ready workspace login",
      [login("refused")],
      [login("ready")],
      "personal",
    ],
    [
      "own ready over a refused workspace login",
      [login("ready")],
      [login("refused")],
      undefined,
    ],
    [
      "none of their own, the workspace's refused",
      [],
      [login("refused")],
      "workspace",
    ],
    [
      "none of their own, the workspace's ready",
      [],
      [login("ready")],
      undefined,
    ],
    ["no login at all", [], [], undefined],
  ];
  for (const [name, personal, workspace, line] of cases)
    assert.equal(skippedLogin({ personal, workspace }, "claude"), line, name);
});

test("the line follows the logins of the session's agent, and a refused login of the other agent gives none", () => {
  const cases: [
    string,
    AgentLogin["agent"],
    AgentLogin[],
    AgentLogin[],
    string | undefined,
  ][] = [
    [
      "Codex, own refused",
      "codex",
      [login("refused", "codex")],
      [],
      "personal",
    ],
    [
      "Codex, none of their own over the workspace's refused",
      "codex",
      [login("ready")],
      [login("refused", "codex")],
      "workspace",
    ],
    [
      "Codex, only the Claude logins refused",
      "codex",
      [login("refused")],
      [login("refused")],
      undefined,
    ],
    [
      "Claude, only the Codex logins refused",
      "claude",
      [login("refused", "codex")],
      [login("refused", "codex")],
      undefined,
    ],
  ];
  for (const [name, agent, personal, workspace, line] of cases)
    assert.equal(skippedLogin({ personal, workspace }, agent), line, name);
});
