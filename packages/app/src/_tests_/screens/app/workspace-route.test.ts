import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";
import type { ReactNode } from "react";

import type { Plan } from "../../../api/types";
import { shellAuth } from "../../page-window";
import { session } from "../../session/fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

/**
 * Routes of one workspace that stay open while the workspace changes somewhere
 * else, with the real session provider and API client over this file's own
 * `fetch`, which the client takes when its module first loads.
 */
registerViewerModules();
configure({ asyncUtilTimeout: 10_000 });

declare const happyDOM: DetachedWindowAPI;

const askAnOwner = "Ask an owner to upgrade to Team.";
const ids = {
  acme: "01994f10-0000-7000-8000-000000000044",
  globex: "01994f10-0000-7000-8000-000000000055",
};

/** What the API answers now, and how many reads of the workspace arrived. */
const api = {
  plan: "free" as Plan,
  listed: ["acme", "globex"] as (keyof typeof ids)[],
  workspaceReads: 0,
  /** Each read of the workspace waits for this before it answers. */
  held: Promise.resolve(),
};

function workspace(slug: keyof typeof ids) {
  return {
    id: ids[slug],
    name: slug,
    slug,
    canonicalSlug: slug,
    role: "member",
    plan: api.plan,
    githubInstallationState: "absent",
    version: 1,
  };
}

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname } = new URL(request.url);
  if (pathname.endsWith("/session")) return Response.json(session(false));
  if (pathname.endsWith("/slug-suggestion"))
    return Response.json({ slug: "site" });
  api.workspaceReads += 1;
  await api.held;
  if (pathname === "/v1/workspaces")
    return Response.json({ items: api.listed.map(workspace) });
  assert.ok(
    ["/v1/workspaces/by-slug/acme", "/v1/workspaces/" + ids.acme].includes(
      pathname,
    ),
    pathname,
  );
  return Response.json(workspace("acme"));
};

beforeEach(() => {
  api.plan = "free";
  api.listed = ["acme", "globex"];
  api.workspaceReads = 0;
  api.held = Promise.resolve();
  window.sessionStorage.clear();
});

/** Draw one route at `address`, with its providers. */
async function openRoute(address: string, route: ReactNode) {
  happyDOM.setURL(address);
  const { SessionProvider } = await import("../../../session/context");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionProvider, { children: route }),
    }),
  );
}

/** Say whether the tab is visible, as the browser does on each change. */
function show(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

const repository = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Repository" });
const privateChosen = () =>
  screen.getByRole("radio", { name: "Private" }).getAttribute("aria-checked");
const createDisabled = () =>
  screen
    .getByRole("button", { name: "Create project" })
    .getAttribute("aria-disabled") === "true";

/**
 * Open a member's CLI form at `origin`, name a repository and choose Private
 * on Free. Then move the workspace to Team, run `comeBack`, and expect the
 * same form with its answers, first while the new read runs and then on Team.
 */
async function upgradeOutside(origin: string, comeBack: () => void) {
  const { CliProjectRoute } =
    await import("../../../screens/app/cli-project-route");
  await openRoute(
    origin + "/acme/-/new/cli",
    createElement(CliProjectRoute, { workspaceSlug: "acme" }),
  );
  await waitFor(() => assert.equal(repository().readOnly, false));
  fireEvent.change(repository(), { target: { value: "gitlab.com/acme/site" } });
  // The form is complete once the slug is suggested, so only the gate holds it.
  await waitFor(() => assert.equal(createDisabled(), false));
  fireEvent.click(screen.getByRole("radio", { name: "Private" }));
  const field = repository();
  const kept = () => {
    assert.ok(repository() === field, "the form stays mounted");
    assert.equal(field.value, "gitlab.com/acme/site");
    assert.equal(privateChosen(), "true");
  };

  const answer = Promise.withResolvers<void>();
  api.held = answer.promise;
  api.plan = "team";
  comeBack();
  await waitFor(() => assert.equal(api.workspaceReads, 2));
  kept();
  screen.getByText(askAnOwner);
  assert.equal(createDisabled(), true);

  answer.resolve();
  await waitFor(() => assert.equal(createDisabled(), false));
  kept();
  assert.equal(screen.queryAllByText(askAnOwner).length, 0);
  assert.equal(api.workspaceReads, 2);
}

test("a form follows an outside upgrade when its tab becomes visible, with no read while it is hidden", () =>
  upgradeOutside("https://app.example.test", () => {
    show("hidden");
    show("visible");
  }));

test("a form in the desktop app follows an outside upgrade when the window gets focus", () => {
  window.moklyDesktopAuth = shellAuth();
  return upgradeOutside("mokly-app://desktop", () =>
    act(() => void window.dispatchEvent(new Event("focus"))),
  );
});

test("a route that names no workspace keeps the one it opened when the list's order changes", async () => {
  const { WorkspaceRoute } =
    await import("../../../screens/app/workspace-route");
  await openRoute(
    "https://app.example.test/install",
    createElement(WorkspaceRoute, {
      title: "Install the Mokly app",
      waiting: () => "Waiting",
      children: ({ workspace: { slug, plan } }) => `${slug} on ${plan}`,
    }),
  );
  await screen.findByText("acme on free");
  api.listed = ["globex", "acme"];
  api.plan = "team";
  show("visible");
  await screen.findByText(/ on team$/);
  screen.getByText("acme on team");
});
