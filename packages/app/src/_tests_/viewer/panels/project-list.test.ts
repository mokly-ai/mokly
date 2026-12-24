import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import type { Project, Workspace } from "../../../api/types";
import { apiFailure } from "../../api-responses";
import { project } from "../../screens/app-route-fixture";

/**
 * The project list that the projects' pages keep current in the background,
 * and the Projects panel that opens with it. The API client and the reads run
 * as the application wrote them, over this file's own `fetch`, which the
 * client takes when its module first loads.
 */

const workspace: Workspace = {
  id: project.workspaceId,
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "absent",
  version: 1,
};

/** The names of the workspace's projects, or a failed read of them. */
let names: () => Promise<string[] | undefined>;
/** How many times the project list was read. */
let reads = 0;

const named = (name: string): Project => ({
  ...project,
  id: "id-" + name,
  slug: name,
  name,
});

const headers = { "content-type": "application/json" };

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname } = new URL(request.url);
  if (request.method === "PATCH") return Response.json(named("renamed"));
  if (pathname === "/v1/workspaces")
    return Response.json({ items: [workspace], nextCursor: null });
  if (pathname === "/v1/github/installations")
    return Response.json({ items: [], nextCursor: null });
  reads += 1;
  const items = await names();
  if (items)
    return Response.json({ items: items.map(named), nextCursor: null });
  const { status, body } = apiFailure("unavailable");
  return new Response(body, { status, headers });
};

beforeEach(() => {
  reads = 0;
  names = async () => ["web"];
});

/** A project's pages on a tab double, with the Projects panel open or not. */
async function pages() {
  const { ProjectListScope, projectListRefreshMs } =
    await import("../../../viewer/panels/project-list");
  const { ProjectsPanel } = await import("../../../viewer/panels/projects");
  const { agentSchedule } = await import("../../data/agent-fixtures");
  const tab = agentSchedule();
  const schedule = { ...tab.schedule, now: () => 0 };
  const nothing = () => undefined;
  const page = (open: boolean, reader = "reader") =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ProjectListScope, {
        reader,
        schedule,
        children: open
          ? createElement(ProjectsPanel, {
              workspaceId: workspace.id,
              currentProjectId: "id-other",
              onOpenProject: nothing,
              onWorkspaceSettings: nothing,
              onCreateProject: nothing,
              onCreateWorkspace: nothing,
            })
          : null,
      }),
    });
  const view = render(page(false));
  await settled(1);
  return {
    show: (open: boolean, reader?: string) => view.rerender(page(open, reader)),
    interval: () => act(async () => tab.tick(projectListRefreshMs)),
  };
}

/** Wait until the list was read `count` times and the last answer landed. */
async function settled(count: number) {
  await waitFor(() => assert.equal(reads, count));
  await act(async () => {
    await new Promise((done) => setImmediate(done));
  });
}

const waiting = () => screen.queryAllByText(/Loading projects/).length > 0;

test("the panel opens with the list that was read before it, and a read again updates it in place", async () => {
  const { show } = await pages();
  let answer: ((items: string[]) => void) | undefined;
  names = () => new Promise((resolve) => (answer = resolve));
  show(true);
  screen.getByText("web");
  assert.equal(waiting(), false);
  await waitFor(() => assert.ok(answer, "the open panel reads again"));
  screen.getByText("web");
  answer?.(["web", "site"]);
  await waitFor(() => screen.getByText("site"));
});

test("a read again that fails keeps the list", async () => {
  const { show } = await pages();
  names = async () => undefined;
  show(true);
  await settled(2);
  screen.getByText("web");
  assert.equal(screen.queryAllByText("Projects couldn’t load").length, 0);
});

test("a first read that failed runs again when the panel opens", async () => {
  names = async () => undefined;
  const { show } = await pages();
  names = async () => ["web"];
  show(true);
  await waitFor(() => screen.getByText("web"));
});

test("the list is read again at the interval and after a write that changes it, with the panel closed", async () => {
  const { interval } = await pages();
  await interval();
  await settled(2);
  const { updateProject } = await import("../../../data/projects");
  await act(async () => {
    await updateProject("id-web", {
      name: "renamed",
      slug: "web",
      visibility: "public",
      requireApproval: false,
      version: 1,
    });
  });
  await settled(3);
});

test("another reader never sees the list of the reader before", async () => {
  const { show } = await pages();
  names = () => new Promise(() => undefined);
  show(true, "another");
  assert.equal(screen.queryAllByText("web").length, 0);
  assert.equal(waiting(), true);
});
