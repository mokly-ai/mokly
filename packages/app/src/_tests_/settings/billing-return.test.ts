import assert from "node:assert/strict";
import { test } from "node:test";

import { createWorkspacePath } from "../../navigation/paths";
import {
  recordBillingReturn,
  reopenAddress,
  takeBillingReturn,
} from "../../settings/billing-return";
import { memoryStorage, withWindow } from "../page-window";

const acme = "01994f10-0000-7000-8000-000000000201";
const globex = "01994f10-0000-7000-8000-000000000202";
const globexSite = "01994f10-0000-7000-8000-000000000302";

/** When the Billing pane opened, in milliseconds since the epoch. */
const opened = Date.parse("2026-12-04T10:00:00Z");

/** A record lives one hour, the life of a stored Checkout request. */
const hour = 60 * 60 * 1000;

test("a Checkout landing for the recorded workspace returns to the page once", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    recordBillingReturn(acme, "/acme/-/new", "?settings=billing", opened);
    assert.equal(takeBillingReturn(acme, opened + 1_000)?.page, "/acme/-/new");
    assert.equal(takeBillingReturn(acme, opened + 2_000), undefined);
    assert.equal(sessionStorage.length, 0);
  });
});

test("the page keeps its own query without the dialog's and Checkout's keys", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordBillingReturn(
      acme,
      "/acme/site",
      "?branch=main&settings=billing&settingsProject=p1&screen=home%2Fhero&checkout=success",
      opened,
    );
    assert.equal(
      takeBillingReturn(acme, opened)?.page,
      "/acme/site?branch=main&screen=home%2Fhero",
    );
  });
});

test("a wide landing reopens Billing over the page for the project the dialog named", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    // Create a workspace names no workspace of its own: the dialog's project
    // is what gave the pane the workspace whose Checkout ended.
    recordBillingReturn(
      globex,
      createWorkspacePath,
      `?settings=billing&settingsProject=${globexSite}`,
      opened,
    );
    const recorded = takeBillingReturn(globex, opened + 1_000);
    assert.ok(recorded);
    assert.equal(
      reopenAddress(recorded, "billing", "?checkout=success"),
      `${createWorkspacePath}?settings=billing&settingsProject=${globexSite}&checkout=success`,
    );
    // A compact landing gives the page back without the dialog over it.
    assert.equal(recorded.page, createWorkspacePath);
  });
});

test("a record lapses one hour after the pane opened", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    recordBillingReturn(acme, "/acme/-/new/cli", "", opened);
    assert.equal(
      takeBillingReturn(acme, opened + hour - 1)?.page,
      "/acme/-/new/cli",
    );

    recordBillingReturn(acme, "/acme/-/new/cli", "", opened);
    assert.equal(takeBillingReturn(acme, opened + hour), undefined);
    // A lapsed record is gone, so no later landing finds it either.
    assert.equal(sessionStorage.length, 0);
  });
});

test("a landing for another workspace leaves the record to its own workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordBillingReturn(acme, "/acme/-/new", "", opened);
    assert.equal(takeBillingReturn(globex, opened + 1_000), undefined);
    assert.equal(takeBillingReturn(acme, opened + 2_000)?.page, "/acme/-/new");
  });
});

test("a later opening replaces the earlier record", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordBillingReturn(acme, "/acme/-/new", "", opened);
    recordBillingReturn(globex, "/globex/web", "?branch=main", opened + 5_000);
    assert.equal(takeBillingReturn(acme, opened + 6_000), undefined);
    assert.equal(
      takeBillingReturn(globex, opened + 7_000)?.page,
      "/globex/web?branch=main",
    );
  });
});

test("a stored record of another shape returns nowhere and is removed", () => {
  const expiresAt = opened + hour;
  const dialog = "settings=billing";
  const malformed = [
    "{not json",
    "null",
    '"/acme/-/new"',
    JSON.stringify({ page: "/acme/-/new", dialog, expiresAt }),
    JSON.stringify({ workspaceId: acme, dialog, expiresAt }),
    JSON.stringify({ workspaceId: acme, page: "/acme/-/new", expiresAt }),
    JSON.stringify({ workspaceId: acme, page: "/acme/-/new", dialog }),
    JSON.stringify({
      workspaceId: acme,
      page: "/acme/-/new",
      dialog,
      expiresAt: "x",
    }),
    JSON.stringify({
      workspaceId: acme,
      page: "/acme/-/new",
      dialog: 7,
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
      page: "/acme/-/new",
      dialog: "settings=billing&settingsProject=%0A",
      expiresAt,
    }),
  ];
  for (const stored of malformed) {
    const sessionStorage = memoryStorage();
    withWindow({ sessionStorage }, () => {
      // The record's own key, found through the module that writes it.
      recordBillingReturn(acme, "/acme/-/new", "", opened);
      const key = sessionStorage.key(0) ?? "";
      sessionStorage.setItem(key, stored);
      assert.equal(takeBillingReturn(acme, opened + 1_000), undefined, stored);
      assert.equal(sessionStorage.length, 0, stored);
    });
  }
});

test("storage the browser refuses records nothing and throws nothing", () => {
  withWindow({ sessionStorage: memoryStorage(true) }, () => {
    assert.doesNotThrow(() =>
      recordBillingReturn(acme, "/acme/-/new", "", opened),
    );
    assert.equal(takeBillingReturn(acme, opened + 1_000), undefined);
  });
  withWindow(undefined, () => {
    assert.doesNotThrow(() =>
      recordBillingReturn(acme, "/acme/-/new", "", opened),
    );
    assert.equal(takeBillingReturn(acme, opened + 1_000), undefined);
  });
});
