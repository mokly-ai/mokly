/**
 * The one screen that waits in a shell: its start, its replacement, each
 * load again, and each end, under the standby contract. The owner's clock is
 * a list of timers that the test runs.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createCatalogue } from "../src/shell/catalogue.js";
import type { ShellRoute } from "../src/shell/routes.js";
import {
  STANDBY_LIFETIME_MS,
  StandbyOwner,
  type StandbyRevision,
} from "../src/shell/standby_owner.js";
import {
  standbyRequest,
  standbyRevision,
} from "../src/shell/standby_request.js";
import { toRouteTarget } from "../src/shell/target.js";

import { indexFixture, shellModelFixture } from "./catalogue_reader_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";
const HOME_DETAIL =
  "c247019801fa142d9f75ae9ff2414d9e5fefbd671dba9985eb48f98528b8ba0b";
const DETAILS_DETAIL =
  "997a77d8afd9f36d6058439ccb918755a57b209bf0661f557a9083db4d1447c5";
const DEPLOYMENT = "0".repeat(64);

/** An owner whose timers wait until the test runs them. */
function heldOwner() {
  const timers = new Map<number, { delay: number; run: () => void }>();
  let next = 0;
  const owner = new StandbyOwner({
    clear: (handle) => timers.delete(handle as number),
    set: (run, delay) => {
      timers.set((next += 1), { delay, run });
      return next;
    },
  });
  let changes = 0;
  owner.subscribe(() => (changes += 1));
  owner.show(HOME);
  owner.frames("desktop-light,mobile-light|live");
  return {
    owner,
    changes: () => changes,
    /** The delays of the timers that wait. */
    delays: () => [...timers.values()].map(({ delay }) => delay),
    /** Run every timer that waits, as the end of its delay does. */
    elapse: () => {
      const due = [...timers.values()];
      timers.clear();
      for (const timer of due) timer.run();
    },
  };
}

/** A revision of one deployment with the family `detailId` of each path. */
function revision(
  families: Readonly<Record<string, string>>,
  deploymentId = DEPLOYMENT,
): StandbyRevision {
  return {
    deploymentId,
    family: (path) =>
      path in families ? { detailId: families[path] } : undefined,
  };
}

test("an intent starts a standby, an intent on the screen that waits keeps it and waits 30 seconds again, and an intent on another screen replaces it", () => {
  const held = heldOwner();
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  const first = held.owner.snapshot();
  assert.deepEqual(first, {
    id: 1,
    load: 0,
    entryPath: DETAILS,
    fragment: undefined,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
    registry: undefined,
  });
  assert.deepEqual(held.delays(), [STANDBY_LIFETIME_MS]);

  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  assert.equal(held.owner.snapshot(), first);
  assert.deepEqual(held.delays(), [STANDBY_LIFETIME_MS]);
  assert.equal(held.changes(), 1);

  held.owner.intend({
    entryPath: EMPTY,
    detailId: "h1",
    deploymentId: DEPLOYMENT,
  });
  assert.deepEqual(held.owner.snapshot(), {
    id: 2,
    load: 0,
    entryPath: EMPTY,
    fragment: undefined,
    detailId: "h1",
    deploymentId: DEPLOYMENT,
    registry: undefined,
  });
  assert.deepEqual(held.delays(), [STANDBY_LIFETIME_MS]);
});

test("an intent on the shown screen starts nothing", () => {
  const held = heldOwner();
  held.owner.intend({
    entryPath: HOME,
    detailId: "h1",
    deploymentId: DEPLOYMENT,
  });
  assert.equal(held.owner.snapshot(), undefined);
  assert.deepEqual(held.delays(), []);
});

test("a standby goes 30 seconds after its last intent with no click", () => {
  const held = heldOwner();
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  held.elapse();
  assert.equal(held.owner.snapshot(), undefined);
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  assert.equal(held.owner.snapshot()?.id, 2);
});

test("a move to another entry, a change of the shown frames, and an end of an older standby", () => {
  const held = heldOwner();
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  held.owner.show(EMPTY);
  assert.equal(held.owner.snapshot(), undefined);
  assert.deepEqual(held.delays(), []);

  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  held.owner.frames("desktop-light,mobile-light|live");
  assert.equal(held.owner.snapshot()?.id, 2);
  held.owner.frames("desktop-light|live");
  assert.equal(held.owner.snapshot(), undefined);

  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  held.owner.end(2);
  assert.equal(held.owner.snapshot()?.id, 3);
  held.owner.end(3);
  assert.equal(held.owner.snapshot(), undefined);
});

