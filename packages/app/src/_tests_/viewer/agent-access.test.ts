import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, unexpectedError } from "../../api/errors";
import type { Project, Session, Workspace } from "../../api/types";
import { agentAccess, followsAgentBranch } from "../../viewer/agent-access";
import { configuration } from "../data/agent-fixtures";

type Input = Parameters<typeof agentAccess>[0];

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
const project: Project = {
  id: "project",
  workspaceId: "workspace",
  name: "Project",
  slug: "project",
  workspaceSlug: "workspace",
  repository: "jo/project",
  configPath: "mokly.json",
  visibility: "public",
  requireApproval: false,
  canAdmin: false,
  publishingAllowed: true,
  automaticBuilds: false,
  repositoryConnected: true,
  buildsAvailable: false,
  canRequestBuilds: false,
  agentMinutesSpent: null,
  version: 1,
};
const workspace: Workspace = {
  id: "workspace",
  name: "Workspace",
  slug: "workspace",
  role: "member",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

function access(over: Partial<Input> = {}) {
  return agentAccess({
    session,
    project,
    workspace: { status: "ready", value: workspace },
    configuration: { status: "ready", value: configuration() },
    ...over,
  });
}

test("each missing prerequisite independently hides the agent controls", () => {
  const cases: Record<string, Partial<Input>> = {
    "configuration pending": { configuration: { status: "loading" } },
    "agent logins off": {
      configuration: {
        status: "ready",
        value: configuration({ agentLogins: false }),
      },
    },
    "branch sandboxes off": {
      configuration: {
        status: "ready",
        value: configuration({ branchSandboxes: false }),
      },
    },
    "GitHub disconnected": {
      session: {
        ...session,
        user: { ...session.user, githubConnected: false },
      },
    },
    "repository disconnected": {
      project: { ...project, repositoryConnected: false },
    },
    "public read only": { session: { ...session, workspaceIds: [] } },
  };
  for (const [name, over] of Object.entries(cases)) {
    assert.deepEqual(access(over), { kind: "hidden" }, name);
  }
});

test("the workspace read decides start rights and the private Free limit", () => {
  assert.deepEqual(access({ workspace: { status: "loading" } }), {
    kind: "loading",
  });
  assert.deepEqual(access(), {
    kind: "can-start",
    owner: false,
    signInRequired: false,
    spent: null,
  });
  const reviewer = { ...workspace, role: "reviewer" as const };
  assert.deepEqual(
    access({ workspace: { status: "ready", value: reviewer } }),
    { kind: "read-only" },
  );
  assert.deepEqual(
    access({
      project: { ...project, buildsAvailable: true, canRequestBuilds: true },
      workspace: { status: "ready", value: reviewer },
    }),
    { kind: "can-start", owner: false, signInRequired: false, spent: null },
  );
  assert.deepEqual(
    access({
      project: { ...project, visibility: "private", publishingAllowed: false },
      workspace: { status: "ready", value: { ...workspace, role: "owner" } },
    }),
    { kind: "team-required", owner: true },
  );
});

test("an owner keeps the controls, the sign-in notice and the spent minutes fact", () => {
  const spent = {
    plan: "team" as const,
    resetsAt: "2027-01-01T00:00:00Z",
    minutes: 100,
  };
  assert.deepEqual(
    access({
      session: {
        ...session,
        user: { ...session.user, githubTokenUsable: false },
      },
      project: { ...project, visibility: "private", agentMinutesSpent: spent },
      workspace: {
        status: "ready",
        value: { ...workspace, plan: "team", role: "owner" },
      },
    }),
    { kind: "can-start", owner: true, signInRequired: true, spent },
  );
});

test("a direct grant needs evidence for writes and preserves the private plan gate", () => {
  const error = new ApiError({
    code: "not-found",
    reason: "not-found",
    message: "Missing",
    status: 404,
    requestId: "ref",
  });
  const direct: Partial<Input> = {
    session: { ...session, workspaceIds: [] },
    workspace: { status: "error", error },
  };
  assert.deepEqual(access(direct), { kind: "hidden" });
  assert.deepEqual(
    access({ ...direct, project: { ...project, visibility: "private" } }),
    { kind: "read-only" },
  );
  assert.deepEqual(
    access({ ...direct, project: { ...project, canAdmin: true } }),
    { kind: "can-start", owner: false, signInRequired: false, spent: null },
  );
  assert.deepEqual(
    access({
      ...direct,
      project: {
        ...project,
        canAdmin: true,
        visibility: "private",
        publishingAllowed: false,
      },
    }),
    { kind: "team-required", owner: false },
  );

  const unavailable = unexpectedError();
  assert.deepEqual(
    access({ workspace: { status: "error", error: unavailable } }),
    { kind: "workspace-error", error: unavailable },
  );
});

test("every member follows the shown agent branch for the pill", () => {
  const follows = (over: Partial<Parameters<typeof followsAgentBranch>[0]>) =>
    followsAgentBranch({
      session,
      project,
      configuration: { status: "ready", value: configuration() },
      ...over,
    });
  // A member with no connected GitHub account has no Agent tab, and still
  // reads the branch, so the pill says what the stage shows.
  const noGitHub = { ...session.user, githubConnected: false };
  assert.equal(
    access({ session: { ...session, user: noGitHub } }).kind,
    "hidden",
  );
  assert.equal(follows({ session: { ...session, user: noGitHub } }), true);
  assert.equal(
    follows({ project: { ...project, repositoryConnected: false } }),
    true,
  );
  // A reader without member access, and a deployment without branch
  // sandboxes or with its configuration still unread, read nothing.
  assert.equal(follows({ session: { ...session, workspaceIds: [] } }), false);
  assert.equal(
    follows({
      configuration: {
        status: "ready",
        value: configuration({ branchSandboxes: false }),
      },
    }),
    false,
  );
  assert.equal(follows({ configuration: { status: "loading" } }), false);
});
