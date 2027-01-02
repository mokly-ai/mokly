import "../../dom";
import "../../app-page";
import "../../tab-history";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { cleanup, screen } from "@testing-library/react";

import type { Workspace } from "../../../api/types";
import { settingsPath } from "../../../navigation/paths";
import { forget } from "../../press-doubles";
import { project } from "../../screens/app-route-fixture";
import { acme, backend, narrow, openRoute, resize } from "../route-fixture";

/*
 * Who the Workspace pane offers a new project to: each reader whose role
 * creates projects, which is every role but a reviewer's.
 */

beforeEach(() => {
  forget();
  resize(narrow);
});

const pane = settingsPath({ pane: "workspace", workspaceSlug: acme.slug });
const steps = () =>
  ["Create project", "Choose a repository"].filter(
    (name) => screen.queryAllByRole("button", { name }).length > 0,
  );

for (const [role, creates] of [
  ["owner", true],
  ["admin", true],
  ["member", true],
  ["reviewer", false],
] as const satisfies readonly [Workspace["role"], boolean][])
  test(`the Workspace pane offers ${creates ? "a" : "no"} new project to the role ${role}`, async (t) => {
    t.after(cleanup);
    backend(t, { ...acme, role });
    await openRoute(pane, "workspace");
    assert.ok(screen.getByText(project.repository));
    assert.deepEqual(steps(), creates ? ["Create project"] : []);
  });

for (const [role, title, offered] of [
  [
    "member",
    "Create your first project",
    ["Create project", "Choose a repository"],
  ],
  ["reviewer", "No projects yet", []],
] as const)
  test(`the Workspace pane without a project tells the role ${role} the next step`, async (t) => {
    t.after(cleanup);
    backend(t, { ...acme, role }, []);
    await openRoute(pane, "workspace");
    assert.ok(screen.getByRole("heading", { name: title }));
    assert.deepEqual(steps(), offered);
    assert.equal(
      screen.queryAllByText(
        "Ask an owner or admin to create the first project.",
      ).length,
      role === "reviewer" ? 1 : 0,
    );
  });
