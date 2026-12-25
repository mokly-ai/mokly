/**
 * A switch between two screens keeps the workspace mounted, so the state of
 * one entry resets by the entry's path: the canvas selection clears at the
 * click, before the new page is ready, also when the new screen holds an
 * instance with the same key, and a click in the old page selects nothing.
 * The right panel's disclosures start again, and the entry bar mounts
 * again. The right panel's tab stays, as it did when the workspace mounted
 * again.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent } from "@testing-library/react";

import {
  heldAdapter,
  INSTANCE,
  renderSwitchShell,
} from "./screen_switch_fixture.js";

const HOME_DESKTOP =
  "https://catalogue.test/static/mokly-generated/product/browse/home/index.desktop.html";

test("the Inspect selection of one screen clears at the click that opens another, before its page is ready", async (t) => {
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, { adapter });
  const home = mounts.find(({ url }) => url === HOME_DESKTOP);
  assert.ok(home);
  await shell.step(() => {
    for (const mount of mounts) mount.resolve();
  });
  await shell.press('[data-panel-tab="inspect"]');
  await shell.step(() =>
    home.receive?.({ type: "click", key: INSTANCE, boxes: [] }),
  );
  const selected = () => ({
    frames: shell.container.querySelectorAll(
      "[data-mokly-stage] figure[data-selected]",
    ).length,
    layers: shell.container.querySelectorAll(
      '#mb-panel-body-inspect .mbk-layer[aria-selected="true"]',
    ).length,
    tab: shell.container
      .querySelector('[data-panel-tab][aria-selected="true"]')
      ?.getAttribute("data-panel-tab"),
  });
  assert.deepEqual(selected(), { frames: 1, layers: 1, tab: "inspect" });
  const element = shell.frame();
  const held = mounts.length;

  await shell.go("/view/product/browse/home/empty/");
  // The new page waits in a new element under the old page's picture, and
  // nothing stays selected.
  assert.equal(shell.frame() !== element && element?.isConnected, true);
  assert.equal(mounts.length > held, true);
  assert.deepEqual(selected(), { frames: 0, layers: 0, tab: "inspect" });
  // A click in the old page, which still shows, selects nothing.
  await shell.step(() =>
    home.receive?.({ type: "click", key: INSTANCE, boxes: [] }),
  );
  assert.deepEqual(selected(), { frames: 0, layers: 0, tab: "inspect" });
  await shell.step(() => {
    for (const mount of mounts.slice(held)) mount.resolve();
  });
  assert.deepEqual(selected(), { frames: 0, layers: 0, tab: "inspect" });
});

test("a Layers row that the reader collapsed on one screen shows open on the next", async (t) => {
  const shell = await renderSwitchShell(t);
  await shell.press('[data-panel-tab="inspect"]');
  const rows = () =>
    [
      ...shell.container.querySelectorAll(
        '#mb-panel-body-inspect [role="treeitem"]',
      ),
    ].map((row) => row.getAttribute("aria-expanded"));
  assert.deepEqual(rows(), ["true", null]);
  await shell.step(() =>
    fireEvent.keyDown(
      shell.container.querySelector(
        '#mb-panel-body-inspect [role="treeitem"][aria-expanded]',
      )!,
      { key: "ArrowLeft" },
    ),
  );
  assert.deepEqual(rows(), ["false"]);
  await shell.go("/view/product/browse/home/empty/");
  assert.deepEqual(rows(), ["true", null]);
});

test("the entry bar mounts again at a switch, as it did when the workspace mounted again", async (t) => {
  const shell = await renderSwitchShell(t);
  const bar = () => shell.container.querySelector("[data-entry-bar]");
  const home = bar();
  assert.ok(home);
  await shell.go("/view/product/browse/details/");
  assert.equal(bar() !== null && bar() !== home, true);
});
