import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import type { Configuration, Project, Session } from "../../../api/types";
import type { Resource } from "../../../data/use-resource";
import type { WaitingIdentity } from "../../../screens/account/account-shell";
import {
  newBranchShows,
  routeWaitShowsNewBranch,
} from "../../../viewer/agent/new-branch-access";
import { agentAccess } from "../../../viewer/agent-access";
import type { AgentAccess } from "../../../viewer/agent-access";
import { configuration } from "../../data/agent-fixtures";
import { project as aProject } from "../stage-view-fixtures";

const session: Session = {
  user: {
    id: "reader",
    name: "Jo",
    email: "jo@example.test",
    githubConnected: true,
    githubTokenUsable: true,
  },
  workspaceIds: ["workspace"],
  csrfToken: "csrf",
};
/** A private project of a Team workspace, which a member can start on. */
const project: Project = {
  ...aProject,
  publishingAllowed: true,
  repositoryConnected: true,
};
const ready = { status: "ready", value: configuration() } as const;
const pending: Resource<Configuration> = { status: "loading" };
const off = (over: Partial<Configuration>): Resource<Configuration> => ({
  status: "ready",
  value: configuration(over),
});
const failed: Resource<Configuration> = {
  status: "error",
  error: new ApiError({
    code: "unavailable",
    reason: "unavailable",
    message: "Try again shortly.",
    requestId: "configuration",
    status: 503,
  }),
};
const canStart: AgentAccess = {
  kind: "can-start",
  owner: false,
  signInRequired: true,
  spent: null,
};

/** The bar's + for this answer, reader and project, by the access rule. */
function shows(
  answer: Resource<Configuration>,
  reader: Session = session,
  shown: Project = project,
) {
  const access = agentAccess({
    session: reader,
    project: shown,
    workspace: { status: "loading" },
    configuration: answer,
    probe: "none",
  });
  return newBranchShows({
    access,
    configuration: answer,
    session: reader,
    project: shown,
  });
}

test("the + shows for a reader who can start a branch, also while Mokly cannot use the GitHub token", () => {
  assert.equal(
    newBranchShows({
      access: canStart,
      configuration: ready,
      session,
      project,
    }),
    "shown",
  );
});

test("the + waits while the workspace read, or the configuration read of a possible starter, decides", () => {
  assert.deepEqual(
    { on: shows(ready), pending: shows(pending) },
    { on: "waiting", pending: "waiting" },
  );
});

test("no + and no placeholder where the configuration answer is off or failed, or while it is pending for a reader who cannot start", () => {
  const cases: Record<string, [Resource<Configuration>, Session, Project]> = {
    "branch sandboxes off": [off({ branchSandboxes: false }), session, project],
    "agent logins off": [off({ agentLogins: false }), session, project],
    failed: [failed, session, project],
    "pending, no GitHub account": [
      pending,
      { ...session, user: { ...session.user, githubConnected: false } },
      project,
    ],
    "pending, no repository": [
      pending,
      session,
      { ...project, repositoryConnected: false },
    ],
  };
  for (const [name, [answer, reader, shown]] of Object.entries(cases))
    assert.equal(shows(answer, reader, shown), "hidden", name);
});

test("no + and no placeholder for a connected reader whom the project answer already refuses, while the configuration read or the workspace read runs", () => {
  const reviewer: Project = { ...project, canStartAgents: false };
  const privateFree: Project = { ...project, publishingAllowed: false };
  // The workspace read runs while the configuration answer runs agents.
  const cases: Record<string, [Resource<Configuration>, Project]> = {
    "reviewer, configuration read": [pending, reviewer],
    "reviewer, workspace read": [ready, reviewer],
    "member of a private Free project, configuration read": [
      pending,
      privateFree,
    ],
    "member of a private Free project, workspace read": [ready, privateFree],
  };
  for (const [name, [answer, shown]] of Object.entries(cases))
    assert.equal(shows(answer, session, shown), "hidden", name);
});

test("no + for a reviewer, on a private project of Free, or for a reader who cannot start", () => {
  const cases: Record<string, AgentAccess> = {
    reviewer: { kind: "read-only" },
    "private on Free": { kind: "team-required", owner: true },
    hidden: { kind: "hidden" },
    probing: { kind: "probing" },
  };
  for (const [name, access] of Object.entries(cases))
    assert.equal(
      newBranchShows({ access, configuration: ready, session, project }),
      "hidden",
      name,
    );
  assert.equal(
    newBranchShows({
      access: canStart,
      configuration: ready,
      session: undefined,
      project,
    }),
    "hidden",
  );
});

test("the route's wait joins the +'s placeholder while the answer is pending or runs agents and a read still decides the +", () => {
  const reader: WaitingIdentity = { kind: "signed-in", user: session.user };
  const noGitHub: WaitingIdentity = {
    kind: "signed-in",
    user: { ...session.user, githubConnected: false },
  };
  const cases: [string, Resource<Configuration>, WaitingIdentity, boolean][] = [
    ["on, session read runs", ready, { kind: "waiting" }, true],
    ["on, GitHub account", ready, reader, true],
    ["on, no GitHub account", ready, noGitHub, false],
    ["pending, session read runs", pending, { kind: "waiting" }, true],
    ["pending, GitHub account", pending, reader, true],
    ["pending, no GitHub account", pending, noGitHub, false],
    ["on, signed out", ready, { kind: "none" }, false],
    ["pending, signed out", pending, { kind: "none" }, false],
    ["branch sandboxes off", off({ branchSandboxes: false }), reader, false],
    ["agent logins off", off({ agentLogins: false }), reader, false],
    ["failed", failed, reader, false],
  ];
  for (const [name, answer, identity, shown] of cases)
    assert.equal(routeWaitShowsNewBranch(answer, identity), shown, name);
});
