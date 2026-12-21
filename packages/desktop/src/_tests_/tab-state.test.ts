import assert from "node:assert/strict";
import test from "node:test";

import { readSavedTabs, writeSavedTabs } from "../tab-state.js";

const page = (path: string) => "mokly-app://desktop" + path;
const landing = page("/auth/desktop/callback?code=" + "a".repeat(64));

test("saved tabs keep desktop pages and drop the sign-in landing and foreign addresses", () => {
  const text = writeSavedTabs({
    addresses: [
      page("/acme"),
      landing,
      "https://example.com/",
      "mokly-app://other/acme",
      page("/settings"),
    ],
    active: 4,
  });
  assert.deepEqual(JSON.parse(text), {
    addresses: [page("/acme"), page("/settings")],
    active: 1,
  });
  assert.deepEqual(readSavedTabs(text), {
    addresses: [page("/acme"), page("/settings")],
    active: 1,
  });
  assert.deepEqual(
    readSavedTabs(
      JSON.stringify({ addresses: [landing, page("/acme")], active: 0 }),
    ),
    { addresses: [page("/acme")], active: 0 },
    "a dropped active tab gives way to the first tab",
  );
});

test("damaged saved tabs restore nothing, and at most 50 tabs restore", () => {
  for (const text of ["", "null", "[]", '{"addresses":"x"}', "{"])
    assert.deepEqual(readSavedTabs(text), { addresses: [], active: 0 });
  const many = Array.from({ length: 60 }, (_, index) => page(`/${index}`));
  assert.equal(
    readSavedTabs(JSON.stringify({ addresses: many, active: 2.5 })).addresses
      .length,
    50,
  );
});
