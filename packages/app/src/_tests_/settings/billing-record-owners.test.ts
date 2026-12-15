import assert from "node:assert/strict";
import { test } from "node:test";

import { projectPath, workspaceNewProjectPath } from "../../navigation/paths";
import {
  openingRecord,
  pageTitle,
  recordedPage,
  recordOpening,
} from "../../settings/billing-return";
import {
  checkoutPage,
  checkoutRecord,
  recordCheckout,
} from "../../settings/checkout-record";
import { memoryStorage, withWindow } from "../page-window";

/**
 * Both Billing records are the tab records of the signed-in account that
 * made them, so another account that signs in to the same tab gets no page
 * from either.
 */

const acme = { id: "01994f10-0000-7000-8000-000000000201", slug: "acme" };

/** The signed-in accounts, by their user IDs. */
const ada = "01994f10-0000-7000-8000-000000000101";
const grace = "01994f10-0000-7000-8000-000000000102";

/** When Ada opened the Billing pane, in milliseconds since the epoch. */
const opened = Date.parse("2026-12-13T10:00:00Z");

/** The history entry the dialog was drawn on, as the router named it. */
const entry = "Vw3kx9PaQ1";

test("an opening record serves only the account that opened Billing", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const site = projectPath("acme", "private-site");
    recordOpening(
      ada,
      acme.id,
      recordedPage(site, "?settings=billing", "Private site"),
      entry,
      opened,
    );
    assert.equal(openingRecord(ada, opened + 1_000)?.title, "Private site");
    // Another account that signs in to the tab gets neither the page nor
    // its title, also at the route that the dialog handed over to.
    assert.equal(openingRecord(grace, opened + 1_000), undefined);
    assert.equal(pageTitle(grace, site, opened + 1_000), undefined);
  });
});

test("a Checkout record serves only the account that started the Checkout", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const step = recordedPage(
      workspaceNewProjectPath("acme"),
      "?settings=billing",
      "Choose a repository",
    );
    recordCheckout(acme, { userId: ada, page: step }, opened);
    assert.equal(
      checkoutPage(checkoutRecord(ada, opened + 1_000), { slug: "acme" })?.page,
      step.page,
    );
    // Another account's landing for the same workspace finds no page.
    assert.equal(checkoutRecord(grace, opened + 1_000), undefined);
  });
});
