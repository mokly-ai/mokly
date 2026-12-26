/**
 * The page that a frame's standby loads, under the standby contract: a
 * frame of another frame registry or another deployment than the intent's
 * loads none, also before the owner hears of the change.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ShellCatalogueRoutedEntry } from "../src/catalogue/scoped_types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import { standbyTarget } from "../src/shell/frame_standby.js";
import type { StandbyScreen } from "../src/shell/standby_owner.js";

import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

/** A desktop frame of the home screen, and the details screen that waits. */
function setup() {
  const catalogue = createCatalogue(shellModelFixture(indexFixture()));
  const registry = {};
  const entry = catalogue.byPath.get(HOME) as ShellCatalogueRoutedEntry;
  const screen: StandbyScreen = {
    id: 1,
    load: 0,
    entryPath: DETAILS,
    fragment: undefined,
    detailId: undefined,
    deploymentId: catalogue.publicModel.deploymentId,
    registry,
  };
  const frame = {
    away: false,
    catalogue,
    enabled: true,
    entry,
    registry: registry as object | undefined,
    scheme: "light" as const,
    viewport: "desktop" as const,
  };
  return { screen, frame };
}

test("a frame of the intent's frame registry and deployment loads the standby of the screen that waits", () => {
  const { screen, frame } = setup();
  const target = standbyTarget(screen, frame);
  assert.ok(target);
  assert.equal(target.page, DETAILS);
  assert.equal(target.id, 1);
});

test("a frame of another frame registry loads no standby", () => {
  const { screen, frame } = setup();
  assert.equal(standbyTarget(screen, { ...frame, registry: {} }), undefined);
  assert.equal(
    standbyTarget(screen, { ...frame, registry: undefined }),
    undefined,
  );
});

test("a frame of another deployment loads no standby", () => {
  const { screen, frame } = setup();
  assert.equal(
    standbyTarget({ ...screen, deploymentId: "1".repeat(64) }, frame),
    undefined,
  );
});
