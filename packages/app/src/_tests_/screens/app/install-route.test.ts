import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type { Workspace } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { apiFailure } from "../../api-responses";
import { configuration } from "../../data/agent-fixtures";
import { session } from "../../session/fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

/*
 * The two steps that start an App installation, as their route draws them
 * under the app's providers, with the API's answers from the client's
 * middleware.
 */
registerViewerModules();

declare const happyDOM: DetachedWindowAPI;

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000044",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "absent",
  version: 1,
};

/** Each step, by the control that starts its installation. */
const steps = [
  { control: "Install on GitHub", address: { workspaceId: workspace.id } },
  { control: "Continue on GitHub", address: { installationId: "42" } },
] as const;

const opensSoon = "App installation opens soon";

function refusal(reason: ApiReason): Response {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Open one step while the configuration read gets `answer`. */
async function open(
  t: TestContext,
  address: (typeof steps)[number]["address"],
  answer: Response | Promise<Response>,
) {
  happyDOM.setURL("https://app.example.test/install");
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      if (schemaPath === "/v1/configuration") return answer;
      if (schemaPath === "/v1/session") return Response.json(session(false));
      if (schemaPath === "/v1/workspaces")
        return Response.json({ items: [workspace], nextCursor: null });
      if (schemaPath === "/v1/workspaces/{workspaceId}")
        return Response.json(workspace);
      assert.equal(request.method + " " + schemaPath, startInstallation);
      return refusal("operation-unavailable");
    },
  };
  api.use(middleware);
  t.after(() => api.eject(middleware));
  const { InstallRoute } = await import("../../../screens/app/install-route");
  const { SessionProvider } = await import("../../../session/context");
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        children: createElement(SessionProvider, {
          children: createElement(InstallRoute, address),
        }),
      }),
    }),
  );
}

const startInstallation = "POST /v1/github/installations";

// Catches a step that says it only after a press, one that says it as a
// failure, and one that says it twice after a press.
for (const { control, address } of steps) {
  test(`${control}: a deployment without GitHub says before a press that installation opens soon`, async (t) => {
    await open(t, address, Response.json(configuration({ github: false })));
    const start = await screen.findByRole("button", { name: control });
    assert.equal(screen.getAllByText(opensSoon).length, 1);
    assert.equal(screen.queryByRole("alert"), null);

    fireEvent.click(start);
    const refused = await screen.findByRole("alert");
    assert.match(refused.textContent ?? "", new RegExp(opensSoon));
    assert.equal(screen.getAllByText(opensSoon).length, 1);
  });

  test(`${control}: the step keeps its waiting form until the configuration answer comes`, async (t) => {
    const held = Promise.withResolvers<Response>();
    await open(t, address, held.promise);
    // Every other read of the step has its answer by then.
    await act(async () => {
      for (let turn = 0; turn < 20; turn += 1)
        await new Promise((resolve) => setImmediate(resolve));
    });
    assert.equal(screen.queryByRole("button", { name: control }), null);
    assert.ok(document.querySelector('[aria-busy="true"]'));

    held.resolve(Response.json(configuration()));
    await screen.findByRole("button", { name: control });
    assert.equal(screen.queryByText(opensSoon), null);
  });

  test(`${control}: a step whose configuration read failed learns it from the refusal`, async (t) => {
    await open(t, address, refusal("unavailable"));
    const start = await screen.findByRole("button", { name: control });
    assert.equal(screen.queryByText(opensSoon), null);

    fireEvent.click(start);
    const refused = await screen.findByRole("alert");
    assert.match(refused.textContent ?? "", new RegExp(opensSoon));
  });
}