test("a revision with another detailId of the family loads the standby again and its 30 seconds go on; another deployment or a revision without the screen ends it", () => {
  const held = heldOwner();
  held.owner.revise(revision({ [DETAILS]: "d1" }));
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  const first = held.owner.snapshot();
  held.owner.revise(revision({ [DETAILS]: "d1" }));
  assert.equal(held.owner.snapshot(), first);

  held.owner.revise(revision({ [DETAILS]: "d2" }));
  assert.deepEqual(held.owner.snapshot(), {
    id: 1,
    load: 1,
    entryPath: DETAILS,
    fragment: undefined,
    detailId: "d2",
    deploymentId: DEPLOYMENT,
    registry: undefined,
  });
  assert.deepEqual(held.delays(), [STANDBY_LIFETIME_MS]);
  held.elapse();
  assert.equal(held.owner.snapshot(), undefined);

  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d2",
    deploymentId: DEPLOYMENT,
  });
  held.owner.revise(revision({}));
  assert.equal(held.owner.snapshot(), undefined);

  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d2",
    deploymentId: DEPLOYMENT,
  });
  held.owner.revise(revision({ [DETAILS]: "d2" }, "f".repeat(64)));
  assert.equal(held.owner.snapshot(), undefined);
});

/** The route of the entry at `path`, as a link names it. */
function routeTo(
  catalogue: ReturnType<typeof createCatalogue>,
  path: string,
  extra: Partial<ShellRoute> = {},
): ShellRoute {
  const entry = catalogue.byPath.get(path);
  assert.ok(entry, path);
  return { view: { kind: "target", target: toRouteTarget(entry) }, ...extra };
}

test("only a link from a current screen to another current screen gives a standby, with the detailId of the link's family", () => {
  const catalogue = createCatalogue(shellModelFixture(indexFixture()));
  const home = routeTo(catalogue, HOME);
  assert.deepEqual(
    standbyRequest(catalogue, home, routeTo(catalogue, DETAILS)),
    {
      entryPath: DETAILS,
      fragment: undefined,
      detailId: DETAILS_DETAIL,
      deploymentId: catalogue.publicModel.deploymentId,
    },
  );
  // A variant's family is its parent's.
  assert.deepEqual(
    standbyRequest(catalogue, routeTo(catalogue, DETAILS), {
      ...routeTo(catalogue, EMPTY),
      fragment: "actions",
    }),
    {
      entryPath: EMPTY,
      fragment: "actions",
      detailId: HOME_DETAIL,
      deploymentId: catalogue.publicModel.deploymentId,
    },
  );
  for (const [name, from, to] of [
    ["the shown screen", home, home],
    ["a component", home, routeTo(catalogue, "components/action")],
    ["a use case", home, routeTo(catalogue, "tour")],
    ["from a page", routeTo(catalogue, "guide"), home],
    ["a comparison", home, routeTo(catalogue, DETAILS, { comparison: "side" })],
    [
      "a removed screen",
      home,
      routeTo(catalogue, "product/browse/home/retired"),
    ],
    ["the home view", home, { view: { kind: "home" } } as ShellRoute],
  ] as const)
    assert.equal(standbyRequest(catalogue, from, to), undefined, name);
  assert.deepEqual(standbyRevision(catalogue).family(EMPTY), {
    detailId: HOME_DETAIL,
  });
  assert.equal(standbyRevision(catalogue).family("tour"), undefined);
});

test("a standby records the frame registry of its intent, and another registry ends it", () => {
  const held = heldOwner();
  const first = {};
  held.owner.bind(first);
  held.owner.intend({
    entryPath: DETAILS,
    detailId: "d1",
    deploymentId: DEPLOYMENT,
  });
  assert.equal(held.owner.snapshot()?.registry, first);
  held.owner.bind(first);
  assert.equal(held.owner.snapshot()?.registry, first);
  held.owner.bind({});
  assert.equal(held.owner.snapshot(), undefined);
});
