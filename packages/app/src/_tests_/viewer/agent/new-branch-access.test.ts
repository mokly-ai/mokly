import assert from "node:assert/strict";
import { test } from "node:test";

import type { Project, Session } from "../../../api/types";
import { newBranchShows } from "../../../viewer/agent/new-branch-access";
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
const project: Project = { ...aProject, repositoryConnected: true };
const ready = { status: "ready", value: configuration() } as const;
const canStart: AgentAccess = {
  kind: "can-start",
  owner: false,
  signInRequired: true,
  spent: null,
};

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
  assert.equal(
    newBranchShows({
      access: { kind: "loading" },
      configuration: ready,
      session,
      project,
    }),
    "waiting",
  );
  assert.equal(
    newBranchShows({
      access: { kind: "hidden" },
      configuration: { status: "loading" },
      session,
      project,
    }),
    "waiting",
  );
});

test("no + for a reviewer, on a private project of Free, or for a reader who cannot start", () => {
  const cases: Record<string, Parameters<typeof newBranchShows>[0]> = {
    reviewer: {
      access: { kind: "read-only" },
      configuration: ready,
      session,
      project,
    },
    "private on Free": {
      access: { kind: "team-required", owner: true },
      configuration: ready,
      session,
      project,
    },
    hidden: {
      access: { kind: "hidden" },
      configuration: ready,
      session,
      project,
    },
    "configuration pending, no GitHub account": {
      access: { kind: "hidden" },
      configuration: { status: "loading" },
      session: {
        ...session,
        user: { ...session.user, githubConnected: false },
      },
      project,
    },
    "configuration pending, no repository": {
      access: { kind: "hidden" },
      configuration: { status: "loading" },
      session,
      project: { ...project, repositoryConnected: false },
    },
  };
  for (const [name, input] of Object.entries(cases))
    assert.equal(newBranchShows(input), "hidden", name);
});
