import "../dom";

import assert from "node:assert/strict";
import test from "node:test";

import {
  readLastCheckout,
  readRepositoryCheckouts,
  writeLastCheckout,
  writeLastProject,
} from "../../navigation/last-opened";

test("the window remembers its last checkout and the last checkout of each repository, until a project opens", (t) => {
  localStorage.clear();
  t.after(() => localStorage.clear());
  writeLastCheckout("/reader/code/site", "a000000000000001");
  writeLastCheckout("/reader/code/docs", "b000000000000000");
  writeLastCheckout("/reader/code/site", "a000000000000002");
  assert.equal(readLastCheckout(), "a000000000000002");
  assert.deepEqual(readRepositoryCheckouts(), {
    "/reader/code/site": "a000000000000002",
    "/reader/code/docs": "b000000000000000",
  });

  writeLastProject("01994f10-0000-7000-8000-000000000033");
  assert.equal(readLastCheckout(), undefined);
  assert.deepEqual(readRepositoryCheckouts(), {
    "/reader/code/site": "a000000000000002",
    "/reader/code/docs": "b000000000000000",
  });
});
