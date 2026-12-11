import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type { OperatorUserPage, OperatorWorkspacePage } from "../../api/types";
import { seen } from "../press-doubles";
import { answers, failures } from "../resource-doubles";

import { drawAt, links, refusal, texts } from "./render";
import { reader } from "./session-doubles";

const sam = "01994f10-0000-7000-8000-00000000b001";
const riley = "01994f10-0000-7000-8000-00000000b002";
const alex = "01994f10-0000-7000-8000-00000000b003";

/** Today's UTC day, as test data: Riley was active on it. */
const today = new Date().toISOString().slice(0, 10);

/** The first page of accounts, newest first, with a page after it. */
const users: OperatorUserPage = {
  items: [
    {
      id: riley,
      email: "riley@example.com",
      githubLogin: null,
      createdAt: "2026-09-15T12:00:00Z",
      lastActiveOn: today,
      workspaceCount: 0,
    },
    {
      id: sam,
      email: "sam@example.com",
      githubLogin: "samokafor",
      createdAt: "2026-09-02T12:00:00Z",
      lastActiveOn: null,
      workspaceCount: 1,
    },
    {
      id: alex,
      email: "alex@example.com",
      githubLogin: "alexrivera",
      createdAt: "2026-03-04T12:00:00Z",
      lastActiveOn: "2026-08-14",
      workspaceCount: 2,
    },
  ],
  nextCursor: "cursor-2",
};

const workspaces: OperatorWorkspacePage = {
  items: [
    {
      id: "01994f10-0000-7000-8000-00000000c001",
      name: "Northwind Labs",
      slug: "northwind",
      plan: "team",
      memberCount: 12,
      projectCount: 1,
      createdAt: "2026-08-19T12:00:00Z",
    },
  ],
  nextCursor: null,
};

async function screens() {
  const { OperatorUsersScreen } = await import("../../operator/users");
  const { OperatorWorkspacesScreen } =
    await import("../../operator/workspaces");
  return { OperatorUsersScreen, OperatorWorkspacesScreen };
}

function reset() {
  answers.clear();
  failures.clear();
  reader.operator = true;
}

test("each account row opens that account and says when it was last active, or Not recorded", async () => {
  reset();
  answers.set("users\n\n", users);
  const { OperatorUsersScreen } = await screens();
  const { html, buttons } = drawAt(
    "/admin/users",
    createElement(OperatorUsersScreen),
  );
  const rows = links(html).filter(([href]) => href.startsWith("/admin/users/"));
  // Each cell names its column; the mark draws the initials.
  assert.deepEqual(rows, [
    [
      "/admin/users/" + riley,
      "User RI riley@example.com Workspaces 0 Joined 15 Sep 2026 Last active Today",
    ],
    [
      "/admin/users/" + sam,
      "User SA sam@example.com samokafor Workspaces 1 Joined 2 Sep 2026 Last active Not recorded",
    ],
    [
      "/admin/users/" + alex,
      "User AL alex@example.com alexrivera Workspaces 2 Joined 4 Mar 2026 Last active 14 Aug",
    ],
  ]);
  // The exact day is the relative day's tooltip.
  assert.match(html, /<span title="14 Aug 2026">14 Aug<\/span>/);
  assert.deepEqual(
    buttons.map((button) => button.label),
    ["Next page"],
  );
  reset();
});

test("Next page reads the page after this one as a new history entry, and the last page has none", async () => {
  reset();
  answers.set("users\nsam\n", users);
  const { OperatorUsersScreen, OperatorWorkspacesScreen } = await screens();
  const pushed: string[] = [];
  const history = {
    state: null,
    pushState: (_state: unknown, _title: string, href: string) =>
      void pushed.push(href),
    replaceState: () => undefined,
  };
  const { buttons } = drawAt(
    "/admin/users?search=sam",
    createElement(OperatorUsersScreen),
  );
  const next = buttons.find((button) => button.label === "Next page");
  assert.ok(next?.onPress);
  const saved = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { history },
  });
  try {
    next.onPress();
  } finally {
    if (saved) Object.defineProperty(globalThis, "window", saved);
    else Reflect.deleteProperty(globalThis, "window");
  }
  assert.deepEqual(pushed, ["/admin/users?search=sam&cursor=cursor-2"]);
  assert.deepEqual(seen.pushed, []);

  answers.set("workspaces\n\n", workspaces);
  const last = drawAt(
    "/admin/workspaces",
    createElement(OperatorWorkspacesScreen),
  );
  assert.ok(texts(last.html).includes("Northwind Labs"));
  assert.ok(
    texts(last.html).includes(
      "Workspace N Northwind Labs northwind Plan Team Members 12 Projects 1 Created 19 Aug 2026",
    ),
  );
  assert.deepEqual(
    last.buttons.map((button) => button.label),
    [],
  );
  reset();
});

test("a search that matches nothing keeps the search and offers to clear it; an empty list says so", async () => {
  reset();
  answers.set("workspaces\norbit\n", { items: [], nextCursor: null });
  answers.set("workspaces\n\n", { items: [], nextCursor: null });
  const { OperatorWorkspacesScreen } = await screens();
  const unmatched = drawAt(
    "/admin/workspaces?search=orbit",
    createElement(OperatorWorkspacesScreen),
  );
  assert.ok(texts(unmatched.html).includes("No matching workspaces"));
  assert.match(unmatched.html, /value="orbit"/);
  assert.deepEqual(
    unmatched.buttons.map((button) => button.label),
    ["Clear search"],
  );

  // A blank search is no search.
  for (const address of ["/admin/workspaces", "/admin/workspaces?search=%20"]) {
    const none = drawAt(address, createElement(OperatorWorkspacesScreen));
    assert.ok(texts(none.html).includes("No workspaces yet."), address);
    assert.doesNotMatch(none.html, /No matching workspaces/, address);
  }
  reset();
});

test("a list waits with its field on the first read, and a failed read keeps the field and offers Try again", async () => {
  reset();
  const { OperatorUsersScreen } = await screens();
  const waiting = drawAt("/admin/users", createElement(OperatorUsersScreen));
  assert.match(waiting.html, /aria-busy="true"/);
  assert.ok(texts(waiting.html).includes("Loading users"));
  assert.match(waiting.html, /fo-wait-input/);

  failures.set("users\n", refusal("unavailable"));
  const failed = drawAt("/admin/users", createElement(OperatorUsersScreen));
  assert.ok(texts(failed.html).includes("Users couldn’t load"));
  assert.ok(texts(failed.html).includes("Search by email"));
  assert.doesNotMatch(failed.html, /fo-wait-input/);
  assert.deepEqual(
    failed.buttons.map((button) => button.label),
    ["Try again"],
  );

  failures.set("users\n", refusal("not-found"));
  const refused = drawAt("/admin/users", createElement(OperatorUsersScreen));
  assert.match(refused.html, /data-mkc-screen="recovery-not-found"/);
  reset();
});
