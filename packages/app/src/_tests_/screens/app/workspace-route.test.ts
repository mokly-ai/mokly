import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";

import type { Plan } from "../../../api/types";
import { shellAuth } from "../../page-window";
import { session } from "../../session/fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

/**
 * A member's CLI form while an owner moves the workspace to Team somewhere
 * else, with the real session provider and API client over this file's own
 * `fetch`, which the client takes when its module first loads.
 */
registerViewerModules();

declare const happyDOM: DetachedWindowAPI;

const askAnOwner = "Ask an owner to upgrade to Team.";

/** The plan that a read of the workspace answers, and how many arrived. */
const api = { plan: "free" as Plan, workspaceReads: 0 };

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname } = new URL(request.url);
  if (pathname.endsWith("/session")) return Response.json(session(false));
  if (pathname.endsWith("/slug-suggestion"))
    return Response.json({ slug: "site" });
  assert.equal(pathname, "/v1/workspaces/by-slug/acme");
  api.workspaceReads += 1;
  return Response.json({
    id: "01994f10-0000-7000-8000-000000000044",
    name: "Acme",
    slug: "acme",
    canonicalSlug: "acme",
    role: "member",
    plan: api.plan,
    githubInstallationState: "absent",
    version: 1,
  });
};

/** Say whether the tab is visible, as the browser does on each change. */
function show(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => {
  api.plan = "free";
  api.workspaceReads = 0;
  window.sessionStorage.clear();
});

const repository = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Repository" });
const createDisabled = () =>
  screen
    .getByRole("button", { name: "Create project" })
    .getAttribute("aria-disabled") === "true";

/** Open the form at `origin`, name a repository and choose Private on Free. */
async function openGatedForm(origin: string) {
  happyDOM.setURL(origin + "/acme/-/new/cli");
  const { CliProjectRoute } =
    await import("../../../screens/app/cli-project-route");
  const { SessionProvider } = await import("../../../session/context");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionProvider, {
        children: createElement(CliProjectRoute, { workspaceSlug: "acme" }),
      }),
    }),
  );
  await waitFor(() => assert.equal(repository().readOnly, false));
  fireEvent.change(repository(), { target: { value: "gitlab.com/acme/site" } });
  // The form is complete once the slug is suggested, so only the gate holds it.
  await waitFor(() => assert.equal(createDisabled(), false));
  fireEvent.click(screen.getByRole("radio", { name: "Private" }));
  screen.getByText(askAnOwner);
  assert.equal(createDisabled(), true);
}

/** The form on Team: no plan line, Create project ready, answers kept. */
async function gateLifts() {
  await waitFor(() =>
    assert.equal(screen.queryAllByText(askAnOwner).length, 0),
  );
  assert.equal(createDisabled(), false);
  assert.equal(repository().value, "gitlab.com/acme/site");
}

test("a form follows an outside upgrade when its tab becomes visible, with no read while it is hidden", async () => {
  await openGatedForm("https://app.example.test");
  assert.equal(api.workspaceReads, 1);
  show("hidden");
  api.plan = "team";
  show("visible");
  await gateLifts();
  assert.equal(api.workspaceReads, 2);
});

test("a form in the desktop app follows an outside upgrade when the window gets focus", async () => {
  window.moklyDesktopAuth = shellAuth();
  await openGatedForm("mokly-app://desktop");
  api.plan = "team";
  act(() => void window.dispatchEvent(new Event("focus")));
  await gateLifts();
});
