import assert from "node:assert/strict";
import { test } from "node:test";

import { screenVariants, setVariants } from "../src/shell/inspect_variants.js";
import type { WorkspaceVariant } from "../src/shell/workspace_variants.js";

import { catalogueFixture, indexFixture } from "./catalogue_reader_fixture.js";

/** The marks of a filter, with `changed` as the entries Changes lists. */
function marks(changes: boolean, changed: string[], material?: string[]) {
  return {
    changes,
    context: {
      changedEntries: changed,
      changesStatus: "ready" as const,
      ...(material ? { materialEntries: material } : {}),
    },
  };
}

const NO_MARKS = marks(false, []);

test("a screen lists its removed variants after its current ones, and a removed variant's own page checks it", () => {
  const catalogue = catalogueFixture(indexFixture());
  const retired = catalogue.removedEntries.find(
    ({ entry }) => entry.path === "product/browse/home/retired",
  );
  assert.ok(retired);
  const home = catalogue.byPath.get("product/browse/home");
  assert.ok(home);
  const rows = (entry: typeof home) =>
    screenVariants(catalogue, entry, NO_MARKS).map(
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
    screenVariants(
      catalogue,
      home,
      marks(false, ["product/browse/home/empty"]),
    ).map(({ changed, label, path }) => [path, label, changed]),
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

test("a set's own row chooses its frame on every page of the set, and each saved variant's row links its own page", () => {
  const catalogue = catalogueFixture(indexFixture());
  const row = (path: string, variantOf?: string, removed = false) =>
    ({
      comparisonEligible: false,
      removed,
      value: { path, title: path, ...(variantOf ? { variantOf } : {}) },
    }) as unknown as WorkspaceVariant;
  const chosen: string[] = [];
  const rows = setVariants(
    catalogue,
    [
      row("kit/card"),
      row("kit/card/small", "kit/card"),
      row("kit/card/gone", "kit/card", true),
    ],
    "kit/card/small",
    (path) => chosen.push(path),
    NO_MARKS,
  );
  assert.deepEqual(
    rows.map(({ current, href, onChoose, path }) => [
      path,
      current,
      href,
      onChoose !== undefined,
    ]),
    [
      ["kit/card", false, undefined, true],
      ["kit/card/small", true, "/view/kit/card/small/", false],
      ["kit/card/gone", false, "/view/kit/card/gone/", false],
    ],
  );
  rows[0]!.onChoose!();
  assert.deepEqual(chosen, ["kit/card"]);
});

test("a variant that only moved reads Moved under Changes and carries no mark under All, as a catalogue row does", () => {
  const base = catalogueFixture(indexFixture());
  const catalogue = {
    ...base,
    previousPaths: new Map([["product/browse/home/empty", "old/empty"]]),
  };
  const home = catalogue.byPath.get("product/browse/home");
  const empty = catalogue.byPath.get("product/browse/home/empty");
  assert.ok(home && empty);
  const row = (changes: boolean) =>
    screenVariants(catalogue, home, marks(changes, [empty.path], [])).find(
      ({ path }) => path === empty.path,
    );
  assert.deepEqual(
    [row(true)?.label, row(true)?.changed],
    [`${empty.title} · Moved`, false],
  );
  assert.deepEqual(
    [row(false)?.label, row(false)?.changed],
    [empty.title, false],
  );
});
