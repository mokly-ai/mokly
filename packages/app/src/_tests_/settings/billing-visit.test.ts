import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import type { Role, Workspace } from "../../api/types";
import type { Resource } from "../../data/use-resource";
import { settingsPath, workspaceNewProjectPath } from "../../navigation/paths";
import type { BillingRecords } from "../../settings/billing-visit";
import type { SettingsScope } from "../../settings/scope";

/**
 * Which saved page one visit of the Billing route has, for each kind of visit
 * and each reader. The bar's way back, a Checkout that starts on the route, the
 * automatic return and the wide hand-over all take this one answer.
 */

const pressDoubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context),
});

const acme = "01994f10-0000-7000-8000-000000000201";
const globex = "01994f10-0000-7000-8000-000000000202";
const entry = "Vw3kx9PaQ1";
const route = settingsPath({ pane: "billing", workspaceSlug: "acme" });

/** The page beneath Billing, whose address gave no title. */
const untitled = { page: workspaceNewProjectPath("acme"), dialog: "" };
/** The private project's page where a Checkout started. */
const site = { page: "/acme/private-site", dialog: "", title: "Private site" };

/** Both records of one account, for `workspaceId`. */
function records(workspaceId: string): BillingRecords {
  const expiresAt = 1;
  return {
    opening: { ...untitled, workspaceId, entry, expiresAt },
    checkout: { workspaceId, openedOver: site, expiresAt },
  };
}

function scopeOf(role: Role): Resource<SettingsScope> {
  const workspace: Workspace = {
    id: acme,
    name: "Acme",
    slug: "acme",
    role,
    plan: "free",
    githubInstallationState: "absent",
    version: 1,
  };
  return { status: "ready", value: { workspaces: [workspace], workspace } };
}

/** The page of a visit on the dialog's entry, and that of a landing. */
async function pages(held: BillingRecords, scope: Resource<SettingsScope>) {
  const { visitPage } = await import("../../settings/billing-visit");
  const at = { entry, pathname: route, route };
  return {
    visit: visitPage(held, undefined, scope, at)?.page,
    landing: visitPage(held, "success", scope, at)?.page,
  };
}

test("a landing has its Checkout's page, and another visit the page that the dialog handed over, titled or not", async () => {
  for (const role of ["owner", "admin"] as const)
    assert.deepEqual(await pages(records(acme), scopeOf(role)), {
      visit: untitled.page,
      landing: site.page,
    });
});

test("a saved page serves no reader without Billing access in its workspace", async () => {
  const none = { visit: undefined, landing: undefined };
  const failed = { status: "error" } as Resource<SettingsScope>;
  const cases: [string, BillingRecords, Resource<SettingsScope>][] = [
    ["the scope is read", records(acme), { status: "loading" }],
    ["the scope read failed", records(acme), failed],
    [
      "the reader left the workspace",
      records(acme),
      { status: "ready", value: { workspaces: [] } },
    ],
    ["the reader became a member", records(acme), scopeOf("member")],
    ["another workspace's records", records(globex), scopeOf("owner")],
  ];
  for (const [name, held, scope] of cases)
    assert.deepEqual(await pages(held, scope), none, name);
});
