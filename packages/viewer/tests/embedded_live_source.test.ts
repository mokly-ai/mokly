import assert from "node:assert/strict";
import { test } from "node:test";

import { serveLiveSource } from "../src/index.js";

test("a live source accepts an HTTP(S) origin and refuses paths, queries, fragments, userinfo and other schemes", () => {
  assert.equal(
    serveLiveSource({ origin: new URL("https://example.test:8443/") }).origin,
    "https://example.test:8443",
  );
  for (const origin of [
    "https://example.test/catalogue",
    "https://example.test/catalogue/..",
    "https://example.test/?",
    "https://example.test/?branch=main",
    "https://example.test/#",
    new URL("https://example.test/#catalogue"),
    "https://viewer:pass@example.test/",
    "https://@example.test/",
    "file:///catalogue",
    "/catalogue",
  ]) {
    assert.throws(() => serveLiveSource({ origin }), TypeError, String(origin));
  }
});
