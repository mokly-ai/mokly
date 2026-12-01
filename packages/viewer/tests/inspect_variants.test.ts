import assert from "node:assert/strict";
import { test } from "node:test";

import { screenVariants } from "../src/shell/inspect_variants.js";

import { catalogueFixture, indexFixture } from "./catalogue_v10_fixture.js";

test("a screen lists its removed variants after its current ones, and a removed variant's own page checks it", () => {
  const catalogue = catalogueFixture(indexFixture());
  const retired = catalogue.removedEntries.find(
    ({ entry }) => entry.path === "product/browse/home/retired",
  );
  assert.ok(retired);
  const home = catalogue.byPath.get("product/browse/home");
  assert.ok(home);
  const rows = (entry: typeof home) =>
    screenVariants(catalogue, entry, undefined).map(
      ({ current, href, path }) => [path, current, href],
    );
  const snapshot = `?snapshot=${retired.snapshotId}`;
  assert.deepEqual(rows(retired.entry), [
    ["product/browse/home", false, "/view/product/browse/home/"],
    ["product/browse/home/empty", false, "/view/product/browse/home/empty/"],
    [
      "product/browse/home/retired",
      true,
      `/view/product/browse/home/retired/${snapshot}`,
    ],
  ]);
  assert.deepEqual(
    rows(home).map(([path, current]) => [path, current]),
    [
      ["product/browse/home", true],
      ["product/browse/home/empty", false],
      ["product/browse/home/retired", false],
    ],
  );
});

test("the list marks each changed variant and names each removed one, because the tree lists none", () => {
  const catalogue = catalogueFixture(indexFixture());
  const home = catalogue.byPath.get("product/browse/home");
  assert.ok(home);
  assert.deepEqual(
    screenVariants(catalogue, home, ["product/browse/home/empty"]).map(
      ({ changed, label, path }) => [path, label, changed],
    ),
    [
      ["product/browse/home", home.title, false],
      [
        "product/browse/home/empty",
        catalogue.byPath.get("product/browse/home/empty")?.title,
        true,
      ],
      [
        "product/browse/home/retired",
        `${
          catalogue.removedEntries.find(
            ({ entry }) => entry.path === "product/browse/home/retired",
          )?.entry.title
        } · Removed`,
        false,
      ],
    ],
  );
});
