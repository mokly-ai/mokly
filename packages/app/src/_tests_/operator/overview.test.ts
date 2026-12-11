import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type { OperatorOverview } from "../../api/types";
import { answers, failures } from "../resource-doubles";

import { drawAt, links, refusal, texts } from "./render";
import { reader } from "./session-doubles";

/** The overview the operator reads, counted at the read, with two days. */
const overview: OperatorOverview = {
  people: {
    users: 1284,
    signUps7Days: 37,
    signUps30Days: 142,
    active30Days: 611,
    active90Days: 903,
  },
  workspaces: {
    plans: [
      { plan: "free", workspaces: 402 },
      { plan: "team", workspaces: 58 },
    ],
    projects: 731,
    publications: 18204,
  },
  builds: {
    published: 3912,
    failed: 287,
    timedOut: 14,
    cancelled: 96,
    superseded: 641,
  },
  billing: {
    subscriptions: 58,
    editorSeats: 214,
    collaboratorSeats: 97,
    storedBytes: 412_600_000_000,
  },
  history: [
    {
      day: "2026-09-15",
      users: 1284,
      signUps: 6,
      builds: 151,
      active30Days: 611,
      workspaces: 460,
      projects: 731,
      publications: 18204,
      storedBytes: 412_600_000_000,
    },
    {
      day: "2026-09-14",
      users: 1278,
      signUps: 9,
      builds: 174,
      active30Days: 607,
      workspaces: 459,
      projects: 729,
      publications: 18071,
      storedBytes: 411_000_000_000,
    },
  ],
};

async function screens() {
  const { OperatorOverviewScreen } = await import("../../operator/overview");
  const { OperatorUsersScreen } = await import("../../operator/users");
  const { OperatorUserScreen } = await import("../../operator/user");
  const { OperatorWorkspacesScreen } =
    await import("../../operator/workspaces");
  const { OperatorWorkspaceScreen } = await import("../../operator/workspace");
  return {
    OperatorOverviewScreen,
    OperatorUsersScreen,
    OperatorUserScreen,
    OperatorWorkspacesScreen,
    OperatorWorkspaceScreen,
  };
}

function reset() {
  answers.clear();
  failures.clear();
  reader.operator = true;
}

test("a signed-in reader who is not an operator sees the app's not-found screen on every operator address", async () => {
  reset();
  reader.operator = false;
  const drawn = await screens();
  const pages = [
    ["/admin", createElement(drawn.OperatorOverviewScreen)],
    ["/admin/users", createElement(drawn.OperatorUsersScreen)],
    [
      "/admin/users/u",
      createElement(drawn.OperatorUserScreen, { userId: "u" }),
    ],
    ["/admin/workspaces", createElement(drawn.OperatorWorkspacesScreen)],
    [
      "/admin/workspaces/w",
      createElement(drawn.OperatorWorkspaceScreen, { workspaceId: "w" }),
    ],
  ] as const;
  for (const [address, screen] of pages) {
    const { html, buttons } = drawAt(address, screen);
    assert.match(html, /data-mkc-screen="recovery-not-found"/, address);
    assert.doesNotMatch(html, /Operator/, address);
    assert.deepEqual(
      buttons.map((button) => button.label),
      ["Open dashboard"],
      address,
    );
  }
  reset();
});

test("an overview that the API refuses as not-found draws the app's not-found screen", async () => {
  reset();
  failures.set("operator-overview", refusal("not-found"));
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  assert.match(html, /data-mkc-screen="recovery-not-found"/);
  reset();
});

test("the overview lists the totals, links revenue to Stripe and tables each stored day", async () => {
  reset();
  answers.set("operator-overview", overview);
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  const shown = texts(html);
  for (const fact of [
    "Users 1,284",
    "Sign-ups, 7 days 37",
    "Active, 90 days 903",
    "Free 402",
    "Team 58",
    "Publications 18,204",
    "Timed out 14",
    "Collaborator seats 97",
    "Storage 412.6 GB",
  ])
    assert.ok(shown.includes(fact), fact);
  assert.deepEqual(
    links(html).filter(([, text]) => text === "Stripe Dashboard"),
    [["https://dashboard.stripe.com/", "Stripe Dashboard"]],
  );
  // A phone keeps the day and the three columns that change daily.
  assert.ok(shown.includes("15 Sep 1,284 6 151"), shown);
  assert.ok(shown.includes("14 Sep 1,278 9 174"), shown);
  assert.doesNotMatch(shown, /No daily counts yet/);
  // The phone's overview is also the index of the two lists.
  assert.deepEqual(
    links(html).filter(([href]) => /^\/admin\/(users|workspaces)$/.test(href)),
    [
      ["/admin/users", "Users"],
      ["/admin/workspaces", "Workspaces"],
    ],
  );
  reset();
});

test("an overview before the first daily count says so in place of the history", async () => {
  reset();
  answers.set("operator-overview", { ...overview, history: [] });
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  assert.ok(texts(html).includes("Daily history No daily counts yet."));
  reset();
});

test("the overview waits in its own layout, and a failed read offers Try again with its reference", async () => {
  reset();
  const { OperatorOverviewScreen } = await screens();
  const waiting = drawAt("/admin", createElement(OperatorOverviewScreen));
  assert.match(waiting.html, /aria-busy="true"/);
  assert.ok(texts(waiting.html).includes("Loading the overview"));
  assert.ok(texts(waiting.html).includes("Billing and storage"));

  failures.set("operator-overview", refusal("unavailable"));
  const failed = drawAt("/admin", createElement(OperatorOverviewScreen));
  assert.ok(texts(failed.html).includes("Overview couldn’t load"));
  assert.match(failed.html, /req_operator_unavailable/);
  assert.deepEqual(
    failed.buttons.map((button) => button.label),
    ["Try again"],
  );
  // The overview's bar leads back to Mokly; it has no Close.
  assert.deepEqual(
    links(failed.html).filter(([, text]) => text === "Back to Mokly"),
    [["/dashboard", "Back to Mokly"]],
  );
  reset();
});
