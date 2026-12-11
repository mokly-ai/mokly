import assert from "node:assert/strict";
import { test } from "node:test";

import { createRequestSequence } from "../data/request-sequence";

test("a late suggestion cannot replace the newest request", () => {
  const sequence = createRequestSequence();
  const first = sequence.next();
  const second = sequence.next();
  assert.equal(first(), false);
  assert.equal(second(), true);
  sequence.invalidate();
  assert.equal(second(), false);
});
