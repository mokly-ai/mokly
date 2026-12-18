import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import type { Workspace } from "../../../api/types";
import { writeLastCheckout } from "../../../navigation/last-opened";
import {
  checkoutId,
  localBridge,
  localSnapshot,
} from "../../local/local-fixture";
import { forget, seen } from "../../press-doubles";
import { project } from "../../viewer/stage-view-fixtures";
import { localPage, mountRoute } from "../local/local-page";
import type { SessionAnswer } from "../local/local-page";

const workspace: Workspace = {
  id: "workspace",
  name: "Workspace",
  slug: "workspace",
  role: "owner",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

/** `/dashboard` in the desktop app, with the bridge's repositories. */
async function dashboard(
  t: TestContext,
  repositories: "none" | "one",
  session: SessionAnswer,
  answers: Record<string, unknown> = {},
) {
  forget();
  const { bridge } = localBridge({
    repositories: async () =>
      repositories === "none"
        ? { homeFolder: "/reader", repositories: [] }
        : localSnapshot({ state: "stopped" }),
  });
  localPage(t, "/dashboard", bridge, session, answers);
  const { default: Route } = await import("../../../../app/dashboard");
  const view = await mountRoute(Route);
  t.after(() => view.unmount());
}

test("the desktop dashboard opens the last shown checkout while the session read runs", async (t) => {
  localStorage.clear();
  t.after(() => localStorage.clear());
  writeLastCheckout("/git/main", checkoutId);
  await dashboard(t, "one", "pending");
  assert.deepEqual(seen.replaced, ["/local/" + checkoutId]);
});

test("a signed-out desktop app starts at the main worktree, or at the first run with no repository", async (t) => {
  localStorage.clear();
  t.after(() => localStorage.clear());
  await t.test("with a repository", async (each) => {
    await dashboard(each, "one", "signed-out");
    assert.deepEqual(seen.replaced, ["/local/" + checkoutId]);
  });
  await t.test("with no repository", async (each) => {
    await dashboard(each, "none", "signed-out");
    assert.deepEqual(seen.replaced, ["/local"]);
  });
});

test("a signed-in desktop app with no repository resolves as a browser does, with Projects open", async (t) => {
  localStorage.clear();
  t.after(() => localStorage.clear());
  await dashboard(t, "none", "signed-in", {
    "/v1/workspaces": { items: [workspace] },
    "/v1/workspaces/{workspaceId}/projects": { items: [project] },
  });
  assert.deepEqual(seen.replaced, [
    "/workspace/private-project?panel=projects",
  ]);
});
