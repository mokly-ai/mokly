import assert from "node:assert/strict";
import { test } from "node:test";

import { settingsPath } from "../../navigation/paths";
import {
  addressedSection,
  carrySettings,
  onSettingsRoute,
  pageBeneath,
  paneQuery,
  paneRoute,
  queryWithoutSettings,
} from "../../settings/routes";

test("a pane whose scope lacks a slug that it needs has no address yet", () => {
  // A workspace's panes need its slug, and a project's need both slugs.
  for (const pane of [
    "workspace",
    "github",
    "members",
    "workspace-agents",
    "billing",
  ] as const)
    assert.equal(paneRoute(pane, { projectSlug: "website" }), undefined, pane);
  for (const pane of ["project", "project-keys", "access", "danger"] as const) {
    assert.equal(paneRoute(pane, { workspaceSlug: "acme" }), undefined, pane);
    assert.equal(paneRoute(pane, { projectSlug: "website" }), undefined, pane);
  }
  // The index and the reader's own panes need no slug.
  for (const pane of [
    "sections",
    "account",
    "personal-keys",
    "signed-in-apps",
    "agents",
  ] as const)
    assert.equal(paneRoute(pane, {}), settingsPath({ pane }), pane);
});

test("each durable route is a settings address, and a page with settings in its path is not", () => {
  const scope = { workspaceSlug: "acme", projectSlug: "web" };
  for (const pane of ["sections", "account", "billing", "project"] as const) {
    const route = paneRoute(pane, scope)!;
    assert.ok(onSettingsRoute(route), route);
    assert.ok(onSettingsRoute(`${route}/`), route);
  }
  for (const page of [
    "/dashboard",
    "/acme/web",
    "/acme/web/branches/settings",
    "/acme/settings",
  ])
    assert.ok(!onSettingsRoute(page), page);
});

test("an open dialog goes along to the address a page hands the reader on to", () => {
  assert.equal(
    carrySettings("/install?workspaceId=w", "?settings=github"),
    "/install?workspaceId=w&settings=github",
  );
  assert.equal(
    carrySettings(
      "/install?workspaceId=w",
      "settings=project&settingsProject=p",
    ),
    "/install?workspaceId=w&settings=project&settingsProject=p",
  );
  assert.equal(carrySettings("/install", "?settings="), "/install?settings=");
  // The dialog's keys travel byte for byte.
  assert.equal(
    carrySettings("/install", "?settings=git%68ub"),
    "/install?settings=git%68ub",
  );
});

test("only the dialog goes along, and the address's own keys win", () => {
  assert.equal(
    carrySettings(
      "/install?workspaceId=w",
      "?installationId=4&settings=github",
    ),
    "/install?workspaceId=w&settings=github",
  );
  assert.equal(
    carrySettings("/install?settings=members", "?settings=github"),
    "/install?settings=members",
  );
  assert.equal(
    carrySettings("/install?workspaceId=w", ""),
    "/install?workspaceId=w",
  );
  assert.equal(carrySettings("/install", "?installationId=4"), "/install");
});

test("Billing's address opens at the agent pool, and the key leaves with the pane", () => {
  const search = "?branch=main";
  const billing = paneQuery("/acme/website", "billing", search, "pool");
  assert.equal(
    billing,
    "/acme/website?branch=main&settings=billing&settingsSection=pool",
  );
  assert.equal(addressedSection(billing.slice(billing.indexOf("?"))), "pool");
  // Another pane drops the key, and the page beneath keeps none of it.
  const after = billing.slice(billing.indexOf("?"));
  assert.equal(
    paneQuery("/acme/website", "members", after),
    "/acme/website?branch=main&settings=members",
  );
  assert.equal(
    pageBeneath("/acme/website", after),
    "/acme/website?branch=main",
  );
  // The route form keeps the key below the breakpoint.
  assert.equal(queryWithoutSettings(after), "branch=main&settingsSection=pool");
  assert.equal(addressedSection("?settingsSection=other"), undefined);
});

test("the route form hands Billing's section on to the dialog with no section of its own", () => {
  // The durable Billing route carries the key in its query and names no
  // section when it hands the reader on to the dialog over the page. The
  // carried pairs keep their place, and the pane's key comes after them.
  assert.equal(
    paneQuery("/acme/website", "billing", "?branch=main&settingsSection=pool"),
    "/acme/website?branch=main&settingsSection=pool&settings=billing",
  );
});
