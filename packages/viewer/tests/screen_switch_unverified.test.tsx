/**
 * A frame whose adapter cannot check which document a load brought, such as
 * an adapter of another origin, which opens each element. While a second
 * navigation of the element can still run, a switch to another screen gives
 * the frame a new element: at Back and Forward, at a route that the host of
 * a controlled viewer sets, and while the frame's last load has not ended.
 * Every other switch keeps the element, as with any adapter.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { nextFrameGeneration } from "../src/shell/frame_source_hook.js";

import { heldAdapter, renderSwitchShell } from "./screen_switch_fixture.js";

const DETAILS = "/view/product/browse/details/";

test("a switch to another entry gives a new element only for an adapter that cannot check, at a history step or before the last load ends", () => {
  const current = {
    source: "home.html",
    documentKey: undefined,
    entry: "home",
    generation: 0,
  };
  const generation = (
    renewal: Partial<{
      entry: string;
      settled: boolean;
      traversal: boolean;
      unverified: boolean;
    }>,
    source = "details.html",
  ) =>
    nextFrameGeneration(current, source, undefined, {
      entry: "details",
      settled: true,
      traversal: false,
      unverified: true,
      ...renewal,
    }).generation;
  assert.deepEqual(
    {
      settled: generation({}),
      traversal: generation({ traversal: true }),
      loading: generation({ settled: false }),
      checked: generation({ traversal: true, unverified: false }),
      sameEntry: generation(
        { entry: "home", settled: false, traversal: true },
        "home.html#part",
      ),
    },
    { settled: 0, traversal: 1, loading: 1, checked: 0, sameEntry: 0 },
  );
});

test("an adapter that cannot check keeps the element at a settled switch, and gives a new one at Back and Forward", async (t) => {
  const { adapter, mounts } = heldAdapter(true);
  const shell = await renderSwitchShell(t, { adapter });
  const resolveAll = () =>
    shell.step(() => {
      for (const mount of mounts) mount.resolve();
    });
  await resolveAll();
  const home = shell.frame();

  await shell.go(DETAILS);
  const details = shell.frame();
  assert.equal(details === home, true);
  await resolveAll();

  await shell.back();
  const back = shell.frame();
  assert.equal(back === details, false);
  assert.equal(back?.isConnected, true);
  await resolveAll();

  await shell.forward();
  assert.equal(shell.frame() === back, false);
});

test("an adapter that cannot check gives a new element at a switch while the frame's page still loads", async (t) => {
  const { adapter, mounts } = heldAdapter(true);
  const shell = await renderSwitchShell(t, { adapter });
  await shell.step(() => {
    for (const mount of mounts) mount.resolve();
  });
  const home = shell.frame();
  await shell.go("/view/product/browse/home/empty/");
  const empty = shell.frame();
  assert.equal(empty === home, true);

  // The page of Empty has not loaded yet.
  await shell.go(DETAILS);
  assert.equal(shell.frame() === empty, false);
  assert.equal(
    mounts.findLast(({ frame }) => frame === shell.frame())?.url,
    "https://catalogue.test/static/mokly-generated/product/browse/details/index.desktop.html",
  );
});

test("an adapter that checks its document keeps the element at Back and while a page loads", async (t) => {
  const { adapter, mounts } = heldAdapter();
  const shell = await renderSwitchShell(t, { adapter });
  await shell.step(() => {
    for (const mount of mounts) mount.resolve();
  });
  const home = shell.frame();
  await shell.go("/view/product/browse/home/empty/");
  await shell.go(DETAILS);
  await shell.back();
  assert.equal(shell.frame() === home, true);
});
