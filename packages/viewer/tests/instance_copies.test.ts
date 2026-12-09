import assert from "node:assert/strict";
import { test } from "node:test";

import { chosenCopy } from "../src/shell/instance_copies.js";

import { inst, ranges, slotOf } from "./layers_fixture.js";

test("a new selection keeps a given copy only while the ranges give it to the key, else the first copy", () => {
  const cardRanges = ranges(
    [inst("card")],
    [slotOf("children"), 0],
    [inst("badge"), 1],
    [slotOf("children"), 0],
    [inst("badge"), 3],
  );
  assert.equal(chosenCopy(cardRanges, "badge", "r-4"), "r-4");
  // A range of another region is no copy of the key.
  assert.equal(chosenCopy(cardRanges, "badge", "r-1"), "r-2");
  assert.equal(chosenCopy(cardRanges, "badge"), "r-2");
  // A frame without ready usage gives no ranges, so no copy.
  assert.equal(chosenCopy([], "badge", "r-4"), undefined);
});
