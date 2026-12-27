import "../dom";
import "../app-page";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { renderHook } from "@testing-library/react";

import type { Workspace } from "../../api/types";
import { workspaceNewProjectPath } from "../../navigation/paths";
import { openingRecord, recordedPage } from "../../settings/billing-return";
import {
  endCheckoutReturn,
  recordCheckout,
} from "../../settings/checkout-record";
import { registerViewerModules } from "../viewer/viewer-modules";

/*
 * The title of the page beneath the dialog after a wide Checkout landing. No
 * control opened the dialog there, so the page keeps the title that the
 * Checkout's own record holds, also once the return has ended.
 */

registerViewerModules();

const ada = "01994f10-0000-7000-8000-000000000101";
const acme = { id: "acme-id", slug: "acme", role: "owner" } as Workspace;
const step = workspaceNewProjectPath("acme");
const title = "Choose a repository";

/** Draw the dialog over the page at `pathname`, as its host does. */
async function openDialogOver(pathname: string, search: string) {
  const { useDialogOpening } = await import("../../settings/dialog-opening");
  renderHook(() =>
    useDialogOpening({
      open: true,
      compact: false,
      requested: "billing",
      scope: {
        status: "ready",
        value: { workspaces: [acme], workspace: acme },
      },
      userId: ada,
      pathname,
      search,
    }),
  );
}

const opened = () => openingRecord(ada, Date.now());

beforeEach(() => {
  window.sessionStorage.clear();
  const page = recordedPage(step, "", title);
  recordCheckout(acme, { userId: ada, page }, Date.now());
});

test("a page keeps its Checkout's title once a read reports Team, and another page does not get it", async () => {
  await openDialogOver(step, "?checkout=success&settings=billing");
  endCheckoutReturn(ada, acme.id, Date.now());
  await openDialogOver(step, "?settings=billing");
  assert.equal(opened()?.title, title);
  await openDialogOver("/acme/web", "?settings=billing");
  assert.equal(opened()?.title, undefined);
});

test("a cancelled landing, which ends before the dialog records the page, keeps the title too", async () => {
  const { dialogCheckout } = await import("../../settings/dialog-opening");
  const search = "?checkout=cancelled&settings=billing";
  dialogCheckout(ada, step, search).landingCleared(acme.id);
  await openDialogOver(step, "?settings=billing");
  assert.equal(opened()?.title, title);
});
