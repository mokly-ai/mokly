import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { Billing, Workspace } from "../../../api/types";
import { emptyAgentPool } from "../../agent-pool-fixture";
import { ConfiguredPage } from "../../data/configured-page";

/**
 * The real Billing pane on a Checkout landing in a browser tab, in a DOM,
 * with its billing reads answered at the API client: when the pane takes the
 * landing off the address and ends its return.
 */

const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context),
});

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000078",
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
  await act(async () => {
    for (let step = 0; step < 10; step += 1) await setImmediate();
  });
}

/**
 * Mount the pane over a page on a landing of `result`. Each billing read
 * answers as `answer` says at that moment. The log holds the workspace of each
 * landing that the pane took off the address.
 */
async function land(t: TestContext, result: "success" | "cancelled") {
  const { happyDOM } = window as unknown as {
    happyDOM: { setURL: (url: string) => void };
  };
  happyDOM.setURL(
    `https://app.mokly.test/acme/-/new?settings=billing&checkout=${result}`,
  );
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const state = {
    answer: (): Response | Promise<Response> => Response.json(billing("free")),
    cleared: [] as string[],
  };
  const answers = { onRequest: () => state.answer() };
  api.use(answers);
  t.after(() => api.eject(answers));
  const { BillingPane } = await import("../../../settings/panes/billing-pane");
  const { DirtyProvider } = await import("../../../settings/dirty");
  render(
    createElement(
      DirtyProvider,
      null,
      createElement(BillingPane, {
        workspace,
        checkout: {
          visit: () => ({ userId: "owner", page: undefined }),
          landingCleared: (id) => void state.cleared.push(id),
        },
      }),
    ),
    { wrapper: ConfiguredPage },
  );
  await settled();
  return state;
}

/** Run the bounded wait to its limit, one read interval at a time. */
async function outwait(t: TestContext): Promise<void> {
  for (let passed = 0; passed < 32_000; passed += 1_000) {
    t.mock.timers.tick(1_000);
    await settled();
  }
}

const team = () => Response.json(billing("team"));
const query = () => window.location.search;
const landed = "?settings=billing&checkout=success";

test("a delayed return stays open until Check again reads Team", async (t) => {
  const state = await land(t, "success");
  await outwait(t);
  screen.getByText("Still confirming your subscription");
  assert.equal(query(), landed);
  fireEvent.click(screen.getByTestId("check-subscription"));
  await settled();
  screen.getByText("Still confirming your subscription");
  assert.equal(query(), landed);
  assert.deepEqual(state.cleared, []);

  state.answer = team;
  fireEvent.click(screen.getByTestId("check-subscription"));
  await settled();
  screen.getByTestId("manage-billing");
  assert.equal(query(), "?settings=billing");
  assert.deepEqual(state.cleared, [workspace.id]);
});

test("a failed confirmation stays open until its retry reads Team", async (t) => {
  const state = await land(t, "success");
  state.answer = () => new Response(null, { status: 500 });
  t.mock.timers.tick(2_000);
  await settled();
  screen.getByText("Billing couldn’t load");
  assert.equal(query(), landed);
  assert.deepEqual(state.cleared, []);

  state.answer = team;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settled();
  screen.getByTestId("manage-billing");
  assert.equal(query(), "?settings=billing");
  assert.deepEqual(state.cleared, [workspace.id]);
});

test("a cancelled return ends at once", async (t) => {
  const state = await land(t, "cancelled");
  screen.getByTestId("upgrade-to-team");
  assert.equal(query(), "?settings=billing");
  assert.deepEqual(state.cleared, [workspace.id]);
});

test("a check that answers after the pane has gone changes no address", async (t) => {
  const late = Promise.withResolvers<Response>();
  const answers = { onRequest: () => late.promise };
  api.use(answers);
  t.after(() => api.eject(answers));
  const { useCheckoutConfirmation } =
    await import("../../../settings/panes/billing-confirmation");
  const calls: string[] = [];
  const { result, unmount } = renderHook(() =>
    useCheckoutConfirmation({
      workspaceId: workspace.id,
      landing: undefined,
      accept: () => void calls.push("accept"),
      clearLanding: () => void calls.push("clearLanding"),
    }),
  );
  const checking = result.current.check();
  unmount();
  late.resolve(team());
  await checking;
  assert.deepEqual(calls, []);
});

test("a reply that runs before the overdue limit does not count", async (t) => {
  const { readUntilTeam } =
    await import("../../../settings/panes/billing-watch");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  for (const late of [
    (reply: PromiseWithResolvers<Billing>) => reply.resolve(billing("team")),
    (reply: PromiseWithResolvers<Billing>) =>
      reply.reject(new Error("unavailable")),
  ]) {
    t.mock.timers.setTime(0);
    const reply = Promise.withResolvers<Billing>();
    const accepted: Billing[] = [];
    const wait = readUntilTeam(
      () => reply.promise,
      (value) => void accepted.push(value),
      () => true,
    );
    // The computer slept: the clock moved on, and no timer ran yet.
    t.mock.timers.setTime(30_001);
    late(reply);
    assert.equal(await wait, false);
    assert.deepEqual(accepted, []);
  }
});
