import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogueEntries } from "./catalogue-index";
import { drawnPalette, entryModule } from "./catalogue-reads";
import {
  expectedProductScreens,
  productInventoryViolations,
} from "./product-inventory";

const folder = "app/viewer/branch/build";

/** The screens one folder owns and their variants, in authored order. */
function screensIn(owner: string): [string, readonly string[]][] {
  return expectedProductScreens()
    .filter(
      (screen) => screen.path === owner || screen.path.startsWith(owner + "/"),
    )
    .map(({ path, variants }) => [path, variants]);
}

/** Whether filing one sibling screen as its owner's variant is refused. */
function refusedAsVariant(owner: string, sibling: string): boolean {
  return productInventoryViolations(
    catalogueEntries().map((entry) =>
      entry.path === sibling ? { ...entry, variantOf: owner } : entry,
    ),
    drawnPalette,
  ).includes("parent screen in its family's palette: " + sibling);
}

/** The module that owns one current entry, as the catalogue index records it. */
function ownerModule(path: string): string | undefined {
  const entry = catalogueEntries().find((record) => record.path === path);
  return entry && entryModule(entry);
}

test("the build details sit in their own folder beside Standalone", () => {
  const build = expectedProductScreens().filter(
    (screen) => screen.path === folder || screen.path.startsWith(folder + "/"),
  );
  assert.deepEqual(screensIn(folder), [
    [
      folder,
      [
        folder + "/empty",
        folder + "/loading",
        folder + "/error",
        folder + "/published",
      ],
    ],
    [
      folder + "/failed",
      [
        folder + "/failed/timed-out",
        folder + "/failed/infrastructure",
        folder + "/failed/plan",
        folder + "/failed/version",
      ],
    ],
    [folder + "/superseded", [folder + "/superseded/cancelled"]],
    [folder + "/unreadable", []],
    [folder + "/bun", []],
    [folder + "/refused", [folder + "/refused/cancel"]],
    [folder + "/cancel-busy", []],
    [folder + "/try-again-busy", []],
    [
      folder + "/reader",
      [
        folder + "/reader/plan",
        folder + "/reader/plan-loading",
        folder + "/reader/queued",
        folder + "/reader/running",
      ],
    ],
  ]);
  for (const screen of build)
    for (const path of [screen.path, ...screen.variants]) {
      const module = ownerModule(path);
      assert.ok(module, path);
      assert.ok(
        module.startsWith("app/viewer/branch/build/"),
        path + " " + module,
      );
    }
  // The running build owns the folder, and its siblings are screens beside it.
  assert.equal(ownerModule(folder), "app/viewer/branch/build/index.mockup.tsx");
  // A sibling screen filed as one of the running build's variants is refused.
  for (const sibling of [
    "/unreadable",
    "/bun",
    "/refused",
    "/cancel-busy",
    "/try-again-busy",
    "/reader",
  ])
    assert.ok(refusedAsVariant(folder, folder + sibling), sibling);
});

test("the pull request folder holds the closed, fork, live and Team cards and the merged comments beside the pull request", () => {
  const pull = "app/viewer/pull-request";
  assert.deepEqual(screensIn(pull), [
    [pull, [pull + "/empty", pull + "/loading", pull + "/error"]],
    [pull + "/live", [pull + "/live/starting"]],
    [pull + "/closed", [pull + "/closed/merged"]],
    [pull + "/fork", []],
    [pull + "/plan", [pull + "/plan/reader"]],
    [
      pull + "/comments",
      [pull + "/comments/thread", pull + "/comments/closed"],
    ],
  ]);
  for (const card of ["/fork", "/live", "/plan"])
    assert.equal(
      ownerModule(pull + card),
      "app/viewer/pull-request" + card + ".mockup.tsx",
    );
  for (const sibling of ["/closed", "/fork", "/live", "/plan"])
    assert.ok(refusedAsVariant(pull, pull + sibling), sibling);
});

test("a view sandbox's start, refusals and failure are variants of its live screens, with its reader and commit beside them", () => {
  const screens = new Map(
    expectedProductScreens().map(({ path, variants }) => [path, variants]),
  );
  const branch = "app/viewer/branch/live";
  assert.deepEqual(
    screens.get(branch),
    ["starting", "minutes", "repository", "failed"].map(
      (variant) => branch + "/" + variant,
    ),
  );
  assert.equal(ownerModule(branch), branch + "/index.mockup.tsx");
  // A reader without member access and a commit address are screens beside
  // the live screens, in the same folder.
  for (const sibling of ["/reader", "/commit"]) {
    assert.deepEqual(screens.get(branch + sibling), [], sibling);
    assert.equal(
      ownerModule(branch + sibling),
      branch + sibling + ".mockup.tsx",
    );
  }
  const pull = "app/viewer/pull-request/live";
  assert.deepEqual(screens.get(pull), [pull + "/starting"]);
  assert.equal(ownerModule(pull), pull + ".mockup.tsx");
});
