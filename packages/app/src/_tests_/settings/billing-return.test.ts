import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createWorkspacePath,
  projectPath,
  settingsPath,
  workspaceCliProjectPath,
  workspaceNewProjectPath,
} from "../../navigation/paths";
import {
  namePage,
  openingRecord,
  pageTitle,
  recordedPage,
  recordOpening,
  reopenAddress,
  visitOpening,
} from "../../settings/billing-return";
import { memoryStorage, withWindow } from "../page-window";

const acme = "01994f10-0000-7000-8000-000000000201";
const globex = "01994f10-0000-7000-8000-000000000202";
const globexSite = "01994f10-0000-7000-8000-000000000302";

/** The signed-in account, by its user ID. */
const ada = "01994f10-0000-7000-8000-000000000101";

/** When the Billing pane opened, in milliseconds since the epoch. */
const opened = Date.parse("2026-12-04T10:00:00Z");

/** A record lives one hour, the life of a stored Checkout request. */
const hour = 60 * 60 * 1000;

/** The history entry the dialog was drawn on, as the router named it. */
const entry = "Vw3kx9PaQ1";

/** The repository step of the `acme` workspace, and its Billing route. */
const step = workspaceNewProjectPath("acme");
const billingRoute = settingsPath({ pane: "billing", workspaceSlug: "acme" });

test("an opening records the page with its own query, the dialog's keys, its title and its entry", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const site = projectPath("acme", "site");
    recordOpening(
      ada,
      acme,
      recordedPage(
        site,
        "?branch=main&settings=billing&settingsProject=p1&screen=home%2Fhero&checkout=success",
        "Site",
      ),
      entry,
      opened,
    );
    const expected = {
      page: `${site}?branch=main&screen=home%2Fhero`,
      dialog: "settings=billing&settingsProject=p1",
      title: "Site",
      workspaceId: acme,
      entry,
      expiresAt: opened + hour,
    };
    assert.deepEqual(openingRecord(ada, opened + 1_000), expected);
    // Reading keeps it, so the route's visit reads it again after a reload.
    assert.deepEqual(openingRecord(ada, opened + 2_000), expected);
  });
});

test("only the visit that the dialog handed over from the page came from it", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordOpening(
      ada,
      acme,
      recordedPage(step, "?settings=billing", "Choose a repository"),
      entry,
      opened,
    );
    const record = openingRecord(ada, opened);
    const visit = (at: { entry: string | undefined; pathname: string }) =>
      visitOpening(record, { ...at, route: billingRoute })?.page;
    // At the route's address on the dialog's entry, also after a reload.
    assert.equal(visit({ entry, pathname: billingRoute }), step);
    // While the router still moves from the page it replaces.
    assert.equal(visit({ entry, pathname: step }), step);
    // A visit the settings index pushed, before and after its entry is written.
    assert.equal(
      visit({ entry, pathname: settingsPath({ pane: "sections" }) }),
      undefined,
    );
    assert.equal(
      visit({ entry: "Kq2mZ7tLb0", pathname: billingRoute }),
      undefined,
    );
    // A typed address before the router has written its entry.
    assert.equal(
      visit({ entry: undefined, pathname: billingRoute }),
      undefined,
    );
  });
});

test("an opening without an entry is no visit's", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordOpening(
      ada,
      acme,
      recordedPage(step, "", undefined),
      undefined,
      opened,
    );
    const record = openingRecord(ada, opened);
    assert.equal(record?.page, step);
    assert.equal(
      visitOpening(record, {
        entry: undefined,
        pathname: billingRoute,
        route: billingRoute,
      }),
      undefined,
    );
  });
});

test("a wide landing reopens Billing over the page for the project the dialog named", () => {
  // Create a workspace names no workspace of its own: the dialog's project is
  // what gave the pane the workspace whose Checkout ended.
  const recorded = recordedPage(
    createWorkspacePath,
    `?settings=billing&settingsProject=${globexSite}`,
    undefined,
  );
  assert.equal(
    reopenAddress(recorded, "billing", "?checkout=success"),
    `${createWorkspacePath}?settings=billing&settingsProject=${globexSite}&checkout=success`,
  );
  // A compact return gives the page back without the dialog over it.
  assert.equal(recorded.page, createWorkspacePath);
});

