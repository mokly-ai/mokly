import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createElement } from "react";

import type { Project, Workspace } from "../../../api/types";
import { project } from "../../screens/app-route-fixture";

/**
 * The search and the keys of the Projects panel, mounted in a DOM over the
 * application's own reads, whose `fetch` this file answers: two workspaces of
 * one name, the first with two projects, and a third with no project. Each list
 * comes in pages of one item, so the panel shows them only when it reads every
 * page.
 */

const workspace = (id: string, name: string): Workspace => ({
  id,
  name,
  slug: id,
  role: "owner",
  plan: "team",
  githubInstallationState: "absent",
  version: 1,
});

const workspaces = [
  workspace("acme", "Acme"),
  workspace("acme-2", "Acme"),
  workspace("fresh", "Fresh"),
];

const projects: Record<string, string[]> = {
  acme: ["Website", "Mobile"],
  "acme-2": ["Site notes"],
  fresh: [],
};

const named = (workspaceSlug: string, name: string): Project => ({
  ...project,
  id: name,
  workspaceSlug,
  slug: name.toLowerCase().replace(" ", "-"),
  name,
});

// The width of a pointer surface, where the search takes the focus.
Object.defineProperty(document.documentElement, "clientWidth", { value: 1280 });

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname, searchParams } = new URL(request.url);
  const page = (items: unknown[]) => {
    const at = Number(searchParams.get("cursor") ?? 0);
    const nextCursor = at + 1 < items.length ? String(at + 1) : null;
    return Response.json({ items: items.slice(at, at + 1), nextCursor });
  };
  if (pathname === "/v1/workspaces") return page(workspaces);
  const id = /^\/v1\/workspaces\/([^/]+)\/projects$/.exec(pathname)?.[1];
  return page(id ? projects[id].map((name) => named(id, name)) : []);
};

afterEach(cleanup);

/** The panel open in one project, its search and what the reader did in it. */
async function openPanel(currentProjectId = "Website") {
  const { ProjectListScope } =
    await import("../../../viewer/panels/project-list");
  const { ProjectsPanel } = await import("../../../viewer/panels/projects");
  const { ViewerPanel } = await import("../../../viewer/panel");
  const { agentSchedule } = await import("../../data/agent-fixtures");
  const did: string[] = [];
  const onClose = () => did.push("close");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ProjectListScope, {
        reader: "reader",
        schedule: { ...agentSchedule().schedule, now: () => 0 },
        children: createElement(ViewerPanel, {
          id: "projects",
          title: "Projects",
          onClose,
          children: createElement(ProjectsPanel, {
            workspaceId: "acme",
            currentProjectId,
            onOpenProject: ({ name }) => did.push("open " + name),
            onWorkspaceSettings: ({ id }) => did.push("settings " + id),
            onCreateProject: () => did.push("create"),
            onCreateWorkspace: () => undefined,
          }),
        }),
      }),
    }),
  );
  await screen.findByText("Site notes");
  const search = screen.getByRole("combobox", { name: "Find a project" });
  // The search takes the focus in an effect, which can run after the rows show.
  await waitFor(() =>
    assert.ok(document.activeElement === search, "the search has the focus"),
  );
  return {
    did,
    search,
    press: (key: string) => fireEvent.keyDown(search, { key }),
    find: (value: string) => fireEvent.change(search, { target: { value } }),
  };
}

const active = (search: HTMLElement) =>
  document.getElementById(search.getAttribute("aria-activedescendant") ?? "")
    ?.textContent;

test("the search takes the focus on the reader's project, and the arrows and Enter open a project of another workspace", async () => {
  const { did, search, press } = await openPanel();
  assert.match(active(search) ?? "", /^Website/);
  press("ArrowDown");
  assert.match(active(search) ?? "", /^Mobile/);
  press("ArrowDown");
  assert.match(active(search) ?? "", /^Site notes/);
  press("Enter");
  assert.deepEqual(did, ["open Site notes"]);
});

test("Enter on the reader's own project closes the panel", async () => {
  const { did, search, press } = await openPanel("Mobile");
  assert.match(active(search) ?? "", /^Mobile/);
  press("Enter");
  assert.deepEqual(did, ["close"]);
});

test("a search keeps the matching projects and their workspaces, and one that matches nothing says so over the footer", async () => {
  const { did, search, find, press } = await openPanel();
  screen.getByText("No projects here yet.");
  find("site");
  assert.deepEqual(
    screen.getAllByRole("option").map((row) => row.textContent?.slice(0, 7)),
    ["Website", "Site no"],
  );
  assert.equal(screen.queryAllByText("Fresh").length, 0);
  assert.match(active(search) ?? "", /^Website/);
  // Only the workspace and the address of the projects hold this text.
  find("acme");
  screen.getByText("No project matches");
  assert.equal(screen.queryAllByRole("option").length, 0);
  press("Enter");
  fireEvent.click(screen.getByRole("button", { name: "Create project" }));
  assert.deepEqual(did, ["create"]);
});

test("the listbox owns one group for each workspace with projects, and no Workspace settings control", async () => {
  const { search } = await openPanel();
  const listbox = document.getElementById(
    search.getAttribute("aria-controls") ?? "",
  );
  assert.equal(listbox?.getAttribute("role"), "listbox");
  const owned = (listbox?.getAttribute("aria-owns") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id));
  assert.deepEqual(
    owned.map((group) => [
      group?.getAttribute("role"),
      group?.getAttribute("aria-label"),
      group && within(group).getAllByRole("option").length,
      group && within(group).queryAllByRole("button").length,
    ]),
    [
      ["group", "Acme", 2, 0],
      ["group", "Acme", 1, 0],
    ],
  );
  assert.equal(
    screen.getAllByRole("button", { name: "Workspace settings" }).length,
    3,
  );
});
