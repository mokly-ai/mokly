import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { writeAddress } from "../../navigation/address";
import { settingsPath } from "../../navigation/paths";
import { recordedPage, recordOpening } from "../../settings/billing-return";
import { forget, seen } from "../press-doubles";
import { session } from "../session/fixture";

import {
  acme,
  address,
  backend,
  billing,
  openRoute,
  resize,
  settle,
  viewer,
  wide,
} from "./route-fixture";

/*
 * The ways out of the wait that a wide Billing route draws while it reads its
 * scope. A visit that the dialog handed over from a page goes back to that
 * page, and any other visit keeps the ways out of a typed address.
 */

beforeEach(() => {
  forget();
  window.localStorage.clear();
  window.sessionStorage.clear();
});
/**
 * Billing opened over the viewer page and handed over to its narrow route,
 * which then widened. The page is `recorded` unless a test says otherwise.
 */
async function widenedWait(t: TestContext, recorded = true, landing = "") {
  const { hold } = backend(t);
  const release = hold("workspaces");
  const { pathname, search } = new URL(viewer, window.location.href);
  window.history.pushState({ id: "entry" }, "", viewer);
  writeAddress(viewer + "&settings=billing", false);
  if (recorded)
    recordOpening(
      session(true).user.id,
      acme.id,
      recordedPage(pathname, search, undefined),
      "entry",
      Date.now(),
    );
  resize(wide);
  await openRoute(billing + landing);
  return release;
}

test("Close in a widened wait goes back to the page that Billing opened over", async (t) => {
  const release = await widenedWait(t);
  fireEvent.click(screen.getByTestId("close-settings"));
  await settle();
  // The scope can answer while the router still draws the route.
  release();
  await settle();
  assert.equal(address(), viewer);
  assert.deepEqual(seen.replaced, []);
});

test("a pane pressed in a widened wait opens over the page that Billing opened over", async (t) => {
  await widenedWait(t);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  await settle();
  assert.equal(address(), viewer);
  // The router writes the entry that it landed on once it shows the page.
  act(() => window.history.replaceState({ id: "entry" }, "", viewer));
  assert.equal(address(), viewer + "&settings=members");
  assert.deepEqual(seen.replaced, []);
  window.history.back();
  await settle();
  assert.equal(address(), viewer);
});

test("a step forward before the page shows keeps the pressed pane from opening, and the route hands over", async (t) => {
  const release = await widenedWait(t);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  await settle();
  window.history.forward();
  await settle();
  act(() => window.history.replaceState({ id: "entry" }, "", billing));
  assert.equal(address(), billing);
  release();
  await settle();
  assert.deepEqual(seen.replaced, [viewer + "&settings=billing"]);
});

test("the ways out of a wait for a typed address stay as they are", async (t) => {
  const { hold } = backend(t);
  hold("workspaces");
  resize(wide);
  await openRoute(billing);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  fireEvent.click(screen.getByTestId("close-settings"));
  assert.deepEqual(seen.replaced, [
    settingsPath({ pane: "members", workspaceSlug: "acme" }),
    "/dashboard",
  ]);
});

for (const [name, recorded, landing] of [
  ["a visit that no page handed over", false, ""],
  ["a Checkout landing", true, "?checkout=success"],
] as const)
  test(`Close in the wait of ${name} undoes no step`, async (t) => {
    await widenedWait(t, recorded, landing);
    fireEvent.click(screen.getByTestId("close-settings"));
    await settle();
    assert.equal(address(), billing + landing);
    assert.deepEqual(seen.replaced, ["/dashboard"]);
  });
