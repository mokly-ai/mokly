import assert from "node:assert/strict";
import { test } from "node:test";

import {
  projectPath,
  workspaceCliProjectPath,
  workspaceNewProjectPath,
} from "../../navigation/paths";
import {
  openingRecord,
  recordedPage,
  recordOpening,
} from "../../settings/billing-return";
import type { RecordedPage } from "../../settings/billing-return";
import {
  checkoutPage,
  checkoutRecord,
  endCheckoutReturn,
  recordCheckout,
} from "../../settings/checkout-record";
import type { CheckoutVisit } from "../../settings/checkout-record";
import { memoryStorage, withWindow } from "../page-window";

const acme = { id: "01994f10-0000-7000-8000-000000000201", slug: "acme" };
const globex = { id: "01994f10-0000-7000-8000-000000000202", slug: "globex" };

/** The signed-in account, by its user ID. */
const ada = "01994f10-0000-7000-8000-000000000101";

/** Ada's visit of the Billing pane, opened over `page` or over none. */
function adaOver(page: RecordedPage | undefined): CheckoutVisit {
  return { userId: ada, page };
}

/** When Checkout started, in milliseconds since the epoch. */
const started = Date.parse("2026-12-08T10:00:00Z");

/** A record lives one hour, the life of a stored Checkout request. */
const hour = 60 * 60 * 1000;

/** The repository step that the Billing pane was opened over. */
const step = recordedPage(
  workspaceNewProjectPath("acme"),
  "?settings=billing",
  "Choose a repository",
);

test("a Checkout keeps its visit's page, and its landing returns there until the return ends", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordCheckout(acme, adaOver(step), started);
    const expected = {
      page: workspaceNewProjectPath("acme"),
      dialog: "settings=billing",
      title: "Choose a repository",
    };
    assert.deepEqual(
      checkoutPage(checkoutRecord(ada, started + 1_000), { id: acme.id }),
      expected,
    );
    // The landing keeps the record, so a reload during the confirmation, or a
    // change of width, reads the same page again.
    assert.deepEqual(
      checkoutPage(checkoutRecord(ada, started + 2_000), { id: acme.id }),
      expected,
    );
    endCheckoutReturn(ada, acme.id, started + 3_000);
    assert.equal(checkoutRecord(ada, started + 3_000), undefined);
  });
});

test("a landing finds its workspace's record by the slug of its address, then by the id it reads", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordCheckout(acme, adaOver(step), started);
    const record = checkoutRecord(ada, started + 1_000);
    assert.equal(checkoutPage(record, { slug: "acme" })?.page, step.page);
    assert.equal(checkoutPage(record, { id: acme.id })?.page, step.page);
    assert.equal(checkoutPage(record, { slug: "globex" }), undefined);
    assert.equal(checkoutPage(record, { id: globex.id }), undefined);
  });
});

test("a landing for another workspace leaves the record to its own workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordCheckout(acme, adaOver(step), started);
    assert.equal(
      checkoutPage(checkoutRecord(ada, started + 1_000), { id: globex.id }),
      undefined,
    );
    // Its return ends, and the record of the other workspace's Checkout stays.
    endCheckoutReturn(ada, globex.id, started + 1_000);
    assert.equal(
      checkoutPage(checkoutRecord(ada, started + 2_000), { id: acme.id })?.page,
      step.page,
    );
  });
});

test("each Checkout makes its own record, so one from the settings index returns to no older page", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    recordOpening(ada, acme.id, step, "Vw3kx9PaQ1", started);
    recordCheckout(acme, adaOver(step), started);
    recordCheckout(acme, adaOver(undefined), started + 5_000);
    const record = checkoutRecord(ada, started + 6_000);
    assert.equal(record?.workspaceId, acme.id);
    assert.equal(checkoutPage(record, { id: acme.id }), undefined);
  });
});

test("a landing makes no record of its own from the page that the pane last opened over", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    recordOpening(ada, acme.id, step, "Vw3kx9PaQ1", started);
    assert.equal(checkoutRecord(ada, started + 1_000), undefined);
    assert.equal(
      checkoutPage(checkoutRecord(ada, started + 1_000), { id: acme.id }),
      undefined,
    );
    // The opening record stays its visit's, and it is the only record.
    assert.equal(openingRecord(ada, started + 1_000)?.page, step.page);
    assert.equal(sessionStorage.length, 1);
  });
});

test("a Checkout record lapses one hour after Checkout started", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const form = recordedPage(workspaceCliProjectPath("acme"), "", undefined);
    recordCheckout(acme, adaOver(form), started);
    assert.equal(
      checkoutPage(checkoutRecord(ada, started + hour - 1), { id: acme.id })
        ?.page,
      form.page,
    );
    assert.equal(checkoutRecord(ada, started + hour), undefined);
  });
});

test("a stored record of another shape returns nowhere, and ending a return clears it", () => {
  const expiresAt = started + hour;
  const openedOver = { page: projectPath("acme", "site"), dialog: "" };
  const fields = { workspaceId: acme.id, workspaceSlug: "acme" };
  const malformed = [
    "{not json",
    "null",
    "[]",
    JSON.stringify({ workspaceSlug: "acme", openedOver, expiresAt }),
    JSON.stringify({ workspaceId: acme.id, openedOver, expiresAt }),
    JSON.stringify({ ...fields, expiresAt }),
    JSON.stringify({ ...fields, openedOver }),
    JSON.stringify({ ...fields, openedOver, expiresAt: "x" }),
    JSON.stringify({ ...fields, openedOver: "/acme/site", expiresAt }),
    JSON.stringify({ ...fields, openedOver: { dialog: "" }, expiresAt }),
    JSON.stringify({
      ...fields,
      openedOver: { ...openedOver, title: 7 },
      expiresAt,
    }),
    // Only an application page is a way back, never another origin.
    JSON.stringify({
      ...fields,
      openedOver: { page: "//evil.example", dialog: "" },
      expiresAt,
    }),
  ];
  for (const stored of malformed) {
    const sessionStorage = memoryStorage();
    withWindow({ sessionStorage }, () => {
      // The record's own key, found through the module that writes it.
      recordCheckout(acme, adaOver(step), started);
      const key = sessionStorage.key(0) ?? "";
      sessionStorage.setItem(key, stored);
      assert.equal(checkoutRecord(ada, started + 1_000), undefined, stored);
      endCheckoutReturn(ada, acme.id, started + 1_000);
      assert.equal(sessionStorage.length, 0, stored);
    });
  }
});

test("storage the browser refuses records no Checkout and throws nothing", () => {
  withWindow({ sessionStorage: memoryStorage(true) }, () => {
    assert.doesNotThrow(() => recordCheckout(acme, adaOver(step), started));
    assert.equal(checkoutRecord(ada, started + 1_000), undefined);
    assert.doesNotThrow(() => endCheckoutReturn(ada, acme.id, started));
  });
  withWindow(undefined, () => {
    assert.doesNotThrow(() => recordCheckout(acme, adaOver(step), started));
    assert.equal(checkoutRecord(ada, started + 1_000), undefined);
  });
});
