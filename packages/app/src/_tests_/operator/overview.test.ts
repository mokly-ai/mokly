import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { answers, failures } from "../resource-doubles";

import { overview } from "./overview-fixture";
import { drawAt, links, refusal, texts } from "./render";
import { reader } from "./session-doubles";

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

test("the tiles give each total, its change since the stored day 7 or 30 days before, and its related total", async () => {
  reset();
  answers.set("operator-overview", overview);
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  const shown = texts(html);
  for (const tile of [
    "Users 1,284 +37 in 7 days 142 sign-ups in 30 days",
    "30-day active users 611 +31 in 30 days 903 active in 90 days",
    "Workspaces 460 −10 in 30 days 402 Free · 58 Team",
    "Storage 412.6 GB +12.6 GB in 30 days 18,204 publications · 731 projects",
  ])
    assert.ok(shown.includes(tile), tile + " in " + shown);
  assert.ok(shown.includes("Overview Last daily count 15 Sep 2026"), shown);

  // A missing earlier day gives no change, never an estimate.
  answers.set("operator-overview", {
    ...overview,
    history: overview.history.filter((stored) => stored.day !== "2026-09-08"),
  });
  const gap = texts(
    drawAt("/admin", createElement(OperatorOverviewScreen)).html,
  );
  assert.ok(gap.includes("Users 1,284 142 sign-ups in 30 days"), gap);
  assert.ok(gap.includes("30-day active users 611 +31 in 30 days"), gap);
  reset();
});

test("the trends name their span and newest day, and each chart has a text summary", async () => {
  reset();
  answers.set("operator-overview", overview);
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  const shown = texts(html);
  assert.ok(shown.includes("Sign-ups per day Last 90 days 6 on 15 Sep"), shown);
  assert.ok(shown.includes("30-day active users Last 90 days 611 on 15 Sep"));
  const summaries = [...html.matchAll(/role="img" aria-label="([^"]*)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(summaries, [
    "Sign-ups per day, 16 Aug to 15 Sep 2026: up to 9 a day, 6 on 15 Sep.",
    "30-day active users, 16 Aug to 15 Sep 2026: 580 on 16 Aug, rising to 611 on 15 Sep.",
  ]);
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

test("an overview before the first daily count draws its totals alone and says so in each history card", async () => {
  reset();
  answers.set("operator-overview", { ...overview, history: [] });
  const { OperatorOverviewScreen } = await screens();
  const { html } = drawAt("/admin", createElement(OperatorOverviewScreen));
  const shown = texts(html);
  assert.ok(shown.includes("Users 1,284 142 sign-ups in 30 days"), shown);
  assert.doesNotMatch(shown, /Last daily count| in 7 days/);
  assert.doesNotMatch(html, /fo-sparkline/);
  for (const card of [
    "Sign-ups per day Last 90 days No daily counts yet.",
    "30-day active users Last 90 days No daily counts yet.",
    "Daily history Last 14 days No daily counts yet.",
  ])
    assert.ok(shown.includes(card), card);
  reset();
});

test("the overview waits in its own layout, and a failed read offers Try again with its reference", async () => {
  reset();
  const { OperatorOverviewScreen } = await screens();
  const waiting = drawAt("/admin", createElement(OperatorOverviewScreen));
  assert.match(waiting.html, /aria-busy="true"/);
  const waits = texts(waiting.html);
  assert.ok(waits.includes("Loading the overview"));
  for (const label of ["Storage", "Builds Last 30 days", "Billing"])
    assert.ok(waits.includes(label), label);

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
