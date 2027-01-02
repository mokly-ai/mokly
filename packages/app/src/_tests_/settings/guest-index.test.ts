import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { TestContext } from "node:test";

import { cleanup, fireEvent, renderHook, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { Resource } from "../../data/use-resource";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsScope } from "../../settings/scope";
import { apiFailure } from "../api-responses";
import { forget, seen } from "../press-doubles";
import { project } from "../screens/app-route-fixture";
import { session } from "../session/fixture";

import { narrow, openRoute, resize, settle, wide } from "./route-fixture";

/*
 * Settings on a compact surface for a guest, who has a project and belongs to
 * no workspace. Only the project that the guest opened settings over can give
 * the index its Project section.
 */

beforeEach(() => {
  forget();
  window.localStorage.clear();
  window.sessionStorage.clear();
  resize(narrow);
});

/**
 * The API of a guest of one project. The read of that project answers, or
 * says that the guest lost the project, or fails, or never ends.
 */
function guest(
  t: TestContext,
  read: "granted" | "not-found" | "unavailable" | "held" = "granted",
) {
  const http: Middleware = {
    async onRequest({ schemaPath }) {
      switch (schemaPath) {
        case "/v1/session":
          return Response.json(session(true));
        case "/v1/workspaces":
          return Response.json({ items: [], nextCursor: null });
        case "/v1/projects/{projectId}":
        case "/v1/workspaces/by-slug/{workspaceSlug}/projects/{projectSlug}": {
          if (read === "granted") return Response.json(project);
          if (read === "held") return new Promise<Response>(() => undefined);
          const { status, body } = apiFailure(read);
          return new Response(body, { status });
        }
        default:
          // The other reads are the panes' own, which these tests leave open.
          return new Promise<Response>(() => undefined);
      }
    },
  };
  api.use(http);
  t.after(() => {
    cleanup();
    api.eject(http);
  });
}

/** Where the compact dialog hands `pane` over to, from the guest's project. */
async function handedOver(pane: SurfaceId): Promise<string | undefined> {
  const { useDialogOpening } = await import("../../settings/dialog-opening");
  const scope: Resource<SettingsScope> = {
    status: "ready",
    value: { workspaces: [], project },
  };
  const requested = pane === "sections" ? "" : pane;
  const { unmount } = renderHook(() =>
    useDialogOpening({
      open: true,
      compact: true,
      requested,
      scope,
      userId: session(true).user.id,
      pathname: "/acme/web",
      search: `?tag=new&settings=${requested}`,
    }),
  );
  unmount();
  return seen.replaced.at(-1);
}

/** The workspace and the project that the project's own routes name. */
const web = { workspaceSlug: "acme", projectSlug: "web" };
const index = `/settings?settingsProject=${project.id}`;
const sectionsShown = () =>
  screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);
const linkTo = (name: string | RegExp) =>
  screen.getByRole("link", { name }).getAttribute("href");

test("the index that a guest opens over a project lists that project's panes", async (t) => {
  guest(t);
  const address = await handedOver("sections");
  assert.equal(address, `/settings?tag=new&settingsProject=${project.id}`);
  await openRoute(address, "sections", {});
  assert.deepEqual(sectionsShown(), ["You", "Project"]);
  assert.equal(
    linkTo(/^Access/),
    `/acme/web/settings/access?settingsProject=${project.id}`,
  );
  assert.equal(screen.queryByText("Create your first workspace"), null);
});

test("a guest's index keeps its project after a step to any pane and back", async (t) => {
  guest(t);
  await openRoute(index, "sections", {});
  const account = linkTo(/^Account/);
  assert.equal(account, `/settings/account?settingsProject=${project.id}`);
  cleanup();

  await openRoute(account, "account", {});
  assert.equal(linkTo("Settings"), index);
  cleanup();

  // A link to the project's own route names the project in its path alone.
  await openRoute("/acme/web/settings/access", "access", web);
  assert.equal(linkTo("Settings"), index);
});

for (const read of ["held", "unavailable"] as const)
  test(`a guest's panes work and go back to the project's index while the project read is ${read}`, async (t) => {
    guest(t, read);
    // The reader's own pane needs nothing of the project.
    await openRoute(
      `/settings/account?settingsProject=${project.id}`,
      "account",
      {},
    );
    assert.ok(screen.getByRole("textbox", { name: "Name" }));
    assert.equal(linkTo("Settings"), index);
    cleanup();

    await openRoute(
      `/acme/web/settings/access?settingsProject=${project.id}`,
      "access",
      web,
    );
    assert.equal(linkTo("Settings"), index);
  });

test("a guest's own pane that widens opens the dialog over the project", async (t) => {
  guest(t);
  await openRoute(
    `/settings/account?settingsProject=${project.id}`,
    "account",
    {},
  );
  assert.deepEqual(seen.replaced, []);
  resize(wide);
  await settle();
  assert.deepEqual(seen.replaced, ["/acme/web?settings=account"]);
});

test("the guest's own panes keep the project too when the dialog hands over to them", async () => {
  assert.equal(
    await handedOver("account"),
    `/settings/account?tag=new&settingsProject=${project.id}`,
  );
  // A pane of the project names it in its path.
  assert.equal(await handedOver("access"), "/acme/web/settings/access?tag=new");
});

test("an index whose project the reader cannot open shows what the reader has", async (t) => {
  guest(t, "not-found");
  await openRoute(index, "sections", {});
  assert.deepEqual(sectionsShown(), ["You", "Create your first workspace"]);
  fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
  assert.deepEqual(seen.pushed, ["/new"]);
});

test("a guest's index that widens opens the dialog over the project, without the kept project", async (t) => {
  guest(t);
  resize(wide);
  await openRoute(index, "sections", {});
  assert.deepEqual(seen.replaced, ["/acme/web?settings="]);
});
