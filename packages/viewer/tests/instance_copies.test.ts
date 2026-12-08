import assert from "node:assert/strict";
import { test } from "node:test";

import { chosenCopy } from "../src/shell/instance_copies.js";

import {
  inst,
  instance,
  ranges,
  readyUsage,
  slotOf,
} from "./layers_fixture.js";

test("a new selection keeps a given copy only while the usage gives it to the key, else the first copy", () => {
  const usage = readyUsage({
    instances: [
      instance("badge", "components/badge", "new"),
      instance("card", "components/card", "main"),
    ],
    ranges: ranges(
      [inst("card")],
      [slotOf("children"), 0],
      [inst("badge"), 1],
      [slotOf("children"), 0],
      [inst("badge"), 3],
    ),
  });
  assert.equal(chosenCopy(usage, "badge", "r-4"), "r-4");
  // A range of another region is no copy of the key.
  assert.equal(chosenCopy(usage, "badge", "r-1"), "r-2");
  assert.equal(chosenCopy(usage, "badge"), "r-2");
  assert.equal(chosenCopy({ status: "pending" }, "badge", "r-4"), undefined);
});
