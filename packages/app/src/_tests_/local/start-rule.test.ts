import assert from "node:assert/strict";
import test from "node:test";

import type {
  LocalRepositories,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import {
  dashboardStart,
  localIndexStart,
  repositoryCheckout,
} from "../../local/start-rule";
import type { StartSession } from "../../local/start-rule";

function repository(folder: string, ids: string[]): LocalRepository {
  return {
    folder,
    name: folder.slice(1),
    configPath: "mokly.config.json",
    checkouts: ids.map((id) => ({
      id,
      folder: folder + "/" + id,
      branch: null,
      origin: null,
      host: { state: "stopped" },
    })),
  };
}

const none: LocalRepositories = { homeFolder: "/reader", repositories: [] };
const two: LocalRepositories = {
  homeFolder: "/reader",
  repositories: [
    repository("/site", ["a000000000000000", "a000000000000001"]),
    repository("/docs", ["b000000000000000"]),
  ],
};
const sessions: StartSession[] = [
  "loading",
  "signed-in",
  "signed-out",
  "error",
];

test("the desktop dashboard opens the last shown checkout before the session answers", () => {
  for (const session of sessions)
    assert.deepEqual(
      dashboardStart(two, "b000000000000000", session),
      { kind: "checkout", checkoutId: "b000000000000000" },
      session,
    );
});

test("the desktop dashboard waits for the session when no shown checkout remains", () => {
  assert.deepEqual(dashboardStart(two, "c000000000000000", "loading"), {
    kind: "wait",
  });
  assert.deepEqual(dashboardStart(two, undefined, "signed-in"), {
    kind: "cloud",
    projects: false,
  });
  assert.deepEqual(dashboardStart(none, undefined, "signed-in"), {
    kind: "cloud",
    projects: true,
  });
  for (const session of ["signed-out", "error"] as const) {
    assert.deepEqual(
      dashboardStart(two, undefined, session),
      { kind: "checkout", checkoutId: "a000000000000000" },
      session,
    );
    assert.deepEqual(
      dashboardStart(none, undefined, session),
      { kind: "first-run" },
      session,
    );
  }
});

test("the bare local address opens a checkout at once, and otherwise the first run or the dashboard", () => {
  assert.deepEqual(localIndexStart(two, "a000000000000001", "loading"), {
    kind: "checkout",
    checkoutId: "a000000000000001",
  });
  assert.deepEqual(localIndexStart(two, undefined, "loading"), {
    kind: "checkout",
    checkoutId: "a000000000000000",
  });
  assert.deepEqual(localIndexStart(none, undefined, "loading"), {
    kind: "wait",
  });
  assert.deepEqual(localIndexStart(none, undefined, "signed-in"), {
    kind: "dashboard",
  });
  for (const session of ["signed-out", "error"] as const)
    assert.deepEqual(
      localIndexStart(none, undefined, session),
      { kind: "first-run" },
      session,
    );
});

test("the start opens the first checkout of the first repository that lists one", () => {
  const unreadFirst: LocalRepositories = {
    homeFolder: "/reader",
    repositories: [
      repository("/moved", []),
      repository("/docs", ["b000000000000000"]),
    ],
  };
  const opened = { kind: "checkout", checkoutId: "b000000000000000" };
  for (const session of ["signed-out", "error"] as const) {
    assert.deepEqual(
      dashboardStart(unreadFirst, undefined, session),
      opened,
      session,
    );
    assert.deepEqual(
      localIndexStart(unreadFirst, undefined, session),
      opened,
      session,
    );
  }
});

test("saved repositories with no checkout start as no repository does", () => {
  const unread: LocalRepositories = {
    homeFolder: "/reader",
    repositories: [repository("/moved", []), repository("/gone", [])],
  };
  assert.deepEqual(dashboardStart(unread, undefined, "signed-in"), {
    kind: "cloud",
    projects: true,
  });
  assert.deepEqual(localIndexStart(unread, undefined, "signed-in"), {
    kind: "dashboard",
  });
  for (const session of ["signed-out", "error"] as const) {
    assert.deepEqual(
      dashboardStart(unread, undefined, session),
      { kind: "first-run" },
      session,
    );
    assert.deepEqual(
      localIndexStart(unread, undefined, session),
      { kind: "first-run" },
      session,
    );
  }
});

test("a repository opens its remembered checkout while it holds it, else its main worktree", () => {
  const [site] = two.repositories;
  assert.equal(
    repositoryCheckout(site, "a000000000000001"),
    "a000000000000001",
  );
  assert.equal(
    repositoryCheckout(site, "b000000000000000"),
    "a000000000000000",
  );
  assert.equal(
    repositoryCheckout(repository("/empty", []), undefined),
    undefined,
  );
});
