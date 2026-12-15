/**
 * The API key panes and the signed-in apps pane of the settings dialog: what
 * each row says, what a member reads, and which levels the create forms offer
 * within the scopes that each kind of key may hold.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  logins,
  personalKeys,
  personalKeyScopes,
  projectKeyAreas,
  projectKeys,
  projectKeyScopes,
} from "../fixtures/api-keys";
import { workspace } from "../fixtures/product";
import type { Area, Scope } from "../fixtures/scopes";
import { accessLines, areas, levelChoices } from "../fixtures/scopes";

import type { Viewport } from "./catalogue-paths";
import { label } from "./design-site-test-helpers";
import { actions, drawnPage } from "./drawn-page";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** The row menu's trigger, which only a reader who manages the keys draws. */
const menuTrigger = 'data-testid="firna-responsive-menu-trigger"';

/** How many registered badges one drawn page holds. */
function badges(html: string): number {
  return html.split('data-testid="firna-badge-').length - 1;
}

/** The one area that holds a scope, or a failure naming the scope. */
function areaOf(scope: Scope, within: readonly Area[] = areas): Area {
  const found = within.find(
    (area) => area.read === scope || area.write === scope,
  );
  assert.ok(found, "no area holds " + scope);
  return found;
}

test("each key row says what the key may do, how long and when it was last used", () => {
  for (const viewport of viewports)
    for (const [pane, keys, within] of [
      ["project-keys", projectKeys, projectKeyAreas],
      ["personal-keys", personalKeys, areas],
    ] as const) {
      const where = pane + " " + viewport;
      const text = label(drawnPage("product/settings/" + pane, viewport).main);
      for (const apiKey of keys)
        for (const part of [
          apiKey.name,
          apiKey.prefix,
          accessLines(apiKey.scopes, within).join(" · "),
          apiKey.ends + " · " + apiKey.used,
        ])
          assert.ok(text.includes(part), where + " shows " + part);
    }
  // A personal key limited to one project says so; the others reach all.
  const limited = label(drawnPage("product/settings/personal-keys").main);
  assert.ok(limited.includes(personalKeys[1].project + " only"));
});

test("a member reads the project's keys with no control", () => {
  for (const viewport of viewports) {
    const admin = drawnPage("product/settings/project-keys", viewport);
    const member = drawnPage("product/settings/project-keys/member", viewport);
    const creates = (page: typeof admin) =>
      actions(page).filter(([, name]) => name === "Create key").length;
    assert.equal(creates(admin), 1, viewport);
    assert.equal(creates(member), 0, viewport);
    // A project with no key offers its admin the first key, and a member
    // reads who makes one instead.
    const adminEmpty = drawnPage(
      "product/settings/project-keys/empty",
      viewport,
    );
    const memberEmpty = drawnPage(
      "product/settings/project-keys/member/empty",
      viewport,
    );
    assert.equal(creates(adminEmpty), 1, viewport);
    assert.equal(creates(memberEmpty), 0, viewport);
    assert.ok(admin.html.includes(menuTrigger), viewport);
    assert.ok(!member.html.includes(menuTrigger), viewport);
    for (const apiKey of projectKeys)
      assert.ok(label(member.main).includes(apiKey.name), viewport);
  }
});

test("the create forms offer each area's levels within what the key may hold", () => {
  // A key never makes keys, so a personal key reads API keys at most.
  assert.deepEqual(levelChoices(areaOf("keys:write"), personalKeyScopes), [
    "none",
    "read",
  ]);
  // A project key reads its own project, and publishes without reading
  // publications, as the key that CI needs.
  assert.deepEqual(
    projectKeyAreas.map((area) => area.label),
    ["Project", "Publications", "Builds"],
  );
  assert.deepEqual(
    levelChoices(areaOf("projects:read", projectKeyAreas), projectKeyScopes),
    ["none", "read"],
  );
  assert.deepEqual(levelChoices(areaOf("publish"), projectKeyScopes), [
    "none",
    "read",
    "write",
    "both",
  ]);
  // Every other area offers a change only together with reading it.
  for (const area of areas)
    if (area.write !== "publish")
      assert.ok(
        !levelChoices(area, personalKeyScopes).includes("write"),
        area.label,
      );
});

test("each signed-in app names its client, its device label, its access and its last use, with Revoke behind its menu", () => {
  for (const viewport of viewports) {
    const page = drawnPage("product/settings/signed-in-apps", viewport);
    const text = label(page.main);
    for (const login of logins) {
      for (const part of [
        login.client,
        login.device,
        accessLines(login.scopes).join(" · "),
        login.used,
      ])
        assert.ok(text.includes(part), viewport + " shows " + part);
      const name = "Actions for " + login.client + " on " + login.device;
      assert.ok(page.html.includes('aria-label="' + name + '"'), name);
    }
  }
});

test("a personal key's projects are a multi-select that an empty field leaves at every project", () => {
  const site = workspace.projects[1].name;
  for (const viewport of viewports) {
    const open = drawnPage("product/settings/personal-keys/create", viewport);
    const limited = drawnPage(
      "product/settings/personal-keys/create/projects",
      viewport,
    );
    for (const page of [open, limited]) {
      assert.ok(page.html.includes('data-testid="firna-multi-select"'));
      assert.ok(label(page.main).includes("Leave empty for all projects."));
    }
    // A chosen project is a chip with its own remove control.
    const chip = 'aria-label="Remove ' + site + '"';
    assert.ok(!open.html.includes(chip), viewport);
    assert.ok(limited.html.includes(chip), viewport);
  }
});

test("the desktop app marks its own sign-in, and revoking it warns that this app signs out", () => {
  for (const viewport of viewports) {
    // A browser runs on its session, which is no row of the list.
    const browser = drawnPage("product/settings/signed-in-apps", viewport);
    assert.equal(badges(browser.html), 0, viewport);
    const inWindow = drawnPage(
      "product/settings/signed-in-apps/desktop",
      viewport,
    );
    assert.equal(badges(inWindow.html), 1, viewport);
    assert.ok(label(inWindow.main).includes("This app"), viewport);
    const own = drawnPage(
      "product/settings/signed-in-apps/revoke/current",
      viewport,
    );
    assert.ok(
      label(own.main).includes("This signs you out of this app."),
      viewport,
    );
    const other = drawnPage("product/settings/signed-in-apps/revoke", viewport);
    assert.ok(
      label(other.main).includes(
        "It stops working until you sign it in again.",
      ),
      viewport,
    );
  }
});
