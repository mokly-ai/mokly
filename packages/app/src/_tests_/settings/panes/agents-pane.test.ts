import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import type { ReactElement } from "react";

import { ApiError } from "../../../api/errors";
import type {
  AgentLogin,
  AgentLoginKind,
  AgentLoginState,
  Role,
  User,
  Workspace,
} from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { tabAt } from "../../page-window";
import { answers, failures } from "../../resource-doubles";
import { draw, recordingPage } from "../../server-render";

/**
 * What each Agents pane draws for each answer of its logins read, rendered in
 * Node with the read answered: the rows of Claude's and Codex's logins, their
 * badges and the controls that the reader is given, the pane's failed read,
 * and the notice of a deployment without the key that seals logins.
 */

const user: User = {
  id: "01994f10-0000-7000-8000-000000000061",
  name: "Cal",
  email: "cal@example.com",
  githubConnected: false,
  githubTokenUsable: false,
};

function workspace(role: Role): Workspace {
  return {
    id: "01994f10-0000-7000-8000-000000000062",
    name: "Acme",
    slug: "acme",
    role,
    plan: "team",
    githubInstallationState: "absent",
    version: 1,
  };
}

function login(
  kind: AgentLoginKind,
  state: AgentLoginState,
  agent: AgentLogin["agent"] = "claude",
): AgentLogin {
  return { agent, kind, state };
}

/** The key every logins read starts with, whoever's logins it reads. */
const read = "agent-logins:";

/** Draw one pane over one answer of its read, or none while it loads. */
async function drawn(
  pane: () => Promise<ReactElement>,
  answer?: AgentLogin[] | ApiError,
) {
  if (answer instanceof ApiError) failures.set(read, answer);
  else if (answer !== undefined) answers.set(read, answer);
  try {
    const { html, buttons } = draw(recordingPage(tabAt()).page, await pane());
    return { html, controls: buttons.map((button) => button.label) };
  } finally {
    answers.delete(read);
    failures.delete(read);
  }
}

/** The member's own pane. */
async function personal(): Promise<ReactElement> {
  const { AgentsPane } = await import("../../../settings/panes/agents-pane");
  // The configuration answer is never read in a server render, so the pane
  // reads its logins alone, as it does where no session runs.
  return createElement(ConfigurationProvider, {
    children: createElement(AgentsPane, { user }),
  });
}

/** The workspace's pane, read by one role. */
function shared(role: Role) {
  return async (): Promise<ReactElement> => {
    const { WorkspaceAgentsPane } =
      await import("../../../settings/panes/workspace-agents-pane");
    return createElement(WorkspaceAgentsPane, { workspace: workspace(role) });
  };
}

/** A read the API refused, for one reason. */
function refusal(reason: "operation-unavailable" | "unavailable"): ApiError {
  return new ApiError({
    code: "failed-precondition",
    reason,
    message: "The logins could not be read.",
    requestId: "01994f10-0000-7000-8000-0000000000dd",
    status: 400,
  });
}

/** The trigger of a row's menu draws an icon alone, so it has no label. */
const menu = "undefined";

/** The agents that a pane's rows name, in the order it lists them. */
function rowNames(html: string): string[] {
  return [...html.matchAll(/<span class="fo-note-title">([^<]*)</g)].map(
    (title) => title[1],
  );
}

test("a pane without a login offers Connect for Claude, then for Codex", async () => {
  const { html, controls } = await drawn(personal, []);
  assert.ok(html.includes("Your sessions use these first."));
  assert.deepEqual(rowNames(html), ["Claude", "Codex"]);
  assert.equal(html.split("Not connected").length - 1, 2);
  assert.deepEqual(controls, ["Connect", "Connect"]);
});

test("a connected login reads its kind beside the menu that replaces or removes it", async () => {
  const { html, controls } = await drawn(personal, [
    login("subscription", "ready"),
    login("api-key", "ready", "codex"),
  ]);
  assert.ok(html.includes("Subscription"));
  assert.ok(html.includes("API key"));
  assert.ok(!html.includes("Not connected"));
  assert.ok(!html.includes("Stopped working"));
  assert.deepEqual(controls, [menu, menu]);
});

test("a refused login says that it stopped working, with Replace beside its menu, and the other agent's row stays as it is", async () => {
  const cases = [
    [
      personal,
      [login("subscription", "refused")],
      ["Replace", menu, "Connect"],
    ],
    [
      shared("admin"),
      [login("api-key", "refused")],
      ["Replace", menu, "Connect"],
    ],
    [
      personal,
      [login("subscription", "ready"), login("api-key", "refused", "codex")],
      [menu, "Replace", menu],
    ],
    [
      shared("admin"),
      [login("api-key", "ready"), login("endpoint", "refused", "codex")],
      [menu, "Replace", menu],
    ],
  ] as const;
  for (const [index, [pane, logins, expected]] of cases.entries()) {
    const { html, controls } = await drawn(pane, [...logins]);
    assert.equal(html.split("Stopped working").length - 1, 1, "case " + index);
    assert.deepEqual(controls, expected, "case " + index);
  }
});

test("a member or a reviewer reads the workspace's login with no control", async () => {
  for (const role of ["member", "reviewer"] as const) {
    const refused = await drawn(shared(role), [login("api-key", "refused")]);
    assert.ok(refused.html.includes("Stopped working"), role);
    assert.ok(refused.html.includes("API key"), role);
    assert.deepEqual(refused.controls, [], role);
    const none = await drawn(shared(role), []);
    assert.ok(
      none.html.includes("Members without a login of their own use these."),
      role,
    );
    assert.ok(none.html.includes("Not connected"), role);
    assert.deepEqual(none.controls, [], role);
  }
});

test("a deployment without the login key says that logins open soon, in place of the section", async () => {
  for (const pane of [personal, shared("owner")]) {
    const { html, controls } = await drawn(
      pane,
      refusal("operation-unavailable"),
    );
    assert.ok(html.includes("Logins open soon."));
    assert.ok(!html.includes("Agents couldn’t load"));
    assert.ok(!html.includes("<h2>Logins</h2>"));
    assert.deepEqual(controls, []);
  }
});

test("a failed read says that the agents couldn’t load, with Try again", async () => {
  const { html, controls } = await drawn(personal, refusal("unavailable"));
  assert.ok(html.includes("Agents couldn’t load"));
  assert.ok(!html.includes("Logins open soon."));
  assert.deepEqual(controls, ["Try again"]);
});

test("the pane waits with Claude and Codex named and the read named for screen readers", async () => {
  // A member's row has no control, so its wait draws no control placeholder,
  // which the press doubles' Button module cannot size.
  const { html, controls } = await drawn(shared("member"));
  assert.ok(html.includes('aria-busy="true"'));
  assert.ok(html.includes("Loading agents"));
  assert.deepEqual(rowNames(html), ["Claude", "Codex"]);
  assert.ok(!html.includes("Not connected"));
  assert.deepEqual(controls, []);
});
