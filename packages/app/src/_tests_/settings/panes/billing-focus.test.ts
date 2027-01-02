import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { api } from "../../../api/client";
import type { Billing, Workspace } from "../../../api/types";
import {
  ResourceInvalidationProvider,
  projectResourceScope,
  workspaceResourceScope,
} from "../../../data/resource-invalidation";
import { useResource } from "../../../data/use-resource";
import { emptyAgentPool } from "../../agent-pool-fixture";
import { ConfiguredPage } from "../../data/configured-page";
import { fixtureDesktopOrigin } from "../../desktop-fixture";
import { project } from "../../viewer/stage-view-fixtures";

/**
 * The real Billing pane in the desktop app's window, in a DOM, with its real
 * reads answered at the API client. Stripe opens in the system browser, so the
 * window's focus is the only sign that the reader is back.
 */

const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context),
});

const checkoutUrl = "https://checkout.stripe.test/c/pay/cs_test_window";

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000077",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "absent",
  version: 1,
};

function billing(plan: Billing["plan"]): Billing {
  return {
    plan,
    seats: [],
    subscription: null,
    agentPool: emptyAgentPool(plan, 0),
    manageable: true,
    checkoutAvailable: plan === "free",
  };
}

/** Let every settled request and its follow-up steps run. */
async function settled(): Promise<void> {
  for (let step = 0; step < 10; step += 1) await setImmediate();
}

/**
 * Mount the pane in the desktop app's window, beside one read of the workspace
 * and one of the project. Each billing read answers the next plan of `plans`.
 * Answers how often each read ran, and the pages that the window opened.
 */
async function mountPane(t: TestContext, plans: Billing["plan"][]) {
  const { happyDOM } = window as unknown as {
    happyDOM: { setURL: (url: string) => void };
  };
  happyDOM.setURL(fixtureDesktopOrigin + "/acme/-/settings/billing");
  const reads = { billing: 0, workspace: 0, project: 0 };
  const opened: unknown[] = [];
  t.mock.method(window, "open", (address: unknown) => {
    opened.push(address);
    return null;
  });
  const billingPath = `/v1/workspaces/${workspace.id}/billing`;
  const answers = {
    onRequest({ request }: { request: Request }) {
      const asked = request.method + " " + new URL(request.url).pathname;
      if (asked === `POST ${billingPath}/checkout`)
        return Response.json({ url: checkoutUrl });
      const plan = plans[reads.billing];
      if (asked !== `GET ${billingPath}` || plan === undefined)
        return new Response(null, { status: 500 });
      reads.billing += 1;
      return Response.json(billing(plan));
    },
  };
  api.use(answers);
  t.after(() => {
    api.eject(answers);
    window.sessionStorage.clear();
  });

  const { BillingPane } = await import("../../../settings/panes/billing-pane");
  const { DirtyProvider } = await import("../../../settings/dirty");
  function Dependents() {
    useResource(async () => (reads.workspace += 1), "workspace", true, [
      workspaceResourceScope(workspace.id),
    ]);
    useResource(async () => (reads.project += 1), "project", true, [
      projectResourceScope(project.id),
    ]);
    return null;
  }
  await act(async () => {
    render(
      createElement(
        ResourceInvalidationProvider,
        null,
        createElement(
          DirtyProvider,
          null,
          createElement(BillingPane, {
            workspace,
            project,
            checkout: {
              visit: () => ({ userId: "owner", page: undefined }),
              landingCleared: () => undefined,
            },
          }),
        ),
        createElement(Dependents),
      ),
      { wrapper: ConfiguredPage },
    );
    await settled();
  });
  return { reads, opened };
}

/** Give the window focus back, as the reader does on their return. */
async function focus(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    await settled();
  });
}

test("a focus of the desktop window reads billing again, and a Team read refreshes the workspace and project reads", async (t) => {
  const { reads } = await mountPane(t, ["free", "team"]);
  assert.deepEqual(reads, { billing: 1, workspace: 1, project: 1 });

  await focus();
  assert.deepEqual(reads, { billing: 2, workspace: 2, project: 2 });
  assertSameElement(screen.queryByTestId("upgrade-to-team"), null);
  screen.getByTestId("manage-billing");
});

test("the first focus after Checkout reads billing until Team, and then refreshes the workspace and project reads", async (t) => {
  const { reads, opened } = await mountPane(t, ["free", "free", "team"]);
  await act(async () => {
    fireEvent.click(screen.getByTestId("upgrade-to-team"));
    await settled();
  });
  assert.deepEqual(opened, [checkoutUrl]);

  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  await focus();
  assert.deepEqual(reads, { billing: 2, workspace: 1, project: 1 });

  // The webhook wrote Team after the reader came back.
  await act(async () => {
    t.mock.timers.tick(2_000);
    await settled();
  });
  assert.deepEqual(reads, { billing: 3, workspace: 2, project: 2 });
  assertSameElement(screen.queryByTestId("upgrade-to-team"), null);
});
