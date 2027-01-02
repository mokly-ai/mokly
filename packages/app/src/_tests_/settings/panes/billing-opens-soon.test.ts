import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { Workspace } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import type { TabSchedule } from "../../../data/tab-refresh";
import { emptyAgentPool } from "../../agent-pool-fixture";
import { apiFailure } from "../../api-responses";
import { configuration } from "../../data/agent-fixtures";
import { fixtureDesktopOrigin } from "../../desktop-fixture";

/**
 * The real Billing pane in a DOM under the page's configuration answer, with
 * its billing reads counted and answered at the API client.
 */

const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context),
});

declare const happyDOM: DetachedWindowAPI;

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000079",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "absent",
  version: 1,
};

const free = () =>
  Response.json({
    plan: "free",
    seats: [],
    subscription: null,
    agentPool: emptyAgentPool("free", 0),
    manageable: true,
    checkoutAvailable: true,
  });

/** Let every settled request and its follow-up steps run. */
const settled = () =>
  act(async () => {
    for (let step = 0; step < 10; step += 1) await setImmediate();
  });

/**
 * Open the pane on a page whose configuration reads give each of `configured`
 * in turn, and whose billing reads give `billing`. Answers how many billing
 * reads ran, and the step that reads the configuration again.
 */
async function open(
  t: TestContext,
  configured: (Response | Promise<Response>)[],
  billing: () => Response,
) {
  let refresh: () => void = () => assert.fail("no refresh is scheduled");
  const schedule: TabSchedule = {
    every: (run) => {
      refresh = run;
      return () => undefined;
    },
    onVisibilityChange: () => () => undefined,
    visible: () => true,
    now: () => 0,
  };
  const reads = {
    billing: 0,
    configurationAgain: async () => {
      act(() => refresh());
      await settled();
    },
  };
  const answers = {
    onRequest({ schemaPath }: { schemaPath: string }) {
      if (schemaPath === "/v1/configuration") {
        const answer = configured.shift();
        assert.ok(answer);
        return answer;
      }
      assert.equal(schemaPath, "/v1/workspaces/{workspaceId}/billing");
      reads.billing += 1;
      return billing();
    },
  };
  api.use(answers);
  t.after(() => api.eject(answers));
  const { BillingPane } = await import("../../../settings/panes/billing-pane");
  const { DirtyProvider } = await import("../../../settings/dirty");
  const page = (pane: boolean) =>
    createElement(ConfigurationProvider, {
      schedule,
      children: createElement(
        DirtyProvider,
        null,
        pane
          ? createElement(BillingPane, {
              workspace,
              checkout: {
                visit: () => ({ userId: "owner", page: undefined }),
                landingCleared: () => undefined,
              },
            })
          : null,
      ),
    });
  const view = render(page(false));
  await settled();
  view.rerender(page(true));
  await settled();
  return reads;
}

const opensSoon = "Billing opens soon.";

function unavailable(reason: "unavailable" | "operation-unavailable") {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("a deployment without billing says that billing opens soon and sends no billing read", async (t) => {
  const reads = await open(
    t,
    [Response.json(configuration({ billing: false }))],
    () => unavailable("operation-unavailable"),
  );
  screen.getByText(opensSoon);
  assert.equal(reads.billing, 0);
});

test("a pane whose configuration read failed learns it from its billing read", async (t) => {
  const reads = await open(
    t,
    [unavailable("unavailable"), unavailable("unavailable")],
    () => unavailable("operation-unavailable"),
  );
  screen.getByText(opensSoon);
  assert.equal(reads.billing, 1);
});

// Catches a pane that holds its plan until an answer that it does not need.
test("the plan shows while the configuration answer is still read, and it stays", async (t) => {
  const held = Promise.withResolvers<Response>();
  const reads = await open(t, [held.promise], free);
  screen.getByTestId("upgrade-to-team");
  assert.equal(reads.billing, 1);

  held.resolve(Response.json(configuration({ billing: true })));
  await settled();
  screen.getByTestId("upgrade-to-team");
  assert.equal(reads.billing, 1);
});

// Catches a focus that trusts an answer which is minutes old, in both ways.
test("a focus of the desktop window asks the API whether billing is there", async (t) => {
  happyDOM.setURL(fixtureDesktopOrigin + "/acme/-/settings/billing");
  const focus = async () => {
    act(() => void window.dispatchEvent(new Event("focus")));
    await settled();
  };
  let configured = false;
  const reads = await open(
    t,
    [Response.json(configuration({ billing: false }))],
    () => (configured ? free() : unavailable("operation-unavailable")),
  );
  await focus();
  screen.getByText(opensSoon);
  assert.equal(reads.billing, 1);

  configured = true;
  await focus();
  screen.getByTestId("upgrade-to-team");
  assert.equal(reads.billing, 2);

  configured = false;
  await focus();
  screen.getByText(opensSoon);
  assert.equal(reads.billing, 3);
});

// Catches a Try again that sends nothing once the answer says off again.
test("Try again reads billing after the configuration answer went on and off", async (t) => {
  const answers = [unavailable("unavailable"), free()];
  const reads = await open(
    t,
    [false, true, false].map((billing) =>
      Response.json(configuration({ billing })),
    ),
    () => answers.shift() ?? assert.fail("one read too many"),
  );
  await reads.configurationAgain();
  const retry = screen.getByRole("button", { name: "Try again" });
  await reads.configurationAgain();

  fireEvent.click(retry);
  await settled();
  screen.getByTestId("upgrade-to-team");
  assert.equal(reads.billing, 2);
});
