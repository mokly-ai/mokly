import assert from "node:assert/strict";
import test from "node:test";

import {
  isCheckoutId,
  localCheckoutId,
  localPath,
} from "../../navigation/local-path";

const id = "0123456789abcdef";

test("the exact local path reads and writes a lowercase checkout ID", () => {
  assert.equal(localCheckoutId("/local/0123456789abcdef"), id);
  assert.equal(localPath(id), "/local/0123456789abcdef");
  assert.equal(isCheckoutId(id), true);
});

test("other paths and invalid checkout IDs do not name a local checkout", () => {
  for (const pathname of [
    "/local",
    "/local/",
    "/local/0123456789abcdef/",
    "/local/0123456789abcdef/screens",
    "/local/0123456789ABCDEF",
    "/local/%30123456789abcdef",
    "/other/0123456789abcdef",
  ]) {
    assert.equal(localCheckoutId(pathname), null, pathname);
  }
  for (const value of [null, 1234567890123456, "0123456789abcde", `${id}\n`]) {
    assert.equal(isCheckoutId(value), false, String(value));
  }
});
