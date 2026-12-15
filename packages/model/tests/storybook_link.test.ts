import assert from "node:assert/strict";
import test from "node:test";

import { showsStorybookLink, type CatalogueChanges } from "../src/index.js";

test("a story page shows its Storybook link unless ready Changes reports the entry as added", () => {
  const cases: readonly [string, CatalogueChanges, boolean][] = [
    ["added", { status: "ready", kind: "added", included: true }, false],
    ["changed", { status: "ready", kind: "changed", included: true }, true],
    [
      "unmodified",
      { status: "ready", kind: "unmodified", included: false },
      true,
    ],
    ["Changes pending", { status: "pending" }, true],
    ["without Changes", { status: "disabled" }, true],
  ];
  for (const [name, changes, shown] of cases)
    assert.equal(showsStorybookLink(changes), shown, name);
});
