/**
 * The page that a frame's standby loads, under the standby contract: a
 * frame of another frame registry or another deployment than the intent's
 * loads none, also before the owner hears of the change. Only a frame that
 * the canvas shows after the click loads one: the link's selection under the
 * navigation's rule, and the canvas's own calculation of its frames, decide
 * it. In these tests the details screen has dark views and home has none.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import type { ShellCatalogueRoutedEntry } from "../src/catalogue/scoped_types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import {
  standbyTarget,
  type StandbyFrame,
} from "../src/shell/frame_standby.js";
import type { ShellRoute } from "../src/shell/routes.js";
import {
  StandbyOwner,
  type StandbyScreen,
} from "../src/shell/standby_owner.js";
import { standbyRequest } from "../src/shell/standby_request.js";
import { toRouteTarget } from "../src/shell/target.js";

import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";

/** Give the details screen a dark view of each of its views. */
function darkDetails(index: CatalogueReadModel): void {
  const details = index.screens.find(({ path }) => path === DETAILS);
  assert.ok(details);
  details.colorSchemes = ["light", "dark"];
  details.views = details.views.flatMap((view) => [
    view,
    { ...view, colorScheme: "dark" as const },
  ]);
}

/** A desktop frame of the home screen, and the details screen that waits. */
function setup() {
  const catalogue = createCatalogue(
    shellModelFixture(indexFixture(darkDetails)),
  );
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
  const frame: StandbyFrame = {
    away: false,
    canvas: {
      frames: { dark: true, light: true },
      selection: { colorScheme: "light", viewport: "both" },
      wide: true,
    },
    catalogue,
    enabled: true,
    entry,
    registry,
    scheme: "light",
    viewport: "desktop",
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

test("in the compact layout with Dark chosen, home shows its Mobile Light frame, and the details screen would show Mobile Dark, so that frame loads no standby", () => {
  const { screen, frame } = setup();
  const compact = {
    ...frame,
    canvas: {
      ...frame.canvas,
      selection: { colorScheme: "dark", viewport: "both" },
      wide: false,
    },
    viewport: "mobile",
  } satisfies StandbyFrame;
  assert.equal(standbyTarget(screen, compact), undefined);
  // A Light-only screen keeps Mobile Light, so the frame loads its standby.
  const empty = { ...screen, entryPath: "product/browse/home/empty" };
  assert.equal(standbyTarget(empty, compact)?.page, empty.entryPath);
});

test("on the wide canvas with Light hidden, home still shows its Light frames, and the details screen shows only Dark, so no Light frame loads a standby", () => {
  const { screen, frame } = setup();
  const darkOnly = {
    ...frame,
    canvas: { ...frame.canvas, frames: { dark: false, light: true } },
  };
  assert.equal(standbyTarget(screen, darkOnly)?.page, DETAILS);
  const lightHidden = {
    ...frame,
    canvas: { ...frame.canvas, frames: { dark: true, light: false } },
  };
  assert.equal(standbyTarget(screen, lightHidden), undefined);
});

test("a link that names a viewport or a scheme gives the next selection, so a frame that the click would not show loads no standby", () => {
  const { screen, frame } = setup();
  const compact = {
    ...frame,
    canvas: {
      ...frame.canvas,
      selection: { colorScheme: "light", viewport: "desktop" },
      wide: false,
    },
  } satisfies StandbyFrame;
  assert.equal(standbyTarget(screen, compact)?.page, DETAILS);
  assert.equal(
    standbyTarget({ ...screen, viewport: "mobile" }, compact),
    undefined,
  );
  assert.equal(
    standbyTarget({ ...screen, colorScheme: "dark" }, compact),
    undefined,
  );
  assert.equal(
    standbyTarget(
      { ...screen, viewport: "mobile" },
      { ...frame, viewport: "desktop" },
    ),
    undefined,
  );
});

test("the viewport and the scheme that a link names reach the screen that waits, and another choice of them gives a new standby", () => {
  const { frame } = setup();
  const catalogue = frame.catalogue;
  const route = (path: string, extra: Partial<ShellRoute> = {}): ShellRoute => {
    const entry = catalogue.byPath.get(path);
    assert.ok(entry, path);
    return { view: { kind: "target", target: toRouteTarget(entry) }, ...extra };
  };
  const owner = new StandbyOwner({ clear: () => {}, set: () => 0 });
  owner.show(HOME);
  const request = standbyRequest(
    catalogue,
    route(HOME),
    route(DETAILS, { viewport: "mobile", colorScheme: "dark" }),
  );
  assert.equal(request?.viewport, "mobile");
  assert.equal(request?.colorScheme, "dark");
  owner.intend(request!);
  const first = owner.snapshot();
  assert.equal(first?.viewport, "mobile");
  assert.equal(first?.colorScheme, "dark");
  owner.intend({ ...request!, colorScheme: "light" });
  assert.notEqual(owner.snapshot()?.id, first?.id);
});
