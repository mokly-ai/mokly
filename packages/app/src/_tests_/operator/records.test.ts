import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { answers } from "../resource-doubles";

import {
  samId,
  teamId,
  fieldnotesId,
  sam,
  team,
  screens,
  reset,
} from "./records-fixture";
import { drawAt, links, texts } from "./render";

test("a user shows its facts, Not recorded for no last-active date, and opens each workspace", async () => {
  reset();
  answers.set("operator-user\n" + samId, sam);
  const { OperatorUserScreen } = await screens();
  const { html } = drawAt(
    "/admin/users/" + samId,
    createElement(OperatorUserScreen, { userId: samId }),
  );
  const shown = texts(html);
  // The header names the account over its login, and the strip holds its
  // key facts.
  assert.ok(
    shown.includes(
      "SA sam@example.com samokafor Joined 2 Sep 2026 Last active Not recorded Active sessions 1 Workspaces 1 Project grants 1",
    ),
    shown,
  );
  assert.match(html, /<h1 class="fo-detail-name">sam@example.com<\/h1>/);
  assert.deepEqual(
    links(html).filter(([href]) => href.startsWith("/admin/workspaces/")),
    [
      [
        "/admin/workspaces/" + fieldnotesId,
        "Workspace F Fieldnotes fieldnotes Plan Free Role Owner",
      ],
      [
        "/admin/workspaces/" + teamId,
        "Workspace M Mokly Team / Mokly Cloud mokly-team Plan Team Role Reviewer",
      ],
    ],
  );

  answers.set("operator-user\n" + samId, {
    ...sam,
    githubLogin: null,
    lastActiveOn: "2026-09-15",
    workspaces: [],
    grants: [],
  });
  const fresh = texts(
    drawAt(
      "/admin/users/" + samId,
      createElement(OperatorUserScreen, { userId: samId }),
    ).html,
  );
  assert.ok(
    fresh.includes(
      "SA sam@example.com Joined 2 Sep 2026 Last active 15 Sep 2026",
    ),
    fresh,
  );
  assert.ok(fresh.includes("Workspaces No workspaces yet."));
  assert.ok(fresh.includes("Project grants No project grants."));
  reset();
});

test("a workspace shows its subscription, seats and Stripe customer, and its records without their content", async () => {
  reset();
  answers.set("operator-workspace\n" + teamId, team);
  const { OperatorWorkspaceScreen } = await screens();
  const { html } = drawAt(
    "/admin/workspaces/" + teamId,
    createElement(OperatorWorkspaceScreen, { workspaceId: teamId }),
  );
  const shown = texts(html);
  for (const fact of [
    "M Mokly Team mokly-team Team Active, renews 15 Oct Stripe Dashboard",
    "Members 1 Projects 1 Editor seats 4 in use Collaborator seats 1 in use Created 2 Mar 2026",
    "Account mokly-ai Kind Organization · Suspended",
    "Project Mokly Cloud Repository mokly-ai/mokly-cloud Visibility Private Last publication 15 Sep, 12:00",
    "Reference #42 Commit 72d6047 Result Timed out Time 15 Sep, 16:30",
    "State Uploading Time 15 Sep, 16:04",
  ])
    assert.ok(shown.includes(fact), fact + " in " + shown);
  assert.deepEqual(
    links(html).filter(([, text]) => text === "Stripe Dashboard"),
    [["https://dashboard.stripe.com/customers/cus_team", "Stripe Dashboard"]],
  );
  assert.deepEqual(
    links(html).filter(([href]) => href.startsWith("/admin/users/")),
    [["/admin/users/" + samId, "Member SA sam@example.com Role Admin"]],
  );

  answers.set("operator-workspace\n" + teamId, {
    ...team,
    plan: "free",
    stripeCustomerId: null,
    subscription: null,
    githubAccounts: [],
    projects: [],
    builds: [],
    publications: [],
  });
  const fresh = drawAt(
    "/admin/workspaces/" + teamId,
    createElement(OperatorWorkspaceScreen, { workspaceId: teamId }),
  );
  const freshText = texts(fresh.html);
  assert.ok(
    freshText.includes(
      "M Mokly Team mokly-team Free Members 1 Projects 0 Created 2 Mar 2026",
    ),
    freshText,
  );
  assert.doesNotMatch(freshText, /Subscription|Stripe Dashboard|seats/);
  for (const none of [
    "No GitHub accounts yet.",
    "No projects yet.",
    "No builds yet.",
    "No publications yet.",
  ])
    assert.ok(freshText.includes(none), none);
  reset();
});
