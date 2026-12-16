import assert from "node:assert/strict";
import { test } from "node:test";

import type { Role } from "../api/types";
import {
  availablePanes,
  isPaneId,
  panes,
  resolvePane,
  sections,
} from "../settings/panes";
import { paneQuery, paneRoute } from "../settings/routes";

import { scope } from "./settings/scope";

test("every pane is registered once, in one of the three sections", () => {
  assert.equal(new Set(panes.map((pane) => pane.id)).size, panes.length);
  assert.equal(panes.length, 12);
  for (const pane of panes) {
    assert.ok(sections.includes(pane.section), pane.section);
  }
});

test("the route and query forms address the same pane", () => {
  const routes = {
    account: "/settings/account",
    "personal-keys": "/settings/personal-keys",
    "signed-in-apps": "/settings/signed-in-apps",
    agents: "/settings/agents",
    workspace: "/acme/-/settings",
    github: "/acme/-/settings/github",
    members: "/acme/-/settings/members",
    "workspace-agents": "/acme/-/settings/workspace-agents",
    billing: "/acme/-/settings/billing",
    project: "/acme/website/settings",
    "project-keys": "/acme/website/settings/project-keys",
    access: "/acme/website/settings/access",
  };
  for (const pane of panes) {
    assert.equal(paneRoute(pane.id, scope), routes[pane.id], pane.id);
    assert.equal(
      paneQuery("/acme/website", pane.id),
      `/acme/website?settings=${pane.id}`,
    );
  }
  assert.equal(paneRoute("sections", scope), "/settings");
  assert.equal(
    paneQuery("/acme/website", "sections"),
    "/acme/website?settings=",
  );
});

test("project panes appear only when a project is in scope", () => {
  const withoutProject = availablePanes({
    workspace: true,
    project: false,
    role: "owner",
  });
  assert.deepEqual(
    withoutProject.map((pane) => pane.id),
    [
      "account",
      "personal-keys",
      "signed-in-apps",
      "agents",
      "workspace",
      "github",
      "members",
      "workspace-agents",
      "billing",
    ],
  );
  const alone = availablePanes({
    workspace: false,
    project: false,
    role: undefined,
  });
  assert.deepEqual(
    alone.map((pane) => pane.id),
    ["account", "personal-keys", "signed-in-apps", "agents"],
  );
  const projectOnly = availablePanes({
    workspace: false,
    project: true,
    role: undefined,
  });
  assert.deepEqual(
    projectOnly.map((pane) => pane.id),
    [
      "account",
      "personal-keys",
      "signed-in-apps",
      "agents",
      "project",
      "project-keys",
      "access",
    ],
  );
  assert.equal(
    paneRoute("project-keys", {
      workspaceSlug: "private-workspace",
      projectSlug: "project-guest",
    }),
    "/private-workspace/project-guest/settings/project-keys",
  );
});

test("every reader of a project is shown its API keys", () => {
  const listed = (role: Role | undefined, workspace: boolean) =>
    availablePanes({ workspace, project: true, role }).some(
      (pane) => pane.id === "project-keys",
    );
  for (const role of ["owner", "admin", "member", "reviewer"] as const)
    assert.equal(listed(role, true), true, role);
  // A project-only guest reads them too, with no workspace in scope.
  assert.equal(listed(undefined, false), true);
});

test("billing is a workspace pane only owners and admins are shown", () => {
  const scope = { workspace: true, project: true };
  for (const role of ["owner", "admin"] as const) {
    assert.ok(
      availablePanes({ ...scope, role }).some((pane) => pane.id === "billing"),
      role,
    );
  }
  for (const role of ["member", "reviewer"] as const) {
    assert.ok(
      !availablePanes({ ...scope, role }).some((pane) => pane.id === "billing"),
      role,
    );
  }
  // A surface that has resolved no workspace has no role to answer with,
  // and shows no workspace pane at all.
  assert.ok(
    !availablePanes({ ...scope, role: undefined }).some(
      (pane) => pane.id === "billing",
    ),
  );
});

test("every workspace role reads the GitHub accounts and the workspace's Agents panes", () => {
  for (const pane of ["github", "workspace-agents"] as const) {
    for (const role of ["owner", "admin", "member", "reviewer"] as const) {
      assert.ok(
        availablePanes({ workspace: true, project: false, role }).some(
          (shown) => shown.id === pane,
        ),
        pane + " " + role,
      );
    }
    // A project-only guest has no workspace access, so no workspace pane.
    assert.ok(
      !availablePanes({
        workspace: false,
        project: true,
        role: undefined,
      }).some((shown) => shown.id === pane),
      pane,
    );
  }
  assert.equal(
    paneRoute("github", { workspaceSlug: "acme" }),
    "/acme/-/settings/github",
  );
});

test("a member asking for billing opens a pane they may read", () => {
  const forMember = availablePanes({
    workspace: true,
    project: true,
    role: "member",
  });
  assert.equal(resolvePane("billing", forMember), "account");
  const forAdmin = availablePanes({
    workspace: true,
    project: true,
    role: "admin",
  });
  assert.equal(resolvePane("billing", forAdmin), "billing");
});

test("an empty value shows the index and an unknown one opens the first pane", () => {
  const available = availablePanes({
    workspace: true,
    project: true,
    role: "owner",
  });
  assert.equal(resolvePane("", available), "sections");
  assert.equal(resolvePane(undefined, available), "sections");
  assert.equal(resolvePane("project-keys", available), "project-keys");
  assert.equal(resolvePane("nonsense", available), "account");
  assert.equal(
    resolvePane(
      "project-keys",
      availablePanes({ workspace: true, project: false, role: "owner" }),
    ),
    "account",
  );
});

test("only registered identifiers are pane values", () => {
  assert.equal(isPaneId("access"), true);
  assert.equal(isPaneId("workspace"), true);
  // Delete project is a section of the Project pane, not a pane of its own.
  assert.equal(isPaneId("danger"), false);
  assert.equal(isPaneId("sections"), false);
  assert.equal(isPaneId("organization"), false);
});
