import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../../api/errors";
import { emptyAgentPool } from "../../agent-pool-fixture";

import { fact, pane, subscription, team } from "./billing-render";

/**
 * What the Billing pane draws for each answer of the billing read: the
 * branches the pane chooses between, rendered in Node with the read answered.
 * The amounts and dates are the read's own, so the pane writes them back.
 */

test("an owner on Team reads both seat kinds and their monthly total", async () => {
  const { html, testIDs } = await pane(team());
  assert.ok(html.includes(fact("Editors", "2 in use · $20 each a month")));
  assert.ok(html.includes(fact("Collaborators", "1 in use · $5 each a month")));
  assert.ok(html.includes(fact("Monthly total", "$45")));
  assert.ok(!html.includes("An owner manages billing."));
  assert.deepEqual(testIDs, ["manage-billing", "save-limit"]);
});

test("an admin reads the same facts with a sentence where the owner's control is", async () => {
  const { html, testIDs } = await pane(team({ manageable: false }));
  assert.ok(html.includes(fact("Plan", "Team")));
  assert.ok(html.includes(fact("Editors", "2 in use · $20 each a month")));
  assert.ok(html.includes("An owner manages billing."));
  assert.deepEqual(testIDs, []);
});

test("a failed payment an admin reads names itself and offers no control", async () => {
  const { html, testIDs } = await pane(
    team({
      manageable: false,
      subscription: subscription({ status: "past_due" }),
    }),
  );
  assert.ok(html.includes("Payment failed"));
  assert.ok(html.includes("An owner manages billing."));
  assert.deepEqual(testIDs, []);
});

test("the trial, the cancellation and the failed payment each name themselves", async () => {
  const trial = await pane(
    team({
      subscription: subscription({
        status: "trialing",
        trialEnd: "2030-09-29T12:00:00Z",
      }),
    }),
  );
  assert.ok(
    trial.html.includes(fact("Plan", "Team until 29 Sep, then billed monthly")),
  );
  assert.ok(!trial.html.includes("Renews"));

  const ending = await pane(
    team({ subscription: subscription({ endsAt: "2030-11-02T12:00:00Z" }) }),
  );
  assert.ok(ending.html.includes(fact("Plan", "Team ends 2 Nov")));

  // A failed invoice replaces Manage billing with the one thing to do.
  const failed = await pane(
    team({
      subscription: subscription({ paymentFailedAt: "2030-10-01T00:00:00Z" }),
    }),
  );
  assert.ok(failed.html.includes("Payment failed"));
  assert.deepEqual(failed.testIDs, ["update-payment-method", "save-limit"]);
});

test("a reply of the previous API, with no agent pool, keeps the plan and Manage billing", async () => {
  const { agentPool: _pool, ...previous } = team();
  const { html, testIDs } = await pane(previous);
  assert.ok(html.includes(fact("Plan", "Team")));
  assert.ok(html.includes(fact("Monthly total", "$45")));
  assert.ok(!html.includes("Session minutes"));
  assert.deepEqual(testIDs, ["manage-billing"]);
});

test("a deployment with no billing configured says so where its facts would be", async () => {
  const { html, testIDs } = await pane(
    new ApiError({
      code: "failed-precondition",
      reason: "operation-unavailable",
      message: "Billing is not configured.",
      requestId: "01994f10-0000-7000-8000-0000000000cc",
      status: 400,
    }),
  );
  assert.ok(html.includes("Billing opens soon."));
  assert.ok(!html.includes("Billing couldn’t load"));
  assert.deepEqual(testIDs, []);
});

test("an unverified price offers Team without an amount and links the plans", async () => {
  const { html, testIDs } = await pane({
    plan: "free",
    seats: [
      { kind: "editor", inUse: 1, unitAmountCents: null },
      { kind: "collaborator", inUse: 0, unitAmountCents: null },
    ],
    subscription: null,
    agentPool: emptyAgentPool("free", 1),
    manageable: true,
    checkoutAvailable: false,
  });
  assert.ok(html.includes("Free for open-source catalogues"));
  assert.deepEqual(testIDs, ["upgrade-to-team"]);
  assert.match(
    html,
    /<a [^>]*href="[^"]*\/pricing"[^>]*><span>Pricing<\/span>/,
  );
  assert.ok(!html.includes("a month"));
  assert.ok(!html.includes("Team starts with a 7-day trial."));
});
