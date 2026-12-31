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
import { byClass, label } from "./design-site-test-helpers";
import { actions, drawnPage } from "./drawn-page";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/** The row menu's trigger, which only a reader who manages the keys draws. */
const menuTrigger = 'data-testid="firna-responsive-menu-trigger"';

/** How many registered badges of one tone one drawn page holds. */
function badges(html: string, tone: string): number {
  return html.split('data-testid="firna-badge-' + tone + '"').length - 1;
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
      const text = label(drawnPage("app/settings/" + pane, viewport).main);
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
  const limited = label(drawnPage("app/settings/personal-keys").main);
  assert.ok(limited.includes(personalKeys[1].project + " only"));
});

test("a member reads the project's keys with no control", () => {
  for (const viewport of viewports) {
    const admin = drawnPage("app/settings/project-keys", viewport);
    const member = drawnPage("app/settings/project-keys/member", viewport);
    const creates = (page: typeof admin) =>
      actions(page).filter(([, name]) => name === "Create key").length;
    assert.equal(creates(admin), 1, viewport);
    assert.equal(creates(member), 0, viewport);
    // A project with no key offers its admin the first key, and a member
    // reads who makes one instead.
    const adminEmpty = drawnPage("app/settings/project-keys/empty", viewport);
    const memberEmpty = drawnPage(
      "app/settings/project-keys/member/empty",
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
    const page = drawnPage("app/settings/signed-in-apps", viewport);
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
    const open = drawnPage("app/settings/personal-keys/create", viewport);
    const limited = drawnPage(
      "app/settings/personal-keys/create/projects",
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
    const browser = drawnPage("app/settings/signed-in-apps", viewport);
    assert.equal(badges(browser.html, "neutral"), 0, viewport);
    const inWindow = drawnPage("app/settings/signed-in-apps/desktop", viewport);
    assert.equal(badges(inWindow.html, "neutral"), 1, viewport);
    assert.ok(label(inWindow.main).includes("This app"), viewport);
    const own = drawnPage(
      "app/settings/signed-in-apps/revoke/current",
      viewport,
    );
    assert.ok(
      label(own.main).includes("This signs you out of this app."),
      viewport,
    );
    const other = drawnPage("app/settings/signed-in-apps/revoke", viewport);
    assert.ok(
      label(other.main).includes(
        "It stops working until you sign it in again.",
      ),
      viewport,
    );
  }
});

test("an outside app's row names the app, where its access goes and whether Mokly checked it", () => {
  for (const viewport of viewports) {
    const page = drawnPage("app/settings/signed-in-apps", viewport);
    // Each row as its name with its badges, then its lines.
    const rows = byClass(page.main, "fo-note").map((row) => [
      ...byClass(row, "fo-note-head").map(label),
      ...byClass(row, "fo-note-detail").map(label),
    ]);
    // One list, the most recently used first, with the outside apps among
    // the Mokly clients.
    assert.deepEqual(
      rows.map(([head, , , used]) => [head, used]),
      [
        ["Mokly CLI", "Last used today"],
        ["Mokly app", "Last used today"],
        ["Claude", "Last used today"],
        ["Capy" + "Not verified", "Last used 14 Sep"],
        ["Mokly CLI", "Last used 12 Sep"],
        ["Cursor" + "Not verified", "Last used 3 Sep"],
      ],
      viewport,
    );
    for (const [name, line, head] of [
      ["Claude", "claude.ai", "Claude"],
      ["Capy", "capy.ai", "Capy" + "Not verified"],
      // The list can be read on another computer, so a local app is an app
      // on a computer, not on this one.
      ["Cursor", "An app on a computer", "Cursor" + "Not verified"],
    ] as const) {
      assert.deepEqual(
        rows.find(([text]) => text === head)?.slice(0, 3),
        [
          head,
          line,
          "Projects: read · Publications: read · Reviews: read · Threads: write",
        ],
        viewport + " " + name,
      );
      assert.ok(
        page.html.includes('aria-label="Actions for ' + name + '"'),
        viewport + " " + name,
      );
    }
    assert.equal(badges(page.html, "warning"), 2, viewport);
  }
});

test("revoking an outside app names the app alone and says it comes back when connected again", () => {
  for (const viewport of viewports) {
    const page = drawnPage(
      "app/settings/signed-in-apps/revoke/outside",
      viewport,
    );
    const text = label(page.main);
    assert.ok(text.includes("Revoke Capy?"), viewport);
    assert.ok(
      text.includes("It stops working until you connect it again."),
      viewport,
    );
    assert.deepEqual(
      actions(page).filter(([, name]) => name !== "Close"),
      [
        ["danger", "Revoke Capy"],
        ["quiet", "Keep signed in"],
      ],
      viewport,
    );
  }
});
