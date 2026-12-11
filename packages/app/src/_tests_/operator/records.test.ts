import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type {
  OperatorUserDetail,
  OperatorWorkspaceDetail,
} from "../../api/types";
import { seen } from "../press-doubles";
import { answers, failures } from "../resource-doubles";

import { drawAt, links, refusal, texts } from "./render";
import { reader } from "./session-doubles";

const samId = "01994f10-0000-7000-8000-00000000d001";
const teamId = "01994f10-0000-7000-8000-00000000d002";
const fieldnotesId = "01994f10-0000-7000-8000-00000000d003";

const sam: OperatorUserDetail = {
  id: samId,
  email: "sam@example.com",
  githubLogin: "samokafor",
  createdAt: "2026-09-02T12:00:00Z",
  lastActiveOn: null,
  activeSessions: 1,
  workspaces: [
    {
      workspace: {
        id: fieldnotesId,
        name: "Fieldnotes",
        slug: "fieldnotes",
        plan: "free",
      },
      role: "owner",
    },
  ],
  grants: [
    {
      id: "01994f10-0000-7000-8000-00000000d004",
      projectId: "01994f10-0000-7000-8000-00000000d005",
      projectName: "Mokly Cloud",
      workspace: {
        id: teamId,
        name: "Mokly Team",
        slug: "mokly-team",
        plan: "team",
      },
      role: "reviewer",
    },
  ],
};

const team: OperatorWorkspaceDetail = {
  id: teamId,
  name: "Mokly Team",
  slug: "mokly-team",
  plan: "team",
  createdAt: "2026-03-02T12:00:00Z",
  stripeCustomerId: "cus_team",
  subscription: {
    status: "active",
    trialEnd: null,
    currentPeriodEnd: "2026-10-15T12:00:00Z",
    cancelAtPeriodEnd: false,
    paymentFailedAt: null,
  },
  editorSeats: 4,
  collaboratorSeats: 1,
  members: [{ userId: samId, email: "sam@example.com", role: "admin" }],
  githubAccounts: [
    {
      id: "01994f10-0000-7000-8000-00000000d006",
      account: "mokly-ai",
      accountKind: "organization",
      state: "suspended",
    },
  ],
  projects: [
    {
      id: "01994f10-0000-7000-8000-00000000d007",
      name: "Mokly Cloud",
      repository: "mokly-ai/mokly-cloud",
      visibility: "private",
      lastPublishedAt: "2026-09-15T12:00:00Z",
    },
  ],
  builds: [
    {
      id: "01994f10-0000-7000-8000-00000000d008",
      projectId: "01994f10-0000-7000-8000-00000000d007",
      branch: "main",
      pullRequest: 42,
      headSha: "72d6047a0000000000000000000000000000beef",
      state: "timed-out",
      createdAt: "2026-09-15T16:30:00Z",
    },
  ],
  publications: [
    {
      id: "01994f10-0000-7000-8000-00000000d009",
      projectId: "01994f10-0000-7000-8000-00000000d007",
      branch: null,
      pullRequest: null,
      headSha: null,
      state: "uploading",
      createdAt: "2026-09-15T16:04:00Z",
    },
  ],
};

async function screens() {
  const { OperatorUserScreen } = await import("../../operator/user");
  const { OperatorWorkspaceScreen } = await import("../../operator/workspace");
  return { OperatorUserScreen, OperatorWorkspaceScreen };
}

function reset() {
  answers.clear();
  failures.clear();
  reader.operator = true;
}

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

test("an unknown, deleted or malformed record says it is unavailable and leads back to its list", async () => {
  reset();
  const { OperatorUserScreen, OperatorWorkspaceScreen } = await screens();
  for (const reason of ["not-found", "validation-failed"] as const) {
    failures.set("operator-user\n", refusal(reason));
    failures.set("operator-workspace\n", refusal(reason));
    const user = drawAt(
      "/admin/users/x",
      createElement(OperatorUserScreen, { userId: "x" }),
    );
    assert.ok(texts(user.html).includes("This user is unavailable"), reason);
    assert.match(user.html, new RegExp("req_operator_" + reason));
    const back = user.buttons.find(
      (button) => button.label === "Back to users",
    );
    seen.pushed.length = 0;
    back?.onPress?.();
    assert.deepEqual(seen.pushed, ["/admin/users"], reason);

    const workspace = drawAt(
      "/admin/workspaces/x",
      createElement(OperatorWorkspaceScreen, { workspaceId: "x" }),
    );
    assert.ok(
      texts(workspace.html).includes("This workspace is unavailable"),
      reason,
    );
    const toList = workspace.buttons.find(
      (button) => button.label === "Back to workspaces",
    );
    seen.pushed.length = 0;
    toList?.onPress?.();
    assert.deepEqual(seen.pushed, ["/admin/workspaces"], reason);
  }

  failures.set("operator-user\n", refusal("unavailable"));
  const failed = drawAt(
    "/admin/users/x",
    createElement(OperatorUserScreen, { userId: "x" }),
  );
  assert.ok(texts(failed.html).includes("This user couldn’t load"));
  assert.deepEqual(
    failed.buttons.map((button) => button.label),
    ["Try again"],
  );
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

test("a record waits in its own layout with every section's heading", async () => {
  reset();
  const { OperatorUserScreen, OperatorWorkspaceScreen } = await screens();
  const user = texts(
    drawAt("/admin/users/x", createElement(OperatorUserScreen, { userId: "x" }))
      .html,
  );
  assert.ok(user.includes("Loading this user"));
  assert.ok(user.includes("Workspaces"));
  assert.ok(user.includes("Project grants"));
  const workspace = drawAt(
    "/admin/workspaces/x",
    createElement(OperatorWorkspaceScreen, { workspaceId: "x" }),
  ).html;
  assert.match(workspace, /aria-busy="true"/);
  assert.ok(texts(workspace).includes("Loading this workspace"));
  assert.ok(texts(workspace).includes("Recent publications"));
  reset();
});
