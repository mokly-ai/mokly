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

/** The first page of accounts, newest first, with a page after it. */
const users: OperatorUserPage = {
  items: [
    {
      id: riley,
      email: "riley@example.com",
      githubLogin: null,
      createdAt: "2026-09-15T12:00:00Z",
      lastActiveOn: "2026-09-15",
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
  assert.deepEqual(rows, [
    [
      "/admin/users/" + riley,
      "riley@example.com 0 workspaces · Joined 15 Sep 2026 Active: 15 Sep",
    ],
    [
      "/admin/users/" + sam,
      "sam@example.com samokafor · 1 workspace · Joined 2 Sep 2026 Active: Not recorded",
    ],
  ]);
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
      "northwind · 12 members · 1 project · Created 19 Aug 2026 Team",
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
