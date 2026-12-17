import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, unexpectedError } from "../../api/errors";
import type { Project, Session, Workspace } from "../../api/types";
import type { AgentFollowState } from "../../data/agent-follow-state";
import {
  agentAccess,
  followsAgentBranch,
  needsProbe,
  probeAnswer,
} from "../../viewer/agent-access";
import { memberAccess } from "../../viewer/member-access";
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
  branchBuilds: false,
  repositoryConnected: true,
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: true,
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
    probe: "none",
    ...over,
  });
}

const notFound = new ApiError({
  code: "not-found",
  reason: "not-found",
  message: "Missing",
  status: 404,
  requestId: "ref",
});

const directSession = { ...session, workspaceIds: [] };
const directReviewer = { ...project, canStartAgents: false };

test("a direct member can start without builds and a direct reviewer can only read", () => {
  const direct: Partial<Input> = {
    session: directSession,
    workspace: { status: "error", error: notFound },
    probe: "member",
  };
  assert.deepEqual(access(direct), {
    kind: "can-start",
    owner: false,
    signInRequired: false,
    spent: null,
  });
  assert.deepEqual(access({ ...direct, project: directReviewer }), {
    kind: "read-only",
  });
});

test("the agent-start capability proves member access without builds or a workspace role", () => {
  assert.equal(memberAccess(directSession, project), true);
  assert.equal(needsProbe(directSession, project), false);
  assert.equal(memberAccess(directSession, directReviewer), false);
  assert.equal(needsProbe(directSession, directReviewer), true);
});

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
    "public read only": { session: directSession, project: directReviewer },
  };
  for (const [name, over] of Object.entries(cases)) {
    assert.deepEqual(access(over), { kind: "hidden" }, name);
  }
});

test("the project read decides start rights and the workspace read decides the private Free limit", () => {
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
    access({
      project: directReviewer,
      workspace: { status: "ready", value: reviewer },
    }),
    { kind: "read-only" },
  );
  assert.deepEqual(
    access({ workspace: { status: "ready", value: reviewer } }),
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
  const direct: Partial<Input> = {
    session: directSession,
    project: directReviewer,
    workspace: { status: "error", error: notFound },
  };
  assert.deepEqual(access(direct), { kind: "hidden" });
  assert.deepEqual(
    access({
      ...direct,
      project: { ...directReviewer, visibility: "private" },
    }),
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

test("a reader of a public project whose reads prove no member access waits for the session list, which then gives the read-only tab", () => {
  const direct: Partial<Input> = {
    session: directSession,
    project: directReviewer,
    workspace: { status: "error", error: notFound },
  };
  assert.deepEqual(access({ ...direct, probe: "pending" }), {
    kind: "probing",
  });
  assert.deepEqual(access({ ...direct, probe: "member" }), {
    kind: "read-only",
  });
  assert.deepEqual(access({ ...direct, probe: "none" }), { kind: "hidden" });

  const branch: AgentFollowState["branch"] = { status: "ready", value: null };
  const read = (state: AgentFollowState["branch"]) =>
    probeAnswer({ branch: state });
  assert.equal(probeAnswer(undefined), "pending");
  assert.equal(read({ status: "loading" }), "pending");
  assert.equal(read(branch), "member");
  assert.equal(read({ status: "error", error: notFound }), "none");
  // A failure that says nothing of access keeps the probe asking.
  assert.equal(read({ status: "error", error: unexpectedError() }), "pending");
});

test("every member follows the shown agent branch for the reader report", () => {
  const follows = (over: Partial<Parameters<typeof followsAgentBranch>[0]>) =>
    followsAgentBranch({
      session,
      project,
      configuration: { status: "ready", value: configuration() },
      probe: "none",
      ...over,
    });
  // A member with no connected GitHub account has no Agent tab, and still
  // follows the branch, so the reader report keeps its sandbox awake.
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
  assert.equal(
    follows({ session: directSession, project: directReviewer }),
    false,
  );
  // The member-only session list probes the access that no read proves.
  for (const probe of ["pending", "member"] as const)
    assert.equal(
      follows({ session: directSession, project: directReviewer, probe }),
      true,
      probe,
    );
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