test("an opening record lapses one hour after the pane opened", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const form = workspaceCliProjectPath("acme");
    recordOpening(ada, acme, recordedPage(form, "", undefined), entry, opened);
    assert.equal(openingRecord(ada, opened + hour - 1)?.page, form);
    assert.equal(openingRecord(ada, opened + hour), undefined);
  });
});

test("a later opening replaces the earlier record", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const web = projectPath("globex", "web");
    recordOpening(ada, acme, recordedPage(step, "", undefined), entry, opened);
    recordOpening(
      ada,
      globex,
      recordedPage(web, "?branch=main", undefined),
      "Kq2mZ7tLb0",
      opened + 5_000,
    );
    const record = openingRecord(ada, opened + 6_000);
    assert.equal(record?.workspaceId, globex);
    assert.equal(record?.page, `${web}?branch=main`);
  });
});

test("a page keeps the title its control named, also from the tab's record after a reload", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const named = workspaceNewProjectPath("initech");
    namePage(named, "Choose a repository");
    assert.equal(pageTitle(ada, named, opened), "Choose a repository");

    // A reloaded document holds no named title, so the tab's opening record
    // of the same page gives it, and no other page takes it.
    const form = workspaceCliProjectPath("umbrella");
    recordOpening(
      ada,
      acme,
      recordedPage(form, "?settings=billing", "Publish with the CLI"),
      entry,
      opened,
    );
    assert.equal(pageTitle(ada, form, opened + 1_000), "Publish with the CLI");
    assert.equal(
      pageTitle(ada, workspaceNewProjectPath("umbrella"), opened + 1_000),
      undefined,
    );
    // A lapsed record names its page no more.
    assert.equal(pageTitle(ada, form, opened + hour), undefined);
  });
});

test("a stored record of another shape names nowhere", () => {
  const expiresAt = opened + hour;
  const dialog = "settings=billing";
  const malformed = [
    "{not json",
    "null",
    `"${step}"`,
    JSON.stringify({ page: step, dialog, expiresAt }),
    JSON.stringify({ workspaceId: acme, dialog, expiresAt }),
    JSON.stringify({ workspaceId: acme, page: step, expiresAt }),
    JSON.stringify({ workspaceId: acme, page: step, dialog }),
    JSON.stringify({ workspaceId: acme, page: step, dialog, expiresAt: "x" }),
    JSON.stringify({ workspaceId: acme, page: step, dialog: 7, expiresAt }),
    JSON.stringify({
      workspaceId: acme,
      page: step,
      dialog,
      title: 7,
      expiresAt,
    }),
    JSON.stringify({
      workspaceId: acme,
      page: step,
      dialog,
      entry: 7,
      expiresAt,
    }),
    // Only an application page is a way back, never another origin.
    JSON.stringify({
      workspaceId: acme,
      page: "//evil.example",
      dialog,
      expiresAt,
    }),
    JSON.stringify({
      workspaceId: acme,
      page: "https://evil.example/acme",
      dialog,
      expiresAt,
    }),
    // The dialog's keys go back on the page, so they are held to its rules.
    JSON.stringify({
      workspaceId: acme,
      page: step,
      dialog: "settings=billing&settingsProject=%0A",
      expiresAt,
    }),
  ];
  for (const stored of malformed) {
    const sessionStorage = memoryStorage();
    withWindow({ sessionStorage }, () => {
      // The record's own key, found through the module that writes it.
      recordOpening(
        ada,
        acme,
        recordedPage(step, "", "Choose a repository"),
        entry,
        opened,
      );
      const key = sessionStorage.key(0) ?? "";
      sessionStorage.setItem(key, stored);
      assert.equal(openingRecord(ada, opened + 1_000), undefined, stored);
      assert.equal(pageTitle(ada, step, opened + 1_000), undefined, stored);
    });
  }
});

test("storage the browser refuses records nothing and throws nothing", () => {
  withWindow({ sessionStorage: memoryStorage(true) }, () => {
    assert.doesNotThrow(() =>
      recordOpening(
        ada,
        acme,
        recordedPage(step, "", undefined),
        entry,
        opened,
      ),
    );
    assert.equal(openingRecord(ada, opened + 1_000), undefined);
  });
  withWindow(undefined, () => {
    assert.doesNotThrow(() =>
      recordOpening(
        ada,
        acme,
        recordedPage(step, "", undefined),
        entry,
        opened,
      ),
    );
    assert.equal(openingRecord(ada, opened + 1_000), undefined);
  });
});
