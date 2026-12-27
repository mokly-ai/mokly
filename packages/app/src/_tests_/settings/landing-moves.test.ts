import "../dom";
import "../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import type { Project, Workspace } from "../../api/types";
import type { Resource } from "../../data/use-resource";
import { settingsPath } from "../../navigation/paths";
import { checkoutRecord, recordCheckout } from "../../settings/checkout-record";
import { movedDialog } from "../../settings/routes";
import { scopeWorkspaceId } from "../../settings/scope";
import type { SettingsScope } from "../../settings/scope";
import { forget, seen } from "../press-doubles";
import { project as anyProject } from "../screens/app-route-fixture";
import { signedIn } from "../session/signed-in-doubles";

/*
 * Where the app takes a Checkout landing: it goes along to the next page of
 * its own workspace, and to no page of another one. Closing the dialog ends it.
 */

const workspaceOf = (slug: string): Workspace =>
  ({
    id: slug + "-id",
    slug,
    name: slug,
    plan: "free",
    role: "owner",
    githubInstallationState: "connected",
  }) as Workspace;
const paid = workspaceOf("paid");
const own = workspaceOf("own");
const projectIn = ({ id, slug }: Workspace): Project => ({
  ...anyProject,
  id: slug + "-web",
  workspaceId: id,
  workspaceSlug: slug,
});
const landing = "?checkout=success&branch=main";

/** The API of an account that opens `own`, and each workspace's projects. */
function backend(t: TestContext, projects: readonly Project[]) {
  const page = (items: readonly unknown[]) =>
    Response.json({ items, nextCursor: null });
  const http: Middleware = {
    onRequest({ schemaPath, params }) {
      if (schemaPath === "/v1/workspaces") return page([own]);
      if (schemaPath === "/v1/workspaces/{workspaceId}/projects")
        return page(
          projects.filter(
            ({ workspaceId }) => workspaceId === params.path?.workspaceId,
          ),
        );
      assert.fail("Unexpected API read " + schemaPath);
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
}

beforeEach(() => {
  forget();
  window.localStorage.clear();
});

/** Open the Billing route of `paid` with a landing, whose scope is `scope`. */
async function openLanding(
  scope: SettingsScope,
  compact = false,
  namesWorkspace = true,
) {
  const { useLayerAddress } = await import("../../settings/layer-address");
  const pathname = settingsPath({ pane: "billing", workspaceSlug: "paid" });
  const input = {
    compact,
    requested: "billing",
    namesWorkspace,
    scope: { status: "ready", value: scope },
    signedIn: true,
    pathname,
    search: landing,
    visit: {
      landing: "success",
      page: undefined,
      wayBack: undefined,
      endReturn: () => undefined,
    },
  } as const;
  renderHook(() => useLayerAddress(input));
  await act(async () => {
    for (let turn = 0; turn < 4; turn += 1)
      await new Promise((done) => setImmediate(done));
  });
}

test("a landing that the reader's account cannot open leaves its payment behind", async (t) => {
  backend(t, [projectIn(own)]);
  await openLanding({ workspaces: [own] });
  assert.deepEqual(seen.replaced, ["/own/web?branch=main&settings=billing"]);
});

test("on a compact surface, a landing that the reader's account cannot open leaves its payment behind", async (t) => {
  backend(t, [projectIn(own)]);
  await openLanding({ workspaces: [own] }, true);
  assert.deepEqual(seen.replaced, [
    settingsPath({ pane: "sections" }) + "?branch=main",
  ]);
});

test("a landing goes along to the project and to the home of its workspace", async (t) => {
  backend(t, []);
  await openLanding({
    workspaces: [paid],
    workspace: paid,
    project: projectIn(paid),
  });
  await openLanding({ workspaces: [paid], workspace: paid });
  assert.deepEqual(seen.replaced, [
    "/paid/web?checkout=success&branch=main&settings=billing",
    "/paid/-/new?checkout=success&branch=main&settings=billing",
  ]);
});

test("a route that names no workspace takes a landing to no page", async (t) => {
  backend(t, [projectIn(own)]);
  await openLanding({ workspaces: [own], workspace: own }, false, false);
  await openLanding({ workspaces: [own], workspace: own }, true, false);
  assert.deepEqual(seen.replaced, [
    "/own/web?branch=main&settings=billing",
    settingsPath({ pane: "billing", workspaceSlug: "own" }) + "?branch=main",
  ]);
});

test("a landing of the dialog's own project stays behind when the page moves", () => {
  const { id } = paid;
  const dialog = "settings=billing&settingsProject=p";
  assert.equal(
    movedDialog("/install", dialog + "&checkout=success", { from: id, to: id }),
    "/install?" + dialog,
  );
});

test("a guest's scope is in the workspace of its project", () => {
  const project = projectIn(paid);
  const scope: Resource<SettingsScope> = {
    status: "ready",
    value: { workspaces: [own], project },
  };
  assert.equal(scopeWorkspaceId(scope), paid.id);
  assert.equal(scopeWorkspaceId({ status: "loading" }), undefined);
});

test("a landing over the repository step goes along to the install step once the last GitHub account goes", async (t) => {
  backend(t, []);
  const { ChooseRepositoryScreen } =
    await import("../../screens/account/choose-repository-screen");
  window.history.replaceState(
    null,
    "",
    "/paid/-/new?draft=1&settings=github&checkout=success",
  );
  const page = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ChooseRepositoryScreen, {
        user: signedIn.user,
        workspace: { ...paid, githubInstallationState: "absent" },
      }),
    }),
  );
  t.after(page.unmount);
  assert.deepEqual(seen.replaced, [
    "/install?workspaceId=paid-id&settings=github&checkout=success",
  ]);
});

for (const [name, search, account, workspaceId, left] of [
  [
    "before the workspace is read ends the account's return",
    landing,
    "ada",
    undefined,
    undefined,
  ],
  [
    "over its own workspace ends its return",
    landing,
    "ada",
    paid.id,
    undefined,
  ],
  [
    "over another workspace keeps the return of the paid one",
    landing,
    "ada",
    own.id,
    paid.id,
  ],
  [
    "before the account is read keeps the return",
    landing,
    undefined,
    undefined,
    paid.id,
  ],
  [
    "over no landing keeps the return",
    "?settings=billing",
    "ada",
    undefined,
    paid.id,
  ],
] as const)
  test(`closing the dialog ${name}`, async () => {
    const { endLandingReturn } = await import("../../settings/dialog-opening");
    window.sessionStorage.clear();
    recordCheckout(paid, { userId: "ada", page: undefined }, Date.now());
    endLandingReturn(search, account, workspaceId);
    assert.equal(checkoutRecord("ada", Date.now())?.workspaceId, left);
  });
